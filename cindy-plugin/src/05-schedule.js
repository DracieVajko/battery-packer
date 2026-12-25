/* ============================================================================
 * 05-schedule.js — mechanical layout, cell-to-cell schedule, BOM builder
 * ========================================================================== */
const { round1, round2, padNum } = require('./00-utils.js'); /* @bundle-strip */

var WIRE_AWG = [
  { awg: 20, area_mm2: 0.52, amp_a: 5 },
  { awg: 18, area_mm2: 0.82, amp_a: 8 },
  { awg: 16, area_mm2: 1.31, amp_a: 13 },
  { awg: 14, area_mm2: 2.08, amp_a: 20 },
  { awg: 12, area_mm2: 3.31, amp_a: 30 },
  { awg: 10, area_mm2: 5.26, amp_a: 45 },
  { awg: 8, area_mm2: 8.37, amp_a: 65 },
  { awg: 6, area_mm2: 13.3, amp_a: 90 },
  { awg: 4, area_mm2: 21.2, amp_a: 130 },
  { awg: 2, area_mm2: 33.6, amp_a: 180 }
];
function selectWireAwg(currentA) {
  for (var i = 0; i < WIRE_AWG.length; i++) if (WIRE_AWG[i].amp_a >= currentA) return WIRE_AWG[i];
  return WIRE_AWG[WIRE_AWG.length - 1];
}

function computeMechanical(series, parallel, spec, sizeByGroup, layoutCols) {
  // Compact pitch-continuous grid: group blocks share the holder grid, no internal gaps.
  var holderWall = spec.holder_wall_mm;
  var blockW = parallel * spec.pitch_mm;
  var blockL = spec.pitch_mm;
  var best = null;
  var forcedCols = (layoutCols !== undefined && layoutCols !== null) ? Number(layoutCols) : null;
  if (forcedCols !== null && (!isFinite(forcedCols) || Math.floor(forcedCols) !== forcedCols || forcedCols < 1 || forcedCols > series)) {
    throw new Error('layout_cols must be an integer between 1 and series count (' + series + ')');
  }
  for (var cols = forcedCols !== null ? forcedCols : 1; cols <= (forcedCols !== null ? forcedCols : series); cols++) {
    var rows = Math.ceil(series / cols);
    var w = cols * blockW + 2 * holderWall;
    var d = rows * blockL + 2 * holderWall;
    var aspect = Math.max(w / d, d / w);
    var score = (w * d) * (1 + 0.15 * aspect);
    if (!best || score < best.score - 1e-6) best = { cols: cols, rows: rows, width: w, depth: d, score: score };
  }
  var packW = round1(best.width);
  var packD = round1(best.depth);
  var cols2 = best.cols, rows2 = best.rows;
  var positions = [];
  for (var i = 0; i < series; i++) {
    var row = Math.floor(i / cols2);
    var inRow = i % cols2;
    var col = (row % 2 === 0) ? inRow : (cols2 - 1 - inRow);
    var blockCenterX = -packW / 2 + holderWall + col * blockW + blockW / 2;
    var blockCenterZ = -packD / 2 + holderWall + row * blockL + blockL / 2;
    positions.push({
      group_index: i + 1,
      layout_row: row + 1,
      layout_col: col + 1,
      block_center_x_mm: round1(blockCenterX),
      block_center_z_mm: round1(blockCenterZ)
    });
  }
  var packH = round1(spec.holder_height_mm);
  var wall = 2.5, sidePad = 1.5, bottomPad = 2.0, bmsClear = 10.0, lidT = 2.0;
  var innerW = round1(packW + 2 * sidePad);
  var innerD = round1(packD + 2 * sidePad);
  var innerH = round1(packH + bottomPad + bmsClear);
  var outerW = round1(innerW + 2 * wall);
  var outerD = round1(innerD + 2 * wall);
  var outerH = round1(innerH + wall + lidT);
  var cavityVolCm3 = (innerW * innerD * innerH) / 1000;
  var wallVolMm3 = outerW * outerD * outerH - innerW * innerD * innerH;
  var casingMassG = Math.round((wallVolMm3 / 1000) * 1.15);
  return {
    cell_orientation: 'vertical (all cells stand upright, alternating polarity per series group)',
    polarity_rule: 'Odd series groups (S1, S3, ...): positive terminal UP, negative DOWN. Even series groups (S2, S4, ...): positive terminal DOWN, negative UP.',
    holder_wall_mm: holderWall,
    block_width_mm: round1(blockW),
    block_length_mm: round1(blockL),
    block_gap_mm: 0,
    grid_cols: cols2,
    grid_rows: rows2,
    layout_cols_requested: forcedCols,
    group_positions: positions,
    pack_dimensions_mm: { width: packW, depth: packD, height: packH },
    casing: {
      material_recommended: 'FR4 / ABS V0 2.5 mm (or 3D-printed PETG-CF with 2.5 mm walls)',
      wall_mm: wall,
      padding_side_mm: sidePad,
      padding_bottom_mm: bottomPad,
      bms_clearance_top_mm: bmsClear,
      lid_thickness_mm: lidT,
      inner_mm: { width: innerW, depth: innerD, height: innerH },
      outer_mm: { width: outerW, depth: outerD, height: outerH },
      cavity_volume_l: round2(cavityVolCm3 / 1000),
      estimated_mass_g: casingMassG,
      bms_compartment: { location: 'top of pack, inside enclosure', width_mm: round1(outerW - 16), depth_mm: round1(Math.min(40, outerD - 10)), height_mm: 10 },
      lid: 'screw-on lid with closed-cell foam gasket, 4x M3 screws',
      mounting: '4x M3 threaded inserts / standoffs at corners'
    }
  };
}

