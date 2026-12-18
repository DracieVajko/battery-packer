#!/usr/bin/env node
/* Runs the three sample packs through the engine, checks invariants and the
 * per-sample expectations, and writes the full export package to samples/out/.
 * Usage: node battery-packer-samples/run-samples.js [--no-export]
 */
const fs = require('fs');
const path = require('path');
// The plugin source lives next to this folder under different names depending on where
// the project is checked out (workspace: battery-packer-plugin, git repo: cindy-plugin).
const PLUGIN_DIR = process.env.BATTERY_PLUGIN_DIR || [
  path.join(__dirname, '..', 'battery-packer-plugin'),
  path.join(__dirname, '..', 'cindy-plugin'),
].find(d => fs.existsSync(path.join(d, 'src', '10-engine.js')));
if (!PLUGIN_DIR) throw new Error('Plugin source not found: set BATTERY_PLUGIN_DIR to the folder with src/10-engine.js');
const E = require(path.join(PLUGIN_DIR, 'src', '10-engine.js'));
const X = require(path.join(PLUGIN_DIR, 'src', '70-export.js'));

const ROOT = __dirname;
const OUT = path.join(ROOT, 'out');
const doExport = !process.argv.includes('--no-export');

function get(obj, pathExpr) {
  return pathExpr.split('.').reduce((cur, key) => {
    const m = key.match(/^([^[\]]+)(?:\[(\d+)\])?$/);
    if (!m) return undefined;
    let v = cur === undefined || cur === null ? undefined : cur[m[1]];
    if (m[2] !== undefined) v = (v && v[Number(m[2])]);
    return v;
  }, obj);
}

let failures = 0;
function check(name, fn) {
  try { fn(); console.log('  PASS  ' + name); }
  catch (e) { failures++; console.log('  FAIL  ' + name + ' :: ' + (e && e.message ? e.message : e)); }
}
function eq(actual, expected, label) {
  if (actual !== expected) throw new Error(label + ': expected ' + JSON.stringify(expected) + ', got ' + JSON.stringify(actual));
}
function ok(cond, label) { if (!cond) throw new Error(label); }

function invariants(plan, label) {
  check(label + ': uniform SxP groups', () => {
    eq(plan.groups.length, plan.configuration.series, 'group count');
    for (const g of plan.groups) eq(g.cells.length, plan.configuration.parallel, 'group ' + g.index + ' size');
  });
  check(label + ': cell accounting and unique ids', () => {
    eq(plan.usedCells.length + plan.discardedCells.length, plan.inputs.total_cells_available, 'accounted cells');
    eq(new Set(plan.usedCells.map(c => c.id)).size, plan.usedCells.length, 'duplicate cell id');
  });
  check(label + ': series links reach both busbars', () => {
    for (const l of plan.interconnects.filter(i => i.type === 'series link')) {
      ok(l.length_mm >= l.center_distance_mm, l.id + ' shorter than center distance');
    }
  });
  check(label + ': printable parts are watertight', () => {
    const pkg = X.buildPackageFiles(plan);
    const spec = JSON.parse(pkg.files.find(f => f.name === 'battery-pack-spec.json').content);
    eq(spec.printable_parts.length, 2, 'printable part count');
    for (const part of spec.printable_parts) eq(part.check.watertight, true, part.name);
  });
}

const samples = fs.readdirSync(ROOT).filter(d => /^sample-\d/.test(d)).sort();
const shapes = [];
if (samples.length !== 3) throw new Error('expected 3 samples, found ' + samples.length);

for (const dir of samples) {
  const input = JSON.parse(fs.readFileSync(path.join(ROOT, dir, 'input.json'), 'utf8'));
  const expected = JSON.parse(fs.readFileSync(path.join(ROOT, dir, 'expected.json'), 'utf8'));
  console.log('\n== ' + expected.name + ' (' + dir + ')');
  const plan = E.buildPlan(input);
  shapes.push({ dir: dir, config: plan.configuration.series + 'S' + plan.configuration.parallel + 'P', footprint: plan.mechanical.pack_dimensions_mm.width + 'x' + plan.mechanical.pack_dimensions_mm.depth, grid: plan.mechanical.grid_cols + 'x' + plan.mechanical.grid_rows });
  console.log('   ' + plan.configuration.series + 'S' + plan.configuration.parallel + 'P, ' + plan.configuration.nominal_v + ' V, ' + plan.configuration.capacity_ah + ' Ah, ' + plan.configuration.energy_wh + ' Wh, cells ' + plan.usedCells.length + '+' + plan.discardedCells.length + ' spare, coordination ' + plan.protection_coordination.status + ', sharing max ' + plan.current_sharing.per_cell_current.max_a + ' A, thermal +' + plan.thermal_estimate.steady_state_delta_k + ' K');

  invariants(plan, dir);

  for (const c of expected.checks) {
    const actual = get(plan, c.path);
    const label = dir + ': ' + c.path;
    check(label, () => {
      if (c.equals !== undefined) eq(actual, c.equals, 'value');
      if (c.min !== undefined) ok(actual >= c.min, 'expected >= ' + c.min + ', got ' + actual);
      if (c.max !== undefined) ok(actual <= c.max, 'expected <= ' + c.max + ', got ' + actual);
      if (c.maxPath !== undefined) ok(actual <= get(plan, c.maxPath), 'expected <=' + c.maxPath + ' (' + get(plan, c.maxPath) + '), got ' + actual);
      if (c.containsId !== undefined) ok(Array.isArray(actual) && actual.some(x => x.id === c.containsId), 'missing id ' + c.containsId);
      if (c.allPass !== undefined) {
        for (const id of c.allPass) {
          const item = actual.find(x => x.id === id);
          ok(item, 'missing check ' + id);
          eq(item.status, 'pass', 'check ' + id + ' status');
        }
      }
    });
  }

  if (doExport) {
    const planOut = plan;
    planOut.engineering_notes = planOut.engineering_notes || require(path.join(PLUGIN_DIR, 'src', '80-plugin.js')).deterministicNotes(planOut);
    planOut.engineering_notes_source = planOut.engineering_notes_source || 'deterministic-fallback';
    const pkg = X.buildPackageFiles(planOut);
    const target = path.join(OUT, dir);
    fs.rmSync(target, { recursive: true, force: true });
    fs.mkdirSync(target, { recursive: true });
    for (const f of pkg.files) {
      const p = path.join(target, f.name);
      if (f.binary) fs.writeFileSync(p, Buffer.from(f.content));
      else fs.writeFileSync(p, f.content, 'utf8');
    }
    console.log('   exported ' + pkg.files.length + ' files -> samples/out/' + dir);
  }
}

console.log('\n== Cross-sample distinctness');
check('every sample has a different configuration', () => eq(new Set(shapes.map(x => x.config)).size, samples.length, 'configurations'));
check('every sample has a different pack footprint', () => eq(new Set(shapes.map(x => x.footprint)).size, samples.length, 'footprints'));
check('every sample has a different grid shape', () => eq(new Set(shapes.map(x => x.grid)).size, samples.length, 'grids'));

console.log('\n' + (failures ? failures + ' CHECK(S) FAILED' : 'All sample checks passed'));
process.exit(failures ? 1 : 0);
