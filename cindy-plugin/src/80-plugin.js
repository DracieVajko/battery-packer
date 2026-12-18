/* ============================================================================
 * 80-plugin.js — Cindy plugin handler (tool dispatch, notes, fs export)
 * ========================================================================== */
const { bytesToBase64, sanitizeSegment } = require('./00-utils.js'); /* @bundle-strip */
const { PLUGIN_VERSION, buildPlan, packCellsCompat, validatePackCompat } = require('./10-engine.js'); /* @bundle-strip */
const { buildWiringModel, buildMechanicalModel } = require('./20-diagrams.js'); /* @bundle-strip */
const { renderSvg } = require('./30-svg.js'); /* @bundle-strip */
const { buildPackageFiles } = require('./70-export.js'); /* @bundle-strip */

/* Host adapter: keeps the implicit global `cindy` dependency in one place so
 * helpers and tests can inject a fake host instead of patching globals. */
function getHost() {
  if (typeof cindy !== 'undefined' && cindy) return cindy;
  if (typeof globalThis !== 'undefined' && globalThis.cindy) return globalThis.cindy;
  return null;
}

function deterministicNotes(plan) {
  var c = plan.configuration;
  var lines = [];
  lines.push('PRELIMINARY ESTIMATE — NOT CONSTRUCTION-APPROVED. Verification gates only:');
  lines.push('• Obtain exact cell datasheet/model and selected BMS datasheet before any build; current cell profile: ' + (plan.cellSpec.profile_source || 'not recorded') + '.');
  lines.push('• Verify uniform topology: every series group must contain exactly ' + c.parallel + ' cells (' + c.series + 'S' + c.parallel + 'P); extra cells are unused spares. Confirm cell IDs and labels.');
  lines.push('• Interconnect layer count is preliminary arithmetic screening only, not verified ampacity; qualified engineer must validate conductor cross-section, weld/contact resistance, temperature rise, cooling and insulation.');
  lines.push('• Dimensions/casing/BMS compartment are simplified estimates without tolerances or collision validation; verify against purchased parts and CAD.');
  lines.push('• BMS/fuse/charge values are heuristic placeholders; follow the exact manufacturer wiring diagram and terminal labels. Never use a generic B0..B' + c.series + ' plug-in order.');
  lines.push('• No thermal, electrothermal or ageing model is implemented; no runtime, temperature or usable-energy prediction is provided.');
  lines.push('• Cells: ' + c.cells_used + ' used, ' + c.cells_spare + ' spare; IR is recorded only and grouping optimises capacity only.');
  lines.push('• STL is a multi-part assembly visualisation mesh, not a single watertight printable enclosure. Validation and qualified sign-off are required before construction.');
  return lines.join('\n');
}

function makeNotesPrompt(plan) {
  var c = plan.configuration;
  var summary = {
    configuration: c.series + 'S' + c.parallel + 'P',
    nominal_v: c.nominal_v, full_v: c.full_charge_v, cutoff_v: c.cutoff_v,
    capacity_ah: c.capacity_ah, energy_wh: c.energy_wh,
    cells: plan.usedCells.length, spare: plan.discardedCells.length,
    bms: plan.bms.type, fuse_a: plan.bms.fuse_rating_a,
    pack_dimensions_mm: plan.mechanical.pack_dimensions_mm,
    casing_outer_mm: plan.mechanical.casing.outer_mm,
    estimated_mass_kg: plan.weight_estimate.total_kg,
    cell_model: plan.cellSpec.label,
    cell_profile_source: plan.cellSpec.profile_source,
    design_status: plan.design_status_label || 'PRELIMINARY ESTIMATE — NOT CONSTRUCTION-APPROVED',
    warnings: plan.warnings || [],
    weak_points: ['generic cell profile unless overridden', 'heuristic BMS/fuse/charge placeholders', 'nickel layers unverified', 'no thermal/electrothermal/ageing model', 'STL not a watertight printable solid']
  };
  return 'You are a senior battery engineer reviewing a PRELIMINARY battery pack estimate. '
    + 'Write concise plain-text engineering notes (7-10 bullet points, max 1200 characters) for a qualified reviewer/builder. '
    + 'Start with the fact that this is a preliminary estimate, NOT construction-approved. '
    + 'Focus on verification gates that matter for this pack: exact cell/BMS datasheets, uniform SxP topology, conductor/weld/temperature validation, insulation/clearance, exact BMS manufacturer wiring (never a generic plug-in order), fuse/protection coordination, mechanical tolerances and qualified first-power-up plan. '
    + 'Do NOT provide generic construction instructions, do not state generic OCV limits as acceptance criteria, and do not invent dimensions or change design values. '
    + 'Do not use markdown headings, only short "- " bullets. Design summary JSON: '
    + JSON.stringify(summary);
}