function buildCellConnectionRows(plan) {
  var rows = [];
  for (var gi = 0; gi < plan.groups.length; gi++) {
    var g = plan.groups[gi];
    var ids = g.cells.map(function (c) { return c.id; });
    var next = (gi + 1 < plan.groups.length) ? plan.groups[gi + 1] : null;
    var prev = (gi > 0) ? plan.groups[gi - 1] : null;
    var nextIds = next ? next.cells.map(function (c) { return c.id; }) : [];
    var prevIds = prev ? prev.cells.map(function (c) { return c.id; }) : [];
    var gNum = gi + 1;
    for (var ci = 0; ci < g.cells.length; ci++) {
      var c = g.cells[ci];
      var parWith = ids.filter(function (id) { return id !== c.id; });
      rows.push({
        cell_id: c.id,
        label: c.label,
        group: 'S' + gNum,
        group_index: gNum,
        parallel_position: c.parallel_position,
        placement: c.placement,
        grid_row: c.layout_row,
        grid_col: c.layout_col,
        positive_terminal_plane: c.positive_plane,
        negative_terminal_plane: c.negative_plane,
        positive_busbar_net: 'N' + gNum,
        negative_busbar_net: 'N' + (gNum - 1),
        parallel_connected_to: parWith,
        series_out_link: (gNum < plan.configuration.series) ? ('LINK-N' + gNum) : null,
        series_out_plane: (gNum < plan.configuration.series) ? ((gNum % 2 === 1) ? 'top' : 'bottom') : null,
        series_out_to_group: next ? ('S' + (gNum + 1)) : null,
        series_out_to_cells: nextIds,
        series_in_link: (gNum > 1) ? ('LINK-N' + (gNum - 1)) : null,
        series_in_plane: (gNum > 1) ? (((gNum - 1) % 2 === 1) ? 'top' : 'bottom') : null,
        series_in_from_group: prev ? ('S' + (gNum - 1)) : null,
        series_in_from_cells: prevIds,
        bms_tap_positive: 'B' + gNum,
        bms_tap_negative: 'B' + (gNum - 1)
      });
    }
  }
  return rows;
}

