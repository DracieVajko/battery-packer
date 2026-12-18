/* ============================================================================
 * 35-html.js — HTML overview & print-ready label sheet (uses SVG renderer)
 * ========================================================================== */
const { xmlEscape } = require('./00-utils.js'); /* @bundle-strip */

function buildLabelSheetHtml(plan) {
  var labels = plan.labels;
  var css = ''
    + '*{box-sizing:border-box}body{margin:0;background:#0b0f19;color:#f3f6fb;font-family:Arial,Helvetica,sans-serif;padding:24px}'
    + 'h1{font-size:20px;margin:0 0 4px}h2{font-size:13px;font-weight:400;color:#94a3b8;margin:0 0 18px}'
    + '.toolbar{display:flex;gap:10px;align-items:center;margin-bottom:16px}button{background:#f59e0b;color:#0b0f19;border:0;padding:8px 16px;border-radius:8px;font-weight:700;cursor:pointer}'
    + '.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;max-width:1100px}'
    + '.label{border:1px dashed #475569;border-radius:8px;padding:10px 12px;background:#111a2c;page-break-inside:avoid;break-inside:avoid}'
    + '.l1{font-family:"Courier New",monospace;font-size:16px;font-weight:700;letter-spacing:0.5px}'
    + '.l2{font-family:"Courier New",monospace;font-size:12px;color:#fbbf24;margin-top:4px}'
    + '.l3{font-family:"Courier New",monospace;font-size:11px;color:#94a3b8;margin-top:3px}'
    + '.ph{font-size:10px;color:#94a3b8;margin-top:5px}'
    + '@media(max-width:600px){.grid{grid-template-columns:1fr}.label{overflow-wrap:anywhere}}'
    + '@media print{body{background:#fff;color:#000;padding:6mm}.label{border:1px dashed #666;background:#fff;color:#000}.l2{color:#000}.l3{color:#333}.toolbar{display:none}.grid{grid-template-columns:repeat(3,1fr);gap:4mm}}';
  var html = '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + xmlEscape(plan.project.name) + ' — Cell Labels</title><style>' + css + '</style></head><body>';
  html += '<h1>' + xmlEscape(plan.project.name) + ' — Cell Label Sheet</h1>';
  html += '<h2>' + plan.configuration.series + 'S' + plan.configuration.parallel + 'P • ' + plan.configuration.capacity_ah + ' Ah • ' + plan.configuration.energy_wh + ' Wh • Rev ' + xmlEscape(plan.project.revision) + ' • ' + xmlEscape(plan.project.date) + ' • PRELIMINARY ESTIMATE — NOT CONSTRUCTION-APPROVED • Print at 100% scale, cut along dashed lines and stick on each physical cell before assembly.</h2>';
  html += '<div class="toolbar"><button onclick="window.print()">Print label sheet</button><span style="font-size:12px;color:#94a3b8">' + labels.length + ' labels (used cells; ' + plan.discardedCells.length + ' spare cells unlabelled)</span></div>';
  html += '<div class="grid">';
  for (var i = 0; i < labels.length; i++) {
    var l = labels[i];
    html += '<div class="label">'
      + '<div class="l1">' + xmlEscape(l.cell_id) + '  →  ' + xmlEscape(l.placement_code) + '</div>'
      + '<div class="l2">' + xmlEscape(l.line2) + '</div>'
      + '<div class="l3">' + xmlEscape(l.line3) + ' • ' + xmlEscape(plan.configuration.series + 'S' + plan.configuration.parallel + 'P Rev ' + plan.project.revision) + '</div>'
      + '<div class="ph">' + xmlEscape(l.placement) + '</div>'
      + '</div>';
  }
  html += '</div></body></html>';
  return html;
}