async function writeArtifact(msg, root, subdir, f, host) {
  var h = host || getHost();
  if (!h || typeof h.send !== 'function') throw new Error('Cindy host adapter is not available');
  var path = subdir + '/' + f.name;
  var req = { type: 'fs-request', op: 'write', root: root, path: path };
  if (f.binary) {
    req.content = bytesToBase64(f.content);
    req.encoding = 'base64';
  } else {
    req.content = f.content;
  }
  if (root === 'workdir') req.callId = msg.callId;
  var res = await h.send(req);
  return { res: res, path: path };
}

function classifyError(err) {
  var m = (err && err.message) ? String(err.message) : String(err);
  if (/must be|Provide cells|Not enough|No valid pack|Missing required|Unsupported cell/.test(m)) return 'INVALID_INPUT';
  return 'DESIGN_INVALID';
}

function register(host) {
  if (!host || typeof host.onHostMessage !== 'function') throw new Error('Host with onHostMessage required');

  host.onHostMessage(async function (msg) {
    if (!msg || msg.type !== 'tool-call') return;

    async function fail(err, code) {
      await host.send({
        type: 'tool-result',
        callId: msg.callId,
        ok: false,
        errorCode: code || 'PLUGIN_ERROR',
        message: (err && err.message) ? err.message : String(err)
      });
    }

    try {
      var args = msg.args || {};

      if (msg.tool === 'hello') {
        await host.send({
          type: 'tool-result', callId: msg.callId, ok: true,
          result: { message: 'Battery Pack Builder plugin v' + PLUGIN_VERSION + ' is working. Tools: pack_cells, validate_pack, generate_assembly_plan, build_battery_package' }
        });
        return;
      }

      if (msg.tool === 'pack_cells') {
        if (!args.series_count || !args.max_cell_difference_mah || !args.max_pack_difference_mah) {
          await fail(new Error('Missing required parameters: series_count, max_cell_difference_mah, max_pack_difference_mah'), 'INVALID_INPUT');
          return;
        }
        if (!args.capacities || !Array.isArray(args.capacities) || args.capacities.length === 0) {
          await fail(new Error('capacities must be a non-empty array of integers'), 'INVALID_INPUT');
          return;
        }
        var result = packCellsCompat(args.series_count, args.capacities, args.max_cell_difference_mah, args.max_pack_difference_mah, args.capacity_target, !!args.verbose);
        await host.send({ type: 'tool-result', callId: msg.callId, ok: true, result: result });
        return;
      }

      if (msg.tool === 'validate_pack') {
        if (!args.packs || !Array.isArray(args.packs) || !args.max_pack_differential || !args.max_difference_between_packs || !args.series_count) {
          await fail(new Error('Missing required parameters: packs, max_pack_differential, max_difference_between_packs, series_count'), 'INVALID_INPUT');
          return;
        }
        var vres = validatePackCompat(args.packs, args.max_pack_differential, args.max_difference_between_packs, args.series_count);
        await host.send({ type: 'tool-result', callId: msg.callId, ok: true, result: vres });
        return;
      }

      if (msg.tool === 'generate_assembly_plan') {
        var plan0 = buildPlan(args);
        var wm0 = buildWiringModel(plan0);
        var mm0 = buildMechanicalModel(plan0);
        var out0 = JSON.parse(JSON.stringify(plan0));
        out0.svg_wiring_diagram = renderSvg(wm0);
        out0.svg_mechanical = renderSvg(mm0);
        await host.send({ type: 'tool-result', callId: msg.callId, ok: true, result: out0 });
        return;
      }

      if (msg.tool === 'build_battery_package') {
        var plan = buildPlan(args);
        var notes = '';
        var notesSource = 'deterministic-fallback';
        if (args.engineering_notes && String(args.engineering_notes).trim()) {
          notes = String(args.engineering_notes).trim().slice(0, 6000);
          notesSource = 'provided-by-agent (same-chat LLM)';
        } else {
          notes = deterministicNotes(plan);
          notesSource = 'deterministic-fallback';
        }
        plan.engineering_notes = notes;
        plan.engineering_notes_source = notesSource;

        var pkg = buildPackageFiles(plan);
        var ctx = args.session_context || {};
        var subdir = sanitizeSegment(args.output_subdir || 'battery-pack-output', 'battery-pack-output');
        // Try task workdir first (allowed inside a tool-call with callId); fallback to plugin data dir.
        var root = 'workdir';
        var manifest = [];
        var failures = [];
        var switchedToData = false;

        // Detect existing output files so overwrites are surfaced to the caller.
        var existingNames = [];
        var listRes = await Promise.resolve(host.send({ type: 'fs-request', op: 'list', root: root, path: subdir, callId: msg.callId }))
          .then(function (r) { return r; }, function () { return null; });
        if (listRes && listRes.ok) {
          var entries = listRes.entries || listRes.files || listRes.items || [];
          for (var ei = 0; ei < entries.length; ei++) {
            var item = entries[ei];
            var itemName = (typeof item === 'string') ? item : (item && (item.name || item.path || item.relativePath));
            if (itemName) existingNames.push(String(itemName).split('/').pop());
          }
        }
        var plannedNames = pkg.files.map(function (x) { return x.name; });
        var overwrittenPlanned = plannedNames.filter(function (n) { return existingNames.indexOf(n) >= 0; });
        if (args.confirm_overwrite === false && overwrittenPlanned.length > 0) {
          await fail(new Error('Output files already exist and confirm_overwrite is false: ' + overwrittenPlanned.join(', ')), 'OVERWRITE_CONFIRM_REQUIRED');
          return;
        }

        for (var fi = 0; fi < pkg.files.length; fi++) {
          var f = pkg.files[fi];
          var targetRoot = root;
          var wr = await writeArtifact(msg, targetRoot, subdir, f, host);
          if (!wr.res || !wr.res.ok) {
            // fallback: if workdir write is not allowed, store in plugin data dir
            if (targetRoot === 'workdir' && !switchedToData) {
              var wr2 = await writeArtifact(msg, 'data', subdir, f, host);
              if (wr2.res && wr2.res.ok) {
                root = 'data';
                switchedToData = true;
                manifest.push({ name: f.name, path: wr2.path, mime: f.mime, bytes: wr2.res.bytes || f.bytes, overwritten: false });
                continue;
              }
              switchedToData = true;
            }
            failures.push({ name: f.name, error: (wr.res && wr.res.message) ? wr.res.message : 'write failed' });
          } else {
            manifest.push({
              name: f.name, path: wr.path, mime: f.mime, bytes: wr.res.bytes || f.bytes,
              overwritten: existingNames.indexOf(f.name) >= 0
            });
          }
        }

        var publicPlan = JSON.parse(JSON.stringify(plan));
        var overwritten = manifest.filter(function (m) { return m.overwritten; }).map(function (m) { return m.name; });
        var resultObj = {
          ok: failures.length === 0,
          partial: failures.length > 0,
          summary: {
            project: plan.project.name,
            revision: plan.project.revision,
            configuration: plan.configuration.series + 'S' + plan.configuration.parallel + 'P',
            nominal_v: plan.configuration.nominal_v,
            full_charge_v: plan.configuration.full_charge_v,
            cutoff_v: plan.configuration.cutoff_v,
            capacity_ah: plan.configuration.capacity_ah,
            energy_wh: plan.configuration.energy_wh,
            cells_used: plan.usedCells.length,
            cells_spare: plan.discardedCells.length,
            bms: plan.bms.type,
            fuse_a: plan.bms.fuse_rating_a,
            pack_dimensions_mm: plan.mechanical.pack_dimensions_mm,
            casing_outer_mm: plan.mechanical.casing.outer_mm,
            estimated_mass_kg: plan.weight_estimate.total_kg,
            engineering_notes_source: notesSource
          },
          output: {
            root: root,
            directory: subdir,
            workdir: ctx.workdir || null,
            overwritten: overwritten,
            note: root === 'workdir' ? 'Files written to the current task working directory (relative paths below).' : 'Files written to the plugin private data directory (workdir not writable/local).'
          },
          files: manifest,
          failures: failures,
          plan: publicPlan
        };
        if (failures.length > 0) {
          await host.send({
            type: 'tool-result', callId: msg.callId, ok: false, errorCode: 'WRITE_FAILED',
            result: resultObj,
            message: 'Some files failed to write: ' + failures.map(function (x) { return x.name + ' (' + x.error + ')'; }).join('; ')
          });
        } else {
          await host.send({ type: 'tool-result', callId: msg.callId, ok: true, result: resultObj });
        }
        return;
      }

      await fail(new Error('Unknown tool: ' + msg.tool), 'UNKNOWN_TOOL');
    } catch (err) {
      await fail(err, classifyError(err));
    }
  });
}

if (typeof cindy !== 'undefined' && cindy && typeof cindy.onHostMessage === 'function') {
  register(cindy);
}

module.exports = { deterministicNotes, makeNotesPrompt, writeArtifact, register, getHost, classifyError }; /* @bundle-strip */