function computeBom(plan) {
  var S = plan.configuration.series;
  var P = plan.configuration.parallel;
  var spec = plan.cellSpec;
  var mech = plan.mechanical;
  var parallelStrip = round1((P - 1) * spec.pitch_mm + 12);
  var parallelCount = S * 2;
  var seriesLinkItems = plan.interconnects.filter(function (ic) { return ic.type === 'series link'; });
  var seriesCount = seriesLinkItems.length;
  var totalNickelMm = 0;
  for (var nci = 0; nci < plan.interconnects.length; nci++) {
    if (plan.interconnects[nci].type !== 'main tap') totalNickelMm += plan.interconnects[nci].length_mm;
  }
  var totalNickelMmWaste = totalNickelMm * 1.15;
  var nickelLayers = (plan.nickel && plan.nickel.recommended_layers) ? plan.nickel.recommended_layers : 1;
  totalNickelMmWaste = totalNickelMmWaste * nickelLayers;
  var nickelM = Math.ceil(totalNickelMmWaste / 100) / 10;
  var bms = plan.bms;
  var cont = bms.continuous_discharge_a;
  var conn = cont <= 30 ? 'XT60 (pair)' : (cont <= 40 ? 'XT90 (pair)' : 'XT90/XT120 or larger (verify datasheet)');
  var mainWire = selectWireAwg(cont);
  var fuseA = bms.fuse_rating_a;
  var balanceWireCount = S + 1;
  var balanceWireLenMm = balanceWireCount * 130;
  var mainWireLenMm = 3 * 160;
  var usedCells = plan.usedCells.length;
  var caseOuter = mech.casing.outer_mm;

  var cellName = spec.is_custom_size ? 'Li-ion cell, ' + spec.diameter_mm + ' x ' + spec.length_mm + ' mm' : '21700 Li-ion cell';
  var cellSize = spec.is_custom_size ? spec.diameter_mm + ' mm' : '21700';

  var items = [
    { ref: 'CELL', category: 'cells', description: cellName + ' (verify exact cell datasheet)', qty: usedCells, unit: 'pcs', spec: spec.label + ' / ' + plan.configuration.cell_capacity_range_mah + ' mAh / IR ' + plan.configuration.cell_ir_range_mohm + ' mOhm (profile: ' + (spec.profile_source || 'not recorded') + ')', note: 'Used cells. Capacity-grouped only; IR recorded, not optimised. Unused spare cells: ' + plan.discardedCells.length },
    { ref: 'HLD', category: 'mechanical', description: cellSize + ' cell holder / spacer, ' + spec.pitch_mm + ' mm pitch', qty: usedCells, unit: 'positions', spec: 'Holder block ' + round1(mech.block_width_mm) + ' x ' + round1(mech.block_length_mm) + ' mm per group block; ' + mech.grid_cols + ' x ' + mech.grid_rows + ' grid', note: 'Holds cells at ' + spec.pitch_mm + ' mm pitch; glue blocks to casing floor' },
    { ref: 'CASE', category: 'mechanical', description: 'Enclosure box, custom (PRELIMINARY estimate)', qty: 1, unit: 'pcs', spec: 'Outer ' + caseOuter.width + ' x ' + caseOuter.depth + ' x ' + caseOuter.height + ' mm, wall ' + mech.casing.wall_mm + ' mm, ' + mech.casing.material_recommended, note: 'Simplified estimate without tolerances; inner ' + mech.casing.inner_mm.width + ' x ' + mech.casing.inner_mm.depth + ' x ' + mech.casing.inner_mm.height + ' mm. BMS compartment is a conceptual location overlay — verify real BMS envelope/mounting/clearance/isolation/heat path.' },
    { ref: 'LID', category: 'mechanical', description: 'Enclosure lid + gasket', qty: 1, unit: 'set', spec: 'Lid plate ' + mech.casing.lid_thickness_mm + ' mm, closed-cell foam gasket', note: 'Screw-on, 4x M3 screws' },
    { ref: 'NKL', category: 'electrical', description: 'Pure nickel strip 8 mm x 0.15 mm (PRELIMINARY screening)', qty: nickelM, unit: 'm', spec: 'Arithmetic cut list: ' + parallelCount + ' parallel busbars @ ' + parallelStrip + ' mm + ' + seriesCount + ' series links (' + seriesLinkItems.map(function (x) { return x.length_mm; }).join('/') + ' mm); ' + nickelLayers + ' layer(s) per interconnect (+15% waste). Assumed single-layer value ' + (plan.nickel ? plan.nickel.single_strip_rating_a : 9.6) + ' A vs placeholder ' + cont + ' A current — NOT verified ampacity.', note: 'Preliminary placeholder; validate strip cross-section, weld/contact resistance, temperature rise, cooling and duty cycle. Follow qualified assembly procedure and exact datasheets. ' + (plan.nickel ? plan.nickel.note : '') },
    { ref: 'BMS', category: 'bms', description: 'BMS for ' + S + 'S Li-ion, common port (PLACEHOLDER — exact component not selected)', qty: 1, unit: 'pcs', spec: 'HEURISTIC placeholder: ' + bms.type + ', ' + cont + ' A continuous / ' + bms.peak_discharge_a + ' A peak assumed, charge ' + bms.charge_a + ' A heuristic, balance ' + S + 'S (' + balanceWireCount + ' wires B0..B' + S + ')', note: 'Exact BMS model, datasheet and manufacturer wiring diagram required. Generic balance topology reference only — NOT a plug-in harness order. Verify NTC, connector pinout and terminal names.' },
    { ref: 'BAL-W', category: 'electrical', description: 'Balance wire, 22 AWG silicone (placeholder)', qty: balanceWireCount, unit: 'pcs', spec: '130 mm each placeholder, ' + balanceWireCount + ' wires / labels per exact BMS wiring diagram (generic topology B0..B' + S + ')', note: 'Placeholder — exact labels, pin order and harness construction per selected BMS datasheet; verify with qualified review.' },
    { ref: 'PWR-W', category: 'electrical', description: 'Main power wire, ' + mainWire.awg + ' AWG silicone (placeholder)', qty: 3, unit: 'pcs', spec: '160 mm each placeholder; ' + mainWire.area_mm2 + ' mm2, assumed ' + mainWire.amp_a + ' A free-air ampacity for ' + cont + ' A (assumption, not a datasheet); terminal names (PACK+/PACK-/BMS B-/P-/LOAD+) to be reconciled with exact selected BMS schematic', note: 'Placeholder gauge from a fixed ampacity table; verify conductor ampacity for the real bundling/temperature, fusing, insulation and crimp/termination per qualified design and exact datasheets.' },
    { ref: 'FUSE', category: 'electrical', description: 'Main fuse + holder (HEURISTIC placeholder)', qty: 1, unit: 'set', spec: 'Placeholder ' + fuseA + ' A, DC voltage rating >= ' + round1(plan.configuration.full_charge_v * 1.25) + ' V (1.25 x ' + plan.configuration.full_charge_v + ' V full charge), DC interrupt rating from fault study, proper holder', note: 'Placeholder value derived heuristically. Do NOT use 32 V automotive ATO blade fuses or AC glass fuses on this pack; select a DC-rated fuse and holder, then reconcile terminal topology with the selected BMS schematic and qualified design.' },
    { ref: 'XT60', category: 'electrical', description: 'Main output connector (placeholder)', qty: 1, unit: 'pair', spec: conn + ' (heuristic based on placeholder BMS current)', note: 'Placeholder — verify connector current/voltage rating, mating pair and polarity against exact design; terminal naming to be confirmed with BMS schematic.' },
    { ref: 'PAPER', category: 'insulation', description: 'Insulator ring / fish paper ' + cellSize, qty: usedCells, unit: 'pcs', spec: 'Adhesive ' + cellSize + ' terminal insulator rings', note: 'Quantity estimate; follow qualified insulation/assembly procedure and exact cell holder instructions.' },
    { ref: 'HTS', category: 'insulation', description: 'PVC heat shrink sleeve / Kapton tape (placeholder)', qty: 1, unit: 'set', spec: '120 mm flat width shrink sleeve + Kapton tape roll placeholder', note: 'Placeholder quantity/spec; verify insulation system, temperature rating, creepage/clearance and qualified assembly procedure.' },
    { ref: 'M3', category: 'mechanical', description: 'M3 screw + threaded insert', qty: 4, unit: 'set', spec: 'M3 x 8 mm stainless, brass heat-set insert', note: 'Lid mounting at 4 corners' }
  ];
  return items;
}

module.exports = { WIRE_AWG, selectWireAwg, computeMechanical, buildCellConnectionRows, computeBom }; /* @bundle-strip */
