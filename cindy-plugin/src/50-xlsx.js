/* ============================================================================
 * 50-xlsx.js — minimal XLSX (Office Open XML) writer with stored ZIP entries
 * ========================================================================== */
const { xmlEscape, utf8Bytes, crc32Bytes, u16le, u32le } = require('./00-utils.js'); /* @bundle-strip */

function xlsxColName(n) {
  var s = '';
  n = n + 1;
  while (n > 0) {
    var rem = (n - 1) % 26;
    s = String.fromCharCode(65 + rem) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

function zipStoreFiles(files) {
  var out = [];
  var central = [];
  function push(b) { for (var i = 0; i < b.length; i++) out.push(b[i]); }
  var offset = 0;
  // fixed DOS timestamp: 2026-01-01 00:00:00
  var dosTime = 0x0000, dosDate = ((2026 - 1980) << 9) | (1 << 5) | 1;
  for (var f = 0; f < files.length; f++) {
    var nameBytes = utf8Bytes(files[f].name);
    var data = files[f].data;
    var crc = crc32Bytes(data);
    var size = data.length;
    var localOffset = offset;
    var lh = [].concat(
      u32le(0x04034b50), u16le(20), u16le(0x0800), u16le(0), u16le(dosTime), u16le(dosDate),
      u32le(crc), u32le(size), u32le(size), u16le(nameBytes.length), u16le(0)
    );
    push(lh); push(nameBytes); push(data);
    offset += lh.length + nameBytes.length + size;
    var ch = [].concat(
      u32le(0x02014b50), u16le(20), u16le(20), u16le(0x0800), u16le(0), u16le(dosTime), u16le(dosDate),
      u32le(crc), u32le(size), u32le(size), u16le(nameBytes.length), u16le(0), u16le(0), u16le(0), u16le(0),
      u32le(0), u32le(localOffset)
    );
    central.push({ header: ch, name: nameBytes });
  }
  var centralStart = offset;
  for (var c = 0; c < central.length; c++) {
    push(central[c].header); push(central[c].name);
    offset += central[c].header.length + central[c].name.length;
  }
  var eocd = [].concat(
    u32le(0x06054b50), u16le(0), u16le(0), u16le(files.length), u16le(files.length),
    u32le(offset - centralStart), u32le(centralStart), u16le(0)
  );
  push(eocd);
  return out;
}

function xlsxSheetXml(rows) {
  var xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>';
  for (var r = 0; r < rows.length; r++) {
    var row = rows[r];
    xml += '<row r="' + (r + 1) + '">';
    for (var c = 0; c < row.length; c++) {
      var v = row[c];
      if (v === undefined || v === null) continue;
      var ref = xlsxColName(c) + (r + 1);
      var style = r === 0 ? ' s="1"' : '';
      if (typeof v === 'number' && isFinite(v)) {
        xml += '<c r="' + ref + '"' + style + '><v>' + v + '</v></c>';
      } else {
        xml += '<c r="' + ref + '"' + style + ' t="inlineStr"><is><t xml:space="preserve">' + xmlEscape(String(v)) + '</t></is></c>';
      }
    }
    xml += '</row>';
  }
  xml += '</sheetData></worksheet>';
  return xml;
}

function generateXlsx(plan) {
  var sheets = [];
  // Summary
  var sumRows = [
    ['Battery Pack Design Summary', plan.design_status_label || 'PRELIMINARY ESTIMATE — NOT CONSTRUCTION-APPROVED'],
    ['Design status', 'estimate (preliminary; not construction-approved)'],
    ['Design status note', plan.design_status_note || ''],
    ['Cell profile provenance', plan.cellSpec.profile_source || 'not recorded'],
    ['Project', plan.project.name],
    ['Revision', plan.project.revision],
    ['Date', plan.project.date],
    ['Engine version', plan.engine_version],
    ['Plugin version', plan.plugin_version],
    ['Configuration', plan.configuration.series + 'S' + plan.configuration.parallel + 'P'],
    ['Nominal voltage (V)', plan.configuration.nominal_v],
    ['Full charge voltage (V)', plan.configuration.full_charge_v],
    ['Cutoff voltage (V)', plan.configuration.cutoff_v],
    ['Design capacity (mAh)', plan.configuration.capacity_mah],
    ['Design capacity (Ah)', plan.configuration.capacity_ah],
    ['Energy (Wh)', plan.configuration.energy_wh],
    ['Max continuous (A)', plan.configuration.max_continuous_a],
    ['Charge current (A)', plan.configuration.charge_current_a],
    ['Pack IR cell-side (mOhm)', plan.configuration.pack_ir_mohm],
    ['Cells used', plan.usedCells.length],
    ['Cells available', plan.inputs.total_cells_available],
    ['Spare cells', plan.discardedCells.length],
    ['BMS (placeholder)', plan.bms.type],
    ['BMS selection status', plan.bms.selection_status],
    ['Current limit basis', plan.configuration.current_limit_basis],
    ['Fuse (A, heuristic)', plan.bms.fuse_rating_a],
    ['Fuse selection status', plan.bms.fuse_selection_status],
    ['Nickel rating status', plan.nickel.rating_status],
    ['Recommended charger', plan.configuration.charger_recommended],
    ['Nickel strip layers', plan.nickel.recommended_layers],
    ['Nickel strip single layer rating (A)', plan.nickel.single_strip_rating_a],
    ['Nickel strip total length (m)', plan.nickel.total_length_m],
    ['Warnings & limitations', (plan.warnings || []).join(' | ')],
    ['Protection coordination status', plan.protection_coordination.status],
    ['Protection coordination summary', plan.protection_coordination.summary],
    ['Thermal estimate status', plan.thermal_estimate.status],
    ['Thermal heat generation (W)', plan.thermal_estimate.heat_generation_w],
    ['Thermal steady-state rise (K)', plan.thermal_estimate.steady_state_delta_k],
    ['Thermal lumped steady-state (degC)', plan.thermal_estimate.steady_state_cell_c],
    ['Current sharing status', plan.current_sharing.status],
    ['Current sharing discharge current (A)', plan.current_sharing.discharge_current_a],
    ['Per-cell current min / mean / max (A)', plan.current_sharing.per_cell_current.min_a + ' / ' + plan.current_sharing.per_cell_current.mean_a + ' / ' + plan.current_sharing.per_cell_current.max_a],
    ['Cells over current limit', plan.current_sharing.cells_over_limit],
    ['Pack width (mm)', plan.mechanical.pack_dimensions_mm.width],
    ['Pack depth (mm)', plan.mechanical.pack_dimensions_mm.depth],
    ['Pack height (mm)', plan.mechanical.pack_dimensions_mm.height],
    ['Casing inner W x D x H (mm)', plan.mechanical.casing.inner_mm.width + ' x ' + plan.mechanical.casing.inner_mm.depth + ' x ' + plan.mechanical.casing.inner_mm.height],
    ['Casing outer W x D x H (mm)', plan.mechanical.casing.outer_mm.width + ' x ' + plan.mechanical.casing.outer_mm.depth + ' x ' + plan.mechanical.casing.outer_mm.height],
    ['Casing wall (mm)', plan.mechanical.casing.wall_mm],
    ['Casing material', plan.mechanical.casing.material_recommended],
    ['Estimated mass (g)', plan.weight_estimate.total_g],
    ['Estimated mass (kg)', plan.weight_estimate.total_kg],
    ['Engineering notes', plan.engineering_notes || ''],
    ['Notes source', plan.engineering_notes_source || 'deterministic']
  ];
  sheets.push({ name: 'Summary', rows: sumRows });

  // Cells
  var cellRows = [['#', 'Cell ID', 'Label', 'Group', 'Parallel position', 'Capacity mAh', 'IR mOhm', 'Positive terminal', 'Grid row', 'Grid col', 'Block x mm', 'Block z mm', 'Placement', 'Label line']];
  plan.usedCells.forEach(function (c) {
    cellRows.push([c.position, c.id, c.label, 'S' + c.group_index, c.parallel_position, c.capacity_mah, c.internal_resistance_mohm, c.positive_plane === 'top' ? 'UP' : 'DOWN', c.layout_row, c.layout_col, c.block_x_mm, c.block_z_mm, c.placement, c.id + ' | ' + c.capacity_mah + ' mAh | IR ' + c.internal_resistance_mohm + ' | ' + c.label]);
  });
  if (plan.discardedCells.length) {
    cellRows.push([]);
    cellRows.push(['Unused spare cells', 'Cell ID', 'Capacity mAh', 'IR mOhm', 'Status']);
    plan.discardedCells.forEach(function (c) { cellRows.push(['', c.id, c.capacity_mah, c.internal_resistance_mohm, c.status]); });
  }
  sheets.push({ name: 'Cells', rows: cellRows });

  // Per-cell connections (which exact cell connects to which cell)
  var ccRows = [['Cell ID', 'Label', 'Group', 'Parallel pos', 'Grid row', 'Grid col', 'Placement', '+ busbar net', '- busbar net', 'Parallel connected to (same group)', 'Series OUT link', 'Series OUT plane', 'Series OUT to group', 'Series OUT to cells', 'Series IN link', 'Series IN plane', 'Series IN from group', 'Series IN from cells', 'BMS tap +', 'BMS tap -']];
  (plan.cell_connections || []).forEach(function (r) {
    ccRows.push([
      r.cell_id, r.label, r.group, r.parallel_position, r.grid_row, r.grid_col, r.placement,
      r.positive_busbar_net, r.negative_busbar_net,
      (r.parallel_connected_to || []).join(', '),
      r.series_out_link || 'PACK+ -> fuse F1 -> LOAD+', r.series_out_plane || '-', r.series_out_to_group || '-', (r.series_out_to_cells || []).join(', ') || '-',
      r.series_in_link || 'PACK- / BMS B-', r.series_in_plane || '-', r.series_in_from_group || '-', (r.series_in_from_cells || []).join(', ') || '-',
      r.bms_tap_positive, r.bms_tap_negative
    ]);
  });
  sheets.push({ name: 'Cell Connections', rows: ccRows });

  // Packs / groups
  var packRows = [['Group', 'Capacity mAh (conservative)', 'Sum capacity mAh', 'Delta mAh', 'Min mAh', 'Max mAh', 'Equivalent IR mOhm', 'Avg IR mOhm', 'Positive plane', 'Negative plane', 'Grid row', 'Grid col', 'Cells']];
  plan.groups.forEach(function (g) {
    packRows.push(['S' + g.index, g.capacity_mah, g.sum_capacity_mah, g.delta_mah, g.min_capacity_mah, g.max_capacity_mah, g.equivalent_ir_mohm, g.average_ir_mohm, g.positive_plane, g.negative_plane, g.layout_row, g.layout_col, g.cells.map(function (c) { return c.id + ':' + c.capacity_mah; }).join(', ')]);
  });
  sheets.push({ name: 'Pack Groups', rows: packRows });

  // Wiring
  var wireRows = [['TYPE', 'Net', 'Plane', 'BMS pin', 'Connections']];
  plan.nets.forEach(function (n) {
    wireRows.push(['NET', n.net, n.plane, 'B' + n.index + ' / pin ' + n.bms_pin, n.name + ' :: ' + n.connections.join(' ; ')]);
  });
  wireRows.push([]);
  wireRows.push(['TYPE', 'ID', 'Type', 'Plane', 'Net', 'Polarity', 'Groups', 'Cells', 'Length mm', 'Layers', 'Total length mm', 'Width mm', 'Thickness mm', 'Note']);
  plan.interconnects.forEach(function (ic) {
    wireRows.push(['INTERCONNECT', ic.id, ic.type, ic.plane, ic.net, ic.polarity || '', ic.groups.join(','), ic.cells.join(','), ic.length_mm, ic.layers, ic.total_length_mm, ic.width_mm, ic.thickness_mm, ic.note]);
  });
  sheets.push({ name: 'Wiring', rows: wireRows });

  // BMS
  var bmsRows = [
    ['BMS specification', ''],
    ['Type', plan.bms.type],
    ['Series', plan.bms.series],
    ['Continuous discharge A', plan.bms.continuous_discharge_a],
    ['Peak discharge A', plan.bms.peak_discharge_a],
    ['Charge current A', plan.bms.charge_a],
    ['Balance wires', plan.bms.balance_wires_count],
    ['Connector', plan.bms.connector],
    ['Fuse rating A', plan.bms.fuse_rating_a],
    [],
    ['Pin', 'Signal', 'Net', 'Connects to'],
  ];
  plan.bms.pinout.forEach(function (p) { bmsRows.push([p.pin, p.signal, p.net, p.connects_to]); });
  bmsRows.push([]);
  bmsRows.push(['Pad', 'Connects to', 'Note']);
  plan.bms.main_connections.forEach(function (m) { bmsRows.push([m.pad, m.connects_to, m.note]); });
  sheets.push({ name: 'BMS Pinout', rows: bmsRows });

  // BOM
  var bomRows = [['Ref', 'Category', 'Description', 'Qty', 'Unit', 'Spec', 'Note']];
  plan.bom.forEach(function (b) { bomRows.push([b.ref, b.category, b.description, b.qty, b.unit, b.spec, b.note]); });
  sheets.push({ name: 'BOM', rows: bomRows });

  // Dimensions
  var mech = plan.mechanical;
  var dimRows = [
    ['Mechanical / casing', ''],
    ['Pack width mm', mech.pack_dimensions_mm.width],
    ['Pack depth mm', mech.pack_dimensions_mm.depth],
    ['Pack height mm', mech.pack_dimensions_mm.height],
    ['Casing inner width mm', mech.casing.inner_mm.width],
    ['Casing inner depth mm', mech.casing.inner_mm.depth],
    ['Casing inner height mm', mech.casing.inner_mm.height],
    ['Casing outer width mm', mech.casing.outer_mm.width],
    ['Casing outer depth mm', mech.casing.outer_mm.depth],
    ['Casing outer height mm', mech.casing.outer_mm.height],
    ['Wall thickness mm', mech.casing.wall_mm],
    ['Lid thickness mm', mech.casing.lid_thickness_mm],
    ['Side padding mm', mech.casing.padding_side_mm],
    ['Bottom padding mm', mech.casing.padding_bottom_mm],
    ['BMS top clearance mm', mech.casing.bms_clearance_top_mm],
    ['Cavity volume L', mech.casing.cavity_volume_l],
    ['Estimated casing mass g', mech.casing.estimated_mass_g],
    ['Cell block width mm', mech.block_width_mm],
    ['Cell block length mm', mech.block_length_mm],
    ['Block gap mm', mech.block_gap_mm],
    ['Grid cols', mech.grid_cols],
    ['Grid rows', mech.grid_rows],
    ['BMS compartment width mm', mech.casing.bms_compartment.width_mm],
    ['BMS compartment depth mm', mech.casing.bms_compartment.depth_mm],
    ['BMS compartment height mm', mech.casing.bms_compartment.height_mm],
    ['Recommended material', mech.casing.material_recommended],
    ['Polarity rule', mech.polarity_rule],
    [],
    ['Weight estimate', 'grams'],
    ['Cells', plan.weight_estimate.cells_g],
    ['Holders', plan.weight_estimate.holders_g],
    ['Casing', plan.weight_estimate.casing_g],
    ['Nickel', plan.weight_estimate.nickel_g],
    ['BMS', plan.weight_estimate.bms_g],
    ['Wires + connectors', plan.weight_estimate.wires_connectors_g],
    ['TOTAL', plan.weight_estimate.total_g],
    [],
    ['Group', 'Row', 'Col', 'Block center x mm', 'Block center z mm']
  ];
  mech.group_positions.forEach(function (p) { dimRows.push(['S' + p.group_index, p.layout_row, p.layout_col, p.block_center_x_mm, p.block_center_z_mm]); });
  sheets.push({ name: 'Mechanical', rows: dimRows });

  // Labels
  var labelRows = [['Cell ID', 'Placement code', 'Group', 'Parallel pos', 'Capacity mAh', 'IR mOhm', 'Line 1', 'Line 2', 'Line 3']];
  plan.labels.forEach(function (l) {
    labelRows.push([l.cell_id, l.placement_code, l.group, l.parallel_position, l.capacity_mah, l.internal_resistance_mohm, l.line1, l.line2, l.line3]);
  });
  sheets.push({ name: 'Labels', rows: labelRows });

  // Assembly
  var asmRows = [['Step', 'Title', 'Detail']];
  plan.assembly_steps.forEach(function (s) { asmRows.push([s.step, s.title, s.detail]); });
  sheets.push({ name: 'Assembly', rows: asmRows });

  // ---- Build OOXML ----
  var files = [];
  function addFile(name, text) { files.push({ name: name, data: utf8Bytes(text) }); }
  var ct = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
    + '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
    + '<Default Extension="xml" ContentType="application/xml"/>'
    + '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
    + '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>';
  for (var i = 0; i < sheets.length; i++) {
    ct += '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>';
  }
  ct += '</Types>';
  addFile('[Content_Types].xml', ct);

  addFile('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>');

  var wb = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>';
  for (i = 0; i < sheets.length; i++) {
    wb += '<sheet name="' + xmlEscape(sheets[i].name) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>';
  }
  wb += '</sheets></workbook>';
  addFile('xl/workbook.xml', wb);

  var rels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">';
  for (i = 0; i < sheets.length; i++) {
    rels += '<Relationship Id="rId' + (i + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>';
  }
  rels += '<Relationship Id="rId' + (sheets.length + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>';
  addFile('xl/_rels/workbook.xml.rels', rels);

  var styles = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
    + '<fonts count="2"><font><sz val="10"/><name val="Calibri"/></font><font><b/><sz val="10"/><name val="Calibri"/></font></fonts>'
    + '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>'
    + '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>'
    + '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
    + '<cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs>'
    + '</styleSheet>';
  addFile('xl/styles.xml', styles);

  for (i = 0; i < sheets.length; i++) {
    addFile('xl/worksheets/sheet' + (i + 1) + '.xml', xlsxSheetXml(sheets[i].rows));
  }

  return zipStoreFiles(files);
}

module.exports = { xlsxColName, zipStoreFiles, xlsxSheetXml, generateXlsx }; /* @bundle-strip */