function buildIndexHtml(plan, files, wiringSvg, mechSvg) {
  var css = ''
    + '*{box-sizing:border-box}body{margin:0;background:#0b0f19;color:#f3f6fb;font-family:Arial,Helvetica,sans-serif}'
    + '.wrap{max-width:1280px;margin:0 auto;padding:28px 24px 60px}'
    + 'h1{font-size:26px;margin:0 0 6px}h2{font-size:18px;margin:34px 0 12px;color:#fbbf24}'
    + '.sub{color:#94a3b8;font-size:13px;margin-bottom:22px}'
    + '.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:12px;margin:18px 0 26px}'
    + '.card{background:#111a2c;border:1px solid #26364f;border-radius:12px;padding:14px 16px}'
    + '.card .v{font-size:24px;font-weight:800;color:#fbbf24;font-variant-numeric:tabular-nums;overflow-wrap:anywhere;line-height:1.15}.card .l{font-size:11px;color:#94a3b8;margin-top:4px;text-transform:uppercase;letter-spacing:.08em}'
    + 'table{width:100%;border-collapse:collapse;font-size:12px;margin-top:8px}th{text-align:left;color:#94a3b8;text-transform:uppercase;font-size:10px;letter-spacing:.06em;padding:7px 8px;border-bottom:1px solid #26364f}td{padding:6px 8px;border-bottom:1px solid #1b2a40;vertical-align:top}tr:nth-child(even) td{background:rgba(255,255,255,.015)}'
    + '.mono{font-family:"Courier New",monospace}'
    + '.files a{display:inline-block;margin:4px 8px 4px 0;padding:7px 12px;border-radius:8px;background:#16233a;border:1px solid #26364f;color:#22d3ee;text-decoration:none;font-size:12px}'
    + '.svgbox{background:#0b0f19;border:1px solid #26364f;border-radius:12px;padding:10px;overflow:auto}.svgbox svg{max-width:100%;height:auto;display:block}'
    + '.grid2{display:grid;grid-template-columns:1fr 1fr;gap:18px}@media(max-width:900px){.grid2{grid-template-columns:1fr}}'
    + '.table-wrap{overflow-x:auto;max-width:100%}td,th{overflow-wrap:anywhere}svg{max-width:100%;height:auto}'
    + '.note{background:#111a2c;border-left:3px solid #22d3ee;padding:12px 16px;border-radius:8px;font-size:12.5px;line-height:1.6;white-space:pre-wrap;color:#cbd5e1}'
    + '.steps li{margin:6px 0;font-size:12.5px;line-height:1.55;color:#cbd5e1}'
    + '.warn{background:#2b1b05;border:1px solid #f59e0b;border-left:4px solid #f59e0b;color:#fde68a;padding:12px 16px;border-radius:8px;font-size:12.5px;line-height:1.55;margin:0 0 18px}'
    + '.warn b{color:#fbbf24}.warn ul{margin:6px 0 0 18px;padding:0}.warn li{margin:4px 0}';
  var warningsHtml = '<div class="warn" role="alert"><b>' + xmlEscape(plan.design_status_label || 'PRELIMINARY ESTIMATE — NOT CONSTRUCTION-APPROVED') + '</b> — preliminary concept/estimate only. Exact cell/BMS datasheets, component selection, thermal/protection validation and qualified review required before any build.';
  if (plan.warnings && plan.warnings.length) {
    warningsHtml += '<ul>' + plan.warnings.slice(1).map(function (w) { return '<li>' + xmlEscape(w) + '</li>'; }).join('') + '</ul>';
  }
  warningsHtml += '</div>';
  var html = '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + xmlEscape(plan.project.name) + ' — Preliminary Estimate Package</title><style>' + css + '</style></head><body><div class="wrap">';
  html += '<h1>' + xmlEscape(plan.project.name) + '</h1>';
  html += '<div class="sub">' + plan.configuration.series + 'S' + plan.configuration.parallel + 'P • ' + plan.configuration.nominal_v + ' V nominal • ' + plan.configuration.capacity_ah + ' Ah • ' + plan.configuration.energy_wh + ' Wh • Rev ' + xmlEscape(plan.project.revision) + ' • ' + xmlEscape(plan.project.date) + ' • Engine v' + plan.engine_version + ' • Cell profile: ' + xmlEscape(plan.cellSpec.profile_source || 'not recorded') + '</div>';
  html += warningsHtml;
  html += '<div class="cards">'
    + '<div class="card"><div class="v">' + plan.configuration.series + 'S' + plan.configuration.parallel + 'P</div><div class="l">Configuration</div></div>'
    + '<div class="card"><div class="v">' + plan.configuration.nominal_v + ' V</div><div class="l">Nominal (' + plan.configuration.full_charge_v + ' V full / ' + plan.configuration.cutoff_v + ' V cutoff)</div></div>'
    + '<div class="card"><div class="v">' + plan.configuration.capacity_ah + ' Ah</div><div class="l">Design capacity</div></div>'
    + '<div class="card"><div class="v">' + plan.configuration.energy_wh + ' Wh</div><div class="l">Energy</div></div>'
    + '<div class="card"><div class="v">' + plan.usedCells.length + ' / ' + plan.inputs.total_cells_available + '</div><div class="l">Cells used / available</div></div>'
    + '<div class="card"><div class="v">' + plan.mechanical.casing.outer_mm.width + '×' + plan.mechanical.casing.outer_mm.depth + '×' + plan.mechanical.casing.outer_mm.height + ' mm</div><div class="l">Casing outer size</div></div>'
    + '</div>';
  // files
  html += '<h2>Files in this package</h2><div class="files">';
  for (var fi = 0; fi < files.length; fi++) {
    html += '<a href="' + encodeURIComponent(files[fi].name) + '" target="_blank" rel="noopener noreferrer">' + xmlEscape(files[fi].name) + ' <span style="color:#94a3b8">(' + files[fi].bytes + ' B)</span></a>';
  }
  html += '</div>';
  // wiring
  html += '<h2>Wiring diagram</h2><div class="svgbox">' + wiringSvg.replace(/<\?xml[^>]*\?>\s*/, '') + '</div>';
  // mechanical
  html += '<h2>Mechanical layout &amp; casing</h2><div class="svgbox">' + mechSvg.replace(/<\?xml[^>]*\?>\s*/, '') + '</div>';
  // cell assignment
  html += '<h2>Cell assignment (' + plan.usedCells.length + ' cells)</h2><table><thead><tr><th>#</th><th>Cell ID</th><th>Label</th><th>Group</th><th>Pos</th><th>Capacity</th><th>IR</th><th>Placement</th></tr></thead><tbody>';
  for (var i = 0; i < plan.usedCells.length; i++) {
    var c = plan.usedCells[i];
    html += '<tr><td>' + c.position + '</td><td class="mono">' + xmlEscape(c.id) + '</td><td class="mono">' + xmlEscape(c.label) + '</td><td>S' + c.group_index + '</td><td>P' + c.parallel_position + '</td><td>' + c.capacity_mah + ' mAh</td><td>' + c.internal_resistance_mohm + ' mΩ</td><td>' + xmlEscape(c.placement) + '</td></tr>';
  }
  html += '</tbody></table>';
  if (plan.discardedCells.length) {
    html += '<p style="font-size:12px;color:#94a3b8">Unused spare cells (' + plan.discardedCells.length + '): ' + plan.discardedCells.map(function (x) { return xmlEscape(x.id) + ' (' + x.capacity_mah + ' mAh)'; }).join(', ') + '</p>';
  }
  // nets
  html += '<h2>Netlist / exact connections</h2><table><thead><tr><th>Net</th><th>Name</th><th>Plane</th><th>Connections</th></tr></thead><tbody>';
  for (i = 0; i < plan.nets.length; i++) {
    var nt = plan.nets[i];
    html += '<tr><td class="mono">' + nt.net + '</td><td>' + xmlEscape(nt.name) + '</td><td>' + nt.plane + '</td><td>' + xmlEscape(nt.connections.join(' ; ')) + '</td></tr>';
  }
  html += '</tbody></table>';
  // interconnects
  html += '<h2>Nickel strip schedule — PRELIMINARY</h2><p style="font-size:12px;color:#fbbf24">' + xmlEscape(plan.nickel.rating_status + '. ') + xmlEscape(plan.nickel.note) + '</p><p style="font-size:12px;color:#94a3b8">' + xmlEscape(plan.nickel ? plan.nickel.note : '') + ' Recommended layers: ' + (plan.nickel ? plan.nickel.recommended_layers : 1) + ' | total nickel: ' + (plan.nickel ? plan.nickel.total_length_m : '?') + ' m | single-strip rating: ' + (plan.nickel ? plan.nickel.single_strip_rating_a : '?') + ' A at ' + (plan.nickel ? plan.nickel.current_density_a_per_mm2 : '?') + ' A/mm2</p><table><thead><tr><th>ID</th><th>Type</th><th>Plane</th><th>Net</th><th>Groups</th><th>Cells</th><th>Length</th><th>Layers</th><th>Total length</th><th>Note</th></tr></thead><tbody>';
  for (i = 0; i < plan.interconnects.length; i++) {
    var ic = plan.interconnects[i];
    html += '<tr><td class="mono">' + xmlEscape(ic.id) + '</td><td>' + xmlEscape(ic.type) + '</td><td>' + ic.plane + '</td><td>' + ic.net + '</td><td>' + ic.groups.join(', ') + '</td><td class="mono">' + xmlEscape(ic.cells.join(', ') || '—') + '</td><td>' + ic.length_mm + ' mm</td><td>' + ic.layers + '</td><td>' + ic.total_length_mm + ' mm</td><td>' + xmlEscape(ic.note) + '</td></tr>';
  }
  html += '</tbody></table>';
  // BMS
  html += '<h2>BMS — ' + xmlEscape(plan.bms.type) + ' (PLACEHOLDER)</h2><div class="warn" role="note">' + xmlEscape(plan.bms.selection_status + '. ' + plan.bms.current_basis + '. ' + plan.bms.pinout_note) + '</div><table><thead><tr><th>Pin</th><th>Signal</th><th>Connects to</th><th>Net</th></tr></thead><tbody>';
  for (i = 0; i < plan.bms.pinout.length; i++) {
    var p = plan.bms.pinout[i];
    html += '<tr><td>' + p.pin + '</td><td class="mono">' + p.signal + '</td><td>' + xmlEscape(p.connects_to) + '</td><td class="mono">' + p.net + '</td></tr>';
  }
  html += '</tbody></table>';
  // protection coordination + thermal
  var pc2 = plan.protection_coordination;
  html += '<h2>Protection coordination — ' + xmlEscape(pc2.status) + '</h2><p style="font-size:12px;color:#94a3b8">' + xmlEscape(pc2.summary + '. ' + pc2.note) + '</p><table><thead><tr><th>ID</th><th>Check</th><th>Status</th><th>Detail</th></tr></thead><tbody>';
  for (i = 0; i < pc2.checks.length; i++) {
    var ck = pc2.checks[i];
    html += '<tr><td class="mono">' + xmlEscape(ck.id) + '</td><td>' + xmlEscape(ck.check) + '</td><td>' + xmlEscape(ck.status.toUpperCase()) + '</td><td>' + xmlEscape(ck.detail) + '</td></tr>';
  }
  html += '</tbody></table>';
  var tq2 = plan.thermal_estimate;
  html += '<h2>First-order thermal estimate</h2><div class="warn" role="note">' + xmlEscape(tq2.status + '. ' + tq2.note) + '</div><table><tbody>'
    + '<tr><th style="width:35%">Heat generation</th><td>' + tq2.heat_generation_w + ' W at ' + tq2.current_a + ' A (' + tq2.effective_resistance_mohm + ' mΩ)</td></tr>'
    + '<tr><th>Resistance basis</th><td>' + xmlEscape(tq2.resistance_basis) + '</td></tr>'
    + '<tr><th>Cooling assumption</th><td>' + tq2.cooling_coefficient_w_per_m2k + ' W/m²K over ' + tq2.surface_area_m2 + ' m²</td></tr>'
    + '<tr><th>Steady-state rise</th><td>' + tq2.steady_state_delta_k + ' K (ambient ' + tq2.ambient_c + ' °C → lumped ' + tq2.steady_state_cell_c + ' °C)</td></tr>'
    + '<tr><th>Thermal time constant</th><td>' + tq2.thermal_time_constant_s + ' s</td></tr>'
    + '</tbody></table><ul class="steps">' + tq2.assumptions.map(function (a) { return '<li>' + xmlEscape(a) + '</li>'; }).join('') + '</ul>';
  // current sharing
  var sh = plan.current_sharing;
  html += '<h2>Current sharing (parallel groups)</h2><p style="font-size:12px;color:#94a3b8">' + xmlEscape(sh.status + '. ' + sh.note) + '</p><table><tbody>'
    + '<tr><th style="width:35%">Discharge current</th><td>' + sh.discharge_current_a + ' A</td></tr>'
    + '<tr><th>Pack equivalent IR / sag</th><td>' + sh.pack_equivalent_ir_mohm + ' mΩ → ' + sh.pack_voltage_sag_v + ' V (excludes interconnects/BMS/fuse/wiring)</td></tr>'
    + '<tr><th>Per-cell current</th><td>min ' + sh.per_cell_current.min_a + ' A / mean ' + sh.per_cell_current.mean_a + ' A / max ' + sh.per_cell_current.max_a + ' A (max/mean ' + sh.per_cell_current.max_over_mean_ratio + ')</td></tr>'
    + '<tr><th>Worst cell</th><td>' + (sh.worst_cell ? xmlEscape(sh.worst_cell.cell_id + ' in S' + sh.worst_cell.group + ' at ' + sh.worst_cell.current_a + ' A (' + sh.worst_cell.internal_resistance_mohm + ' mΩ)') : 'n/a') + '</td></tr>'
    + '<tr><th>Cells over limit</th><td>' + sh.cells_over_limit + ' (cell limit ' + sh.cell_limit_a + ' A)</td></tr>'
    + '</tbody></table><ul class="steps">' + sh.assumptions.map(function (a) { return '<li>' + xmlEscape(a) + '</li>'; }).join('') + '</ul>';
  // BOM
  html += '<h2>Bill of materials</h2><table><thead><tr><th>Ref</th><th>Description</th><th>Qty</th><th>Spec</th><th>Note</th></tr></thead><tbody>';
  for (i = 0; i < plan.bom.length; i++) {
    var b = plan.bom[i];
    html += '<tr><td class="mono">' + xmlEscape(b.ref) + '</td><td>' + xmlEscape(b.description) + '</td><td>' + b.qty + ' ' + b.unit + '</td><td>' + xmlEscape(b.spec) + '</td><td>' + xmlEscape(b.note) + '</td></tr>';
  }
  html += '</tbody></table>';
  // casing dims
  var mc = plan.mechanical.casing;
  html += '<h2>Dimensions &amp; weight estimate</h2><div class="grid2"><div><table><tbody>'
    + '<tr><th style="width:55%">Pack dims (W × D × H)</th><td>' + plan.mechanical.pack_dimensions_mm.width + ' × ' + plan.mechanical.pack_dimensions_mm.depth + ' × ' + plan.mechanical.pack_dimensions_mm.height + ' mm</td></tr>'
    + '<tr><th>Casing inner (W × D × H)</th><td>' + mc.inner_mm.width + ' × ' + mc.inner_mm.depth + ' × ' + mc.inner_mm.height + ' mm</td></tr>'
    + '<tr><th>Casing outer (W × D × H)</th><td>' + mc.outer_mm.width + ' × ' + mc.outer_mm.depth + ' × ' + mc.outer_mm.height + ' mm</td></tr>'
    + '<tr><th>Wall thickness</th><td>' + mc.wall_mm + ' mm</td></tr>'
    + '<tr><th>Cavity volume</th><td>' + mc.cavity_volume_l + ' L</td></tr>'
    + '<tr><th>Estimated mass</th><td>' + plan.weight_estimate.total_g + ' g (' + plan.weight_estimate.total_kg + ' kg)</td></tr>'
    + '</tbody></table></div><div><table><tbody>'
    + '<tr><th>Cells</th><td>' + plan.weight_estimate.cells_g + ' g</td></tr>'
    + '<tr><th>Holders</th><td>' + plan.weight_estimate.holders_g + ' g</td></tr>'
    + '<tr><th>Casing</th><td>' + plan.weight_estimate.casing_g + ' g</td></tr>'
    + '<tr><th>Nickel strip</th><td>' + plan.weight_estimate.nickel_g + ' g</td></tr>'
    + '<tr><th>BMS</th><td>' + plan.weight_estimate.bms_g + ' g</td></tr>'
    + '<tr><th>Wires + connectors</th><td>' + plan.weight_estimate.wires_connectors_g + ' g</td></tr>'
    + '</tbody></table></div></div>';
  // engineering notes
  var notesText = plan.engineering_notes || '';
  if (notesText) {
    html += '<h2>Engineering notes (' + xmlEscape(plan.engineering_notes_source || 'notes') + ')</h2><div class="note">' + xmlEscape(notesText) + '</div>';
  }
  // assembly
  html += '<h2>Assembly verification checklist</h2><p style="font-size:12px;color:#fbbf24">Verification gates only — NOT approved construction instructions. Follow exact cell/BMS datasheets and qualified review.</p><ol class="steps">';
  for (i = 0; i < plan.assembly_steps.length; i++) {
    var st = plan.assembly_steps[i];
    html += '<li><strong>' + xmlEscape(st.title) + ':</strong> ' + xmlEscape(st.detail) + '</li>';
  }
  html += '</ol>';
  // revision
  html += '<h2>Revision</h2><p style="font-size:12px;color:#94a3b8">' + xmlEscape(plan.project.revision_label) + ' — ' + xmlEscape(plan.project.revision_history[0].description) + ' (' + xmlEscape(plan.project.date) + '). Assumptions: ' + xmlEscape(plan.project.assumptions.join(' | ')) + '</p>';
  html += '</div></body></html>';
  html = html.replace(/<table>/g, '<div class="table-wrap"><table>').replace(/<\/table>/g, '</table></div>');
  return html;
}


module.exports = { buildLabelSheetHtml, buildIndexHtml }; /* @bundle-strip */
