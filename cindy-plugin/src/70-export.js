/* ============================================================================
 * 70-export.js — builds the complete file package (all deterministic)
 * ========================================================================== */
const { utf8Bytes } = require('./00-utils.js'); /* @bundle-strip */
const { buildWiringModel, buildMechanicalModel } = require('./20-diagrams.js'); /* @bundle-strip */
const { renderSvg } = require('./30-svg.js'); /* @bundle-strip */
const { buildLabelSheetHtml, buildIndexHtml } = require('./35-html.js'); /* @bundle-strip */
const { generatePdfReport } = require('./40-pdf.js'); /* @bundle-strip */
const { generateXlsx } = require('./50-xlsx.js'); /* @bundle-strip */
const { generateGlb, generateStl, buildPrintableParts, generatePartStl } = require('./60-glb.js'); /* @bundle-strip */

function csvField(s) {
  var v = String(s === undefined || s === null ? '' : s);
  // Neutralise spreadsheet formula injection (=, +, -, @, tab, CR at start of a field)
  if (/^[=+\-@\t\r]/.test(v)) v = "'" + v;
  if (/[",\r\n]/.test(v)) return '"' + v.replace(/"/g, '""') + '"';
  return v;
}

function buildLabelCsv(plan) {
  var rows = [['position', 'cell_id', 'placement_code', 'group', 'parallel_position', 'capacity_mah', 'internal_resistance_mohm', 'positive_terminal', 'grid_row', 'grid_col', 'placement']];
  for (var i = 0; i < plan.labels.length; i++) {
    var l = plan.labels[i];
    rows.push([i + 1, l.cell_id, l.placement_code, l.group, l.parallel_position, l.capacity_mah, l.internal_resistance_mohm, l.positive_up ? 'UP' : 'DOWN', l.layout_row, l.layout_col, l.placement]);
  }
  return rows.map(function (r) { return r.map(csvField).join(','); }).join('\r\n') + '\r\n';
}

function buildReadme(plan) {
  var c = plan.configuration;
  var m = plan.mechanical;
  var lines = [];
  lines.push('# ' + plan.project.name + ' — preliminary estimate package');
  lines.push('');
  lines.push('> **' + (plan.design_status_label || 'PRELIMINARY ESTIMATE — NOT CONSTRUCTION-APPROVED') + '**');
  lines.push('> ' + (plan.design_status_note || 'Preliminary concept/estimate only; exact datasheets, validation and qualified review required.'));
  lines.push('');
  lines.push('## Warnings & limitations');
  lines.push('');
  for (var wi = 0; wi < plan.warnings.length; wi++) lines.push('- ' + plan.warnings[wi]);
  lines.push('');
  lines.push('- Configuration: **' + c.series + 'S' + c.parallel + 'P**');
  lines.push('- Voltage: **' + c.nominal_v + ' V nominal**, ' + c.full_charge_v + ' V full, ' + c.cutoff_v + ' V cutoff (recommended cutoff ' + c.recommended_cutoff_v + ' V)');
  lines.push('- Capacity: **' + c.capacity_ah + ' Ah** (' + c.capacity_mah + ' mAh) / Energy: **' + c.energy_wh + ' Wh**');
  lines.push('- Cells: ' + plan.usedCells.length + ' used of ' + plan.inputs.total_cells_available + ' available (' + plan.discardedCells.length + ' spare)');
  lines.push('- BMS (placeholder): ' + plan.bms.type + ' / fuse ' + plan.bms.fuse_rating_a + ' A — ' + plan.bms.selection_status);
  lines.push('- Cell profile: ' + (plan.cellSpec.profile_source || 'not recorded'));
  lines.push('- Casing outer: ' + m.casing.outer_mm.width + ' x ' + m.casing.outer_mm.depth + ' x ' + m.casing.outer_mm.height + ' mm; pack: ' + m.pack_dimensions_mm.width + ' x ' + m.pack_dimensions_mm.depth + ' x ' + m.pack_dimensions_mm.height + ' mm');
  lines.push('- Estimated mass: ' + plan.weight_estimate.total_g + ' g (' + plan.weight_estimate.total_kg + ' kg)');
  lines.push('- Revision: ' + plan.project.revision + ' (' + plan.project.date + ') — engine v' + plan.engine_version + ' / plugin v' + plan.plugin_version);
  lines.push('');
  lines.push('## Files');
  lines.push('');
  lines.push('| File | Purpose |');
  lines.push('| --- | --- |');
  lines.push('| battery-pack-report.pdf | Preliminary estimate report (specs, warnings, netlist, cell map, drawings, generic BMS topology reference, BOM, verification checklist, labels) |');
  lines.push('| battery-pack-data.xlsx | Spreadsheet workbook (Summary, Cells, Pack Groups, Wiring, BMS Pinout, BOM, Mechanical, Labels, Assembly) |');
  lines.push('| wiring-diagram.svg | Vector wiring schematic (exact busbars, series links, nets, BMS taps) |');
  lines.push('| mechanical-layout.svg | Vector top view + side section with dimensions |');
  lines.push('| battery-pack-3d.glb | 3D assembly visualisation (glTF 2.0 binary; simplified placeholder geometry, no manufacturing tolerances) |');
  lines.push('| battery-pack-3d.stl | Multi-part assembly visualisation mesh (mm); NOT a single watertight printable enclosure |');
  lines.push('| printable-casing-body.stl | Manifold hollow casing tray (watertight check reported in the spec JSON); no bosses/gasket/tolerances |');
  lines.push('| printable-casing-lid.stl | Manifold lid plate; no screw holes or gasket groove |');
  lines.push('| cell-labels.html | Print-ready cell labels (open and print) |');
  lines.push('| cell-labels.csv | Cell labels / placement data table |');
  lines.push('| battery-pack-spec.json | Full machine-readable design spec, netlist, interconnect schedule, BOM, dimensions |');
  lines.push('| index.html | Visual overview page (open in browser) |');
  lines.push('');
  lines.push('## Key rules');
  lines.push('');
  lines.push('- Odd series groups (S1, S3, ...): cell positive terminal UP. Even groups: positive terminal DOWN.');
  lines.push('- Series links N1, N3, ... are welded on the TOP plane; N2, N4, ... on the BOTTOM plane. Each link joins S_k POS busbar to S_(k+1) NEG busbar.');
  lines.push('- Generic balance topology reference: nets N0..N' + plan.configuration.series + ' map to B0..B' + plan.configuration.series + ' in the diagram. This is NOT a plug-in harness order — follow the exact selected BMS manufacturer wiring diagram and terminal labels.');
  lines.push('- The assembly section is a verification-gate checklist only, not approved construction instructions. Obtain exact cell/BMS datasheets and qualified engineering review before building.');
  return lines.join('\n') + '\n';
}

function buildPackageFiles(plan) {
  var wiringModel = buildWiringModel(plan);
  var mechModel = buildMechanicalModel(plan);
  var wiringSvg = renderSvg(wiringModel);
  var mechSvg = renderSvg(mechModel);
  var pdfStr = generatePdfReport(plan, wiringModel, mechModel);
  var xlsxBytes = generateXlsx(plan);
  var glbBytes = generateGlb(plan);
  var stlStr = generateStl(plan);
  var printableParts = buildPrintableParts(plan);
  var labelsHtml = buildLabelSheetHtml(plan);
  var labelsCsv = buildLabelCsv(plan);
  var readme = buildReadme(plan);

  var files = [];
  function addText(name, mime, content) {
    files.push({ name: name, mime: mime, content: content, binary: false, bytes: utf8Bytes(content).length });
  }
  function addBin(name, mime, bytes) {
    files.push({ name: name, mime: mime, content: bytes, binary: true, bytes: bytes.length });
  }
  addText('battery-pack-report.pdf', 'application/pdf', pdfStr);
  addBin('battery-pack-data.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', xlsxBytes);
  addText('wiring-diagram.svg', 'image/svg+xml', wiringSvg);
  addText('mechanical-layout.svg', 'image/svg+xml', mechSvg);
  addBin('battery-pack-3d.glb', 'model/gltf-binary', glbBytes);
  addText('battery-pack-3d.stl', 'model/stl', stlStr);
  for (var pp = 0; pp < printableParts.length; pp++) addText(printableParts[pp].name + '.stl', 'model/stl', generatePartStl(printableParts[pp]));
  addText('cell-labels.html', 'text/html', labelsHtml);
  addText('cell-labels.csv', 'text/csv', labelsCsv);
  addText('README.md', 'text/markdown', readme);

  // spec json includes the manifest (excluding itself until added)
  var manifest = files.map(function (f) { return { name: f.name, mime: f.mime, bytes: f.bytes }; });
  var specObj = JSON.parse(JSON.stringify(plan));
  specObj.files = manifest;
  specObj.printable_parts = printableParts.map(function (pt) {
    return { name: pt.name, label: pt.label, note: pt.note, check: pt.check };
  });
  specObj.printable_parts_note = 'Separately exported STL solids. Only explicitly constructed parts are exported; the assembly STL is a visualisation, not a printable enclosure. The reported checks cover edge closure, manifoldness, winding consistency, degenerate triangles and signed volume only - NOT self-intersection, wall thickness, tolerances, fit or printability.';
  var specStr = JSON.stringify(specObj, null, 2);
  addText('battery-pack-spec.json', 'application/json', specStr);

  var manifest2 = files.map(function (f) { return { name: f.name, mime: f.mime, bytes: f.bytes }; });
  var indexHtml = buildIndexHtml(plan, manifest2, wiringSvg, mechSvg);
  addText('index.html', 'text/html', indexHtml);

  return { files: files, wiringModel: wiringModel, mechModel: mechModel, wiringSvg: wiringSvg, mechSvg: mechSvg };
}

module.exports = { csvField, buildLabelCsv, buildReadme, buildPackageFiles }; /* @bundle-strip */
