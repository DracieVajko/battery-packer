/* Battery Pack Builder plugin — built from src/ by build.cjs (do not edit main.js directly) */

/* ---- 00-utils.js ---- */
/* ============================================================================
 * 00-utils.js — pure utilities (no host APIs, runs in sandbox and Node)
 * Style note: src/* modules deliberately use ES5 var/function syntax so the
 * flat bundle runs in the Cindy browser sandbox without a transpiler; build
 * tooling and tests (not shipped in the bundle) use modern Node style.
 * ========================================================================== */

function padNum(n, w) {
  var s = String(n);
  while (s.length < w) s = '0' + s;
  return s;
}

function round1(n) { return Math.round(n * 10) / 10; }
function round2(n) { return Math.round(n * 100) / 100; }
function round3(n) { return Math.round(n * 1000) / 1000; }

function clampInt(v, lo, hi, dflt) {
  var n = Number(v);
  if (!isFinite(n)) return dflt;
  n = Math.round(n);
  if (n < lo) n = lo;
  if (n > hi) n = hi;
  return n;
}

function xmlEscape(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function svgEsc(s) { return xmlEscape(s); }

function hexToRgb01(hex) {
  var h = String(hex || '#000000').replace('#', '');
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  var r = parseInt(h.slice(0, 2), 16);
  var g = parseInt(h.slice(2, 4), 16);
  var b = parseInt(h.slice(4, 6), 16);
  if (!isFinite(r)) r = 0;
  if (!isFinite(g)) g = 0;
  if (!isFinite(b)) b = 0;
  return [r / 255, g / 255, b / 255];
}

/* UTF-8 encoding of a JS string -> plain array of byte values (no TextEncoder needed) */
function utf8Bytes(str) {
  var out = [];
  var s = String(str);
  for (var i = 0; i < s.length; i++) {
    var c = s.charCodeAt(i);
    if (c < 0x80) {
      out.push(c);
    } else if (c < 0x800) {
      out.push(0xC0 | (c >> 6), 0x80 | (c & 0x3F));
    } else if (c >= 0xD800 && c <= 0xDBFF && i + 1 < s.length) {
      var c2 = s.charCodeAt(++i);
      var cp = 0x10000 + ((c - 0xD800) << 10) + (c2 - 0xDC00);
      out.push(0xF0 | (cp >> 18), 0x80 | ((cp >> 12) & 0x3F), 0x80 | ((cp >> 6) & 0x3F), 0x80 | (cp & 0x3F));
    } else {
      out.push(0xE0 | (c >> 12), 0x80 | ((c >> 6) & 0x3F), 0x80 | (c & 0x3F));
    }
  }
  return out;
}

function bytesToBase64(bytes) {
  var B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  var out = [];
  var n = bytes.length;
  for (var i = 0; i < n; i += 3) {
    var b0 = bytes[i];
    var b1 = (i + 1 < n) ? bytes[i + 1] : 0;
    var b2 = (i + 2 < n) ? bytes[i + 2] : 0;
    var tri = (b0 << 16) | (b1 << 8) | b2;
    out.push(B64.charAt((tri >> 18) & 63));
    out.push(B64.charAt((tri >> 12) & 63));
    out.push(i + 1 < n ? B64.charAt((tri >> 6) & 63) : '=');
    out.push(i + 2 < n ? B64.charAt(tri & 63) : '=');
  }
  return out.join('');
}

function latin1Bytes(str) {
  var out = [];
  var s = String(str);
  for (var i = 0; i < s.length; i++) {
    var c = s.charCodeAt(i);
    out.push(c > 255 ? 63 : c);
  }
  return out;
}

var _CRC_TABLE = null;
function crc32Bytes(bytes) {
  if (!_CRC_TABLE) {
    _CRC_TABLE = [];
    for (var n = 0; n < 256; n++) {
      var c = n;
      for (var k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      _CRC_TABLE[n] = c >>> 0;
    }
  }
  var crc = 0xFFFFFFFF;
  for (var i = 0; i < bytes.length; i++) {
    crc = _CRC_TABLE[(crc ^ bytes[i]) & 0xFF] ^ (crc >>> 8);
  }
  return (crc ^ 0xFFFFFFFF) >>> 0;
}

/* Write 32/16-bit numbers into byte arrays (big endian) */
function u32be(v) {
  return [(v >>> 24) & 0xFF, (v >>> 16) & 0xFF, (v >>> 8) & 0xFF, v & 0xFF];
}
function u16le(v) { return [v & 0xFF, (v >>> 8) & 0xFF]; }
function u32le(v) {
  return [v & 0xFF, (v >>> 8) & 0xFF, (v >>> 16) & 0xFF, (v >>> 24) & 0xFF];
}

function fmtNum(n, digits) {
  var d = digits === undefined ? 1 : digits;
  if (typeof n !== 'number' || !isFinite(n)) return String(n);
  return n.toFixed(d);
}

/* Transliterate to printable ASCII for PDF base-14 fonts */
function toPdfAscii(s) {
  var map = {
    'á': 'a', 'ä': 'a', 'č': 'c', 'ď': 'd', 'é': 'e', 'ě': 'e', 'í': 'i', 'ľ': 'l', 'ĺ': 'l',
    'ň': 'n', 'ó': 'o', 'ô': 'o', 'ö': 'o', 'ŕ': 'r', 'ř': 'r', 'š': 's', 'ť': 't', 'ú': 'u',
    'ů': 'u', 'ü': 'u', 'ý': 'y', 'ž': 'z', 'Á': 'A', 'Ä': 'A', 'Č': 'C', 'Ď': 'D', 'É': 'E',
    'Ě': 'E', 'Í': 'I', 'Ľ': 'L', 'Ĺ': 'L', 'Ň': 'N', 'Ó': 'O', 'Ô': 'O', 'Ö': 'O', 'Ŕ': 'R',
    'Ř': 'R', 'Š': 'S', 'Ť': 'T', 'Ú': 'U', 'Ů': 'U', 'Ü': 'U', 'Ý': 'Y', 'Ž': 'Z',
    'µ': 'u', 'Ω': 'ohm', '°': ' deg', '–': '-', '—': '-', '•': '*', '²': '2', '³': '3',
    '·': '.', '→': '->', '←': '<-', '×': 'x', '≤': '<=', '≥': '>=', '±': '+/-', '∅': 'dia', 'Ø': 'dia', '−': '-',
    '✓': 'ok', '✗': 'x', '✔': 'ok', '✘': 'x', '“': '"', '”': '"', '’': "'", '‘': "'", '…': '...'
  };
  var out = '';
  var str = String(s);
  for (var i = 0; i < str.length; i++) {
    var ch = str[i];
    if (ch.charCodeAt(0) < 127) {
      out += ch;
    } else if (map[ch] !== undefined) {
      out += map[ch];
    } else {
      out += '?';
    }
  }
  return out;
}

function sanitizeSegment(s, dflt) {
  var v = String(s || '').trim();
  if (!v) return dflt;
  v = v.replace(/[^A-Za-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '');
  if (!v || !/^[A-Za-z0-9_]/.test(v)) v = (dflt || 'export');
  if (v.length > 64) v = v.slice(0, 64);
  return v;
}

function nowIsoDate() {
  // Deterministic enough timestamp string in ISO date form; uses wall time when available
  try {
    var d = new Date();
    return d.toISOString().slice(0, 10);
  } catch (e) {
    return '2026-01-01';
  }
}

function nowIsoStamp() {
  try { return new Date().toISOString(); } catch (e) { return '2026-01-01T00:00:00.000Z'; }
}

/* ---- 05-schedule.js ---- */
/* ============================================================================
 * 05-schedule.js — mechanical layout, cell-to-cell schedule, BOM builder
 * ========================================================================== */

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

/* ---- 10-engine.js ---- */
/* ============================================================================
 * 10-engine.js — battery pack design engine (pure, deterministic)
 * ========================================================================== */

var ENGINE_VERSION = '2.3.3';
var PLUGIN_VERSION = '2.3.3';

var CELL_SPECS = {
  '21700': {
    label: '21700 Li-ion',
    diameter_mm: 21.2,
    length_mm: 70.5,
    pitch_mm: 22.5,
    holder_wall_mm: 1.0,
    holder_height_mm: 74.0,
    nominal_v: 3.6,
    max_v: 4.2,
    min_v: 2.5,
    recommended_cutoff_v: 3.0,
    weight_g: 70,
    typical_current_a: 8,
    max_continuous_a: 8
  }
};

function getCellSpec(model) {
  var key = String(model || '21700');
  if (!CELL_SPECS[key]) throw new Error('Unsupported cell model "' + key + '". Supported: 21700, or "custom" with a complete cell_profile');
  return CELL_SPECS[key];
}

var PROFILE_FIELDS = ['nominal_v', 'max_v', 'min_v', 'recommended_cutoff_v', 'typical_current_a', 'max_continuous_a', 'diameter_mm', 'length_mm', 'pitch_mm', 'holder_wall_mm', 'holder_height_mm', 'weight_g'];
// Without these a cell cannot be sized or protected, so another cell's values must never stand in for them.
var REQUIRED_CUSTOM_FIELDS = ['diameter_mm', 'length_mm', 'nominal_v', 'max_v', 'min_v', 'max_continuous_a'];

/**
 * Resolve the cell used by the plan from the size preset and the caller's cell_profile.
 * Values the caller did not supply are listed in `assumed_fields`.
 */
function resolveCellSpec(model, profile) {
  var generic = CELL_SPECS['21700'];
  var hasProfile = !!profile && typeof profile === 'object';
  var isPreset = !!CELL_SPECS[String(model || '21700')];
  if (!isPreset && !hasProfile) getCellSpec(model); // throws the "Unsupported cell model" error
  var spec = JSON.parse(JSON.stringify(isPreset ? getCellSpec(model) : generic));
  spec.assumed_fields = [];
  if (!hasProfile) {
    spec.profile_source = 'generic 21700 size profile (NOT a manufacturer datasheet)';
    spec.is_generic_profile = true;
    return spec;
  }

  var given = Object.create(null);
  PROFILE_FIELDS.forEach(function (name) {
    if (profile[name] === undefined || profile[name] === null) return;
    var value = Number(profile[name]);
    if (!isFinite(value) || value <= 0) throw new Error('cell_profile.' + name + ' must be a positive number');
    spec[name] = value;
    given[name] = true;
  });
  if (!isPreset) {
    var missing = REQUIRED_CUSTOM_FIELDS.filter(function (name) { return !given[name]; });
    if (missing.length > 0) {
      throw new Error('Missing required cell_profile values for cell model "' + String(model).slice(0, 40) + '": ' + missing.join(', ') + '. Take them from the exact cell datasheet.');
    }
  }

  // Optional values follow the actual cell instead of the 21700 preset.
  if (given.diameter_mm && !given.pitch_mm) spec.pitch_mm = round1(spec.diameter_mm + generic.pitch_mm - generic.diameter_mm);
  if (given.length_mm && !given.holder_height_mm) spec.holder_height_mm = round1(spec.length_mm + generic.holder_height_mm - generic.length_mm);
  if ((given.diameter_mm || given.length_mm) && !given.weight_g) {
    spec.weight_g = round1(generic.weight_g * (spec.diameter_mm * spec.diameter_mm * spec.length_mm) / (generic.diameter_mm * generic.diameter_mm * generic.length_mm));
  }
  if (given.max_continuous_a && !given.typical_current_a) spec.typical_current_a = spec.max_continuous_a;
  if (!given.recommended_cutoff_v) spec.recommended_cutoff_v = Math.min(spec.nominal_v, Math.max(spec.min_v, spec.recommended_cutoff_v));

  if (spec.max_v <= spec.min_v) throw new Error('cell_profile max_v must be greater than min_v');
  if (spec.nominal_v < spec.min_v || spec.nominal_v > spec.max_v) throw new Error('cell_profile.nominal_v must be between min_v and max_v');
  if (spec.pitch_mm < spec.diameter_mm) throw new Error('cell_profile.pitch_mm must be at least diameter_mm (cells would overlap)');
  if (spec.holder_height_mm < spec.length_mm) throw new Error('cell_profile.holder_height_mm must be at least length_mm');

  spec.assumed_fields = PROFILE_FIELDS.filter(function (name) { return !given[name]; });
  var label = profile.label ? String(profile.label).trim().slice(0, 80) : '';
  spec.label = label || (isPreset ? spec.label : 'Custom cell (profile supplied)');
  spec.profile_source = 'user-provided cell_profile (verify against exact datasheet)'
    + (spec.assumed_fields.length > 0 ? '; assumed, not supplied: ' + spec.assumed_fields.join(', ') : '');
  spec.is_generic_profile = false;
  spec.is_custom_size = !isPreset || !!(given.diameter_mm || given.length_mm);
  return spec;
}

function normalizeCellsInput(args) {
  var out = [];
  var i;
  if (args.cells && Array.isArray(args.cells) && args.cells.length > 0) {
    for (i = 0; i < args.cells.length; i++) {
      var c = args.cells[i];
      var cap = typeof c === 'number' ? c : Number(c && (c.capacity_mah !== undefined ? c.capacity_mah : c.capacity));
      var irRaw = (typeof c === 'object' && c) ? (c.internal_resistance_mohm !== undefined ? c.internal_resistance_mohm : (c.ir !== undefined ? c.ir : c.internal_resistance)) : undefined;
      var ir = (irRaw === undefined || irRaw === null) ? undefined : Number(irRaw);
      var id = (typeof c === 'object' && c && c.id) ? String(c.id).replace(/[\x00-\x1f\x7f]/g, '').trim().slice(0, 64) : 'C' + padNum(i + 1, 3);
      if (!id) id = 'C' + padNum(i + 1, 3);
      if (!isFinite(cap) || cap <= 0 || Math.floor(cap) !== cap) throw new Error('Cell ' + id + ': capacity_mah must be a positive integer (mAh)');
      if (ir !== undefined && (!isFinite(ir) || ir <= 0)) throw new Error('Cell ' + id + ': internal_resistance_mohm must be positive');
      out.push({
        id: id,
        capacity_mah: cap,
        internal_resistance_mohm: isFinite(ir) && ir > 0 ? ir : 12,
        original_index: i
      });
    }
  } else if (args.capacities && Array.isArray(args.capacities) && args.capacities.length > 0) {
    for (i = 0; i < args.capacities.length; i++) {
      var v = Number(args.capacities[i]);
      if (!isFinite(v) || v <= 0 || Math.floor(v) !== v) throw new Error('capacities[' + i + '] must be a positive integer (mAh)');
      out.push({ id: 'C' + padNum(i + 1, 3), capacity_mah: v, internal_resistance_mohm: 12, original_index: i });
    }
  } else if (args.cell_count && Number(args.cell_count) > 0) {
    var n = clampInt(args.cell_count, 1, 5000, 1);
    var capAll = args.cell_capacity_mah ? Number(args.cell_capacity_mah) : 5000;
    var irAll = args.cell_internal_resistance_mohm ? Number(args.cell_internal_resistance_mohm) : 12;
    if (!isFinite(capAll) || capAll <= 0) throw new Error('cell_capacity_mah must be positive');
    if (!isFinite(irAll) || irAll <= 0) throw new Error('cell_internal_resistance_mohm must be positive');
    for (i = 0; i < n; i++) {
      out.push({ id: 'C' + padNum(i + 1, 3), capacity_mah: Math.round(capAll), internal_resistance_mohm: irAll, original_index: i });
    }
  } else {
    throw new Error('Provide cells[], capacities[] or cell_count');
  }
  if (out.length > 5000) throw new Error('Too many cells (max 5000)');
  // Ensure unique ids
  var seen = Object.create(null);
  for (i = 0; i < out.length; i++) {
    var base = out[i].id;
    var cand = base;
    var suffix = 1;
    while (seen[cand]) { cand = base + '-' + (++suffix); }
    seen[cand] = true;
    out[i].id = cand;
  }
  return out;
}

function evaluateAlternatives(cells, targetV) {
  var N = cells.length;
  var caps = cells.map(function (c) { return c.capacity_mah; }).sort(function (a, b) { return b - a; });
  var minCap = caps[caps.length - 1];
  var out = [];
  for (var S = 1; S <= N; S++) {
    var P = Math.floor(N / S);
    if (P < 1) continue;
    var nominal = S * 3.6;
    if (targetV && (nominal < targetV * 0.85 || nominal > targetV * 1.15)) continue;
    var used = S * P;
    var capAh = round2((P * minCap) / 1000);
    var wh = round1(nominal * capAh);
    out.push({ series: S, parallel: P, cells_used: used, cells_spare: N - used, nominal_v: round1(nominal), full_charge_v: round1(S * 4.2), above_60v_dc: S * 4.2 > 60, capacity_ah: capAh, energy_wh: wh });
  }
  out.sort(function (a, b) {
    if (targetV) {
      var da = Math.abs(a.nominal_v - targetV), db = Math.abs(b.nominal_v - targetV);
      if (Math.abs(da - db) > 0.05) return da - db;
      if (a.cells_used !== b.cells_used) return b.cells_used - a.cells_used;
    } else if (a.cells_used !== b.cells_used) {
      return b.cells_used - a.cells_used;
    }
    return a.series - b.series;
  });
  return out;
}

function chooseSeriesCount(cells, args) {
  var N = cells.length;
  if (args.series_count !== undefined && args.series_count !== null) {
    var Sraw = Number(args.series_count);
    if (!isFinite(Sraw) || Math.floor(Sraw) !== Sraw || Sraw < 1 || Sraw > N) {
      throw new Error('series_count must be an integer between 1 and number of cells (' + N + ')');
    }
    return { series: Sraw, auto: false };
  }
  var tv = args.target_voltage !== undefined && args.target_voltage !== null ? Number(args.target_voltage) : null;
  if (!tv || !isFinite(tv) || tv <= 0) throw new Error('Provide series_count or target_voltage');
  var alts = evaluateAlternatives(cells, tv);
  if (!alts.length) throw new Error('No series configuration fits target_voltage ' + tv + 'V with ' + N + ' cells');
  return { series: alts[0].series, auto: true, chosen_nominal_v: alts[0].nominal_v };
}

function groupDesignCapacity(pack) {
  if (!pack || pack.length === 0) return 0;
  var m = pack[0].capacity_mah;
  for (var i = 1; i < pack.length; i++) if (pack[i].capacity_mah < m) m = pack[i].capacity_mah;
  return pack.length * m;
}

function groupSumCapacity(pack) {
  var s = 0;
  for (var i = 0; i < pack.length; i++) s += pack[i].capacity_mah;
  return s;
}

function groupDelta(pack) {
  var mn = pack[0].capacity_mah, mx = pack[0].capacity_mah;
  for (var i = 1; i < pack.length; i++) {
    if (pack[i].capacity_mah < mn) mn = pack[i].capacity_mah;
    if (pack[i].capacity_mah > mx) mx = pack[i].capacity_mah;
  }
  return { min: mn, max: mx, delta: mx - mn };
}

function groupEquivalentIr(pack) {
  var inv = 0;
  for (var i = 0; i < pack.length; i++) {
    var ir = pack[i].internal_resistance_mohm || 12;
    inv += 1 / ir;
  }
  return inv > 0 ? round2(1 / inv) : 0;
}

function groupAvgIr(pack) {
  var s = 0;
  for (var i = 0; i < pack.length; i++) s += (pack[i].internal_resistance_mohm || 12);
  return round2(s / Math.max(1, pack.length));
}

/* Sliding window over capacity-desc sorted cells (same principle as packer.py) */
function findWindow(sorted, start, end, maxCellDiff, target) {
  if (start >= end) return { capacity: 0, startIndex: end, endIndex: end };
  var startIndex = start;
  var capacity = 0;
  var bestCap = 0, bestStart = start, bestEnd = start;
  for (var i = start; i < end; i++) {
    capacity += sorted[i].capacity_mah;
    while (sorted[startIndex].capacity_mah - sorted[i].capacity_mah > maxCellDiff) {
      capacity -= sorted[startIndex].capacity_mah;
      startIndex++;
    }
    if (capacity > target) {
      if (bestEnd > bestStart) {
        return { capacity: bestCap, startIndex: bestStart, endIndex: bestEnd };
      }
      return { capacity: capacity, startIndex: startIndex, endIndex: i + 1 };
    }
    if (capacity > bestCap) {
      bestCap = capacity;
      bestStart = startIndex;
      bestEnd = i + 1;
    }
  }
  return { capacity: bestCap, startIndex: bestStart, endIndex: bestEnd };
}

function validateGroupList(groups, maxCellDiff, maxPackDiff, seriesCount, expectedParallel) {
  if (!groups || groups.length < seriesCount) return { valid: false, reason: 'Not enough parallel groups to reach ' + seriesCount + 'S' };
  var minCap = Infinity, maxCap = 0;
  for (var k = 0; k < seriesCount; k++) {
    var g = groups[k];
    if (!g || g.length === 0) return { valid: false, reason: 'Group ' + (k + 1) + ' is empty' };
    if (expectedParallel !== undefined && expectedParallel !== null && g.length !== expectedParallel) {
      return { valid: false, reason: 'Group ' + (k + 1) + ' has ' + g.length + ' cells; uniform ' + seriesCount + 'S topology requires exactly ' + expectedParallel + ' cells per group' };
    }
    var d = groupDelta(g);
    if (d.delta > maxCellDiff) return { valid: false, reason: 'Group ' + (k + 1) + ' cell delta ' + d.delta + ' mAh exceeds ' + maxCellDiff };
    var cap = groupDesignCapacity(g);
    if (cap < minCap) minCap = cap;
    if (cap > maxCap) maxCap = cap;
  }
  if (maxCap - minCap > maxPackDiff) return { valid: false, reason: 'Pack capacity spread ' + (maxCap - minCap) + ' mAh exceeds ' + maxPackDiff };
  return { valid: true, minCap: minCap, maxCap: maxCap };
}

function packSeriesGroups(cells, seriesCount, maxCellDiff, maxPackDiff, capacityTarget) {
  if (!seriesCount || seriesCount <= 0) throw new Error('series_count must be positive');
  if (seriesCount > cells.length) throw new Error('Not enough cells (' + cells.length + ') for ' + seriesCount + 'S');
  if (!maxCellDiff || maxCellDiff <= 0) throw new Error('max_cell_difference_mah must be positive');
  if (!maxPackDiff || maxPackDiff <= 0) throw new Error('max_pack_difference_mah must be positive');

  var sorted = cells.slice().sort(function (a, b) {
    if (b.capacity_mah !== a.capacity_mah) return b.capacity_mah - a.capacity_mah;
    return String(a.id).localeCompare(String(b.id));
  });
  var P = Math.floor(sorted.length / seriesCount);
  if (P < 1) return null;
  var target0;
  if (capacityTarget !== undefined && capacityTarget !== null && Number(capacityTarget) > 0) {
    target0 = Math.floor(Number(capacityTarget));
  } else {
    target0 = 0;
    for (var t = 0; t < P; t++) target0 += sorted[t].capacity_mah;
    if (target0 <= 0) target0 = sorted[0].capacity_mah;
  }
  var step = Math.max(1, Math.round(sorted[sorted.length - 1].capacity_mah * 0.02));
  var target = target0;
  var maxIters = Math.min(6000, Math.ceil(target / step) + 2);
  for (var iter = 0; iter < maxIters && target > 0; iter++) {
    var groups = [];
    var discarded = [];
    var i = 0;
    while (i + P <= sorted.length && groups.length < seriesCount) {
      var candidate = sorted.slice(i, i + P);
      var d = groupDelta(candidate);
      var cap = groupDesignCapacity(candidate);
      if (d.delta > maxCellDiff || cap > target) {
        discarded.push(sorted[i]);
        i++;
        continue;
      }
      groups.push(candidate);
      i += P;
    }
    if (groups.length === seriesCount) {
      var val = validateGroupList(groups, maxCellDiff, maxPackDiff, seriesCount, P);
      if (val.valid) {
        while (i < sorted.length) { discarded.push(sorted[i]); i++; }
        return { used: groups, discarded: discarded, targetUsed: target, parallel: P };
      }
    }
    target -= step;
  }
  return null;
}

/**
 * Improve IR balance inside the capacity-feasible solution.
 * Deterministic best-first swaps: each swap must keep per-group capacity deltas
 * and the pack-level capacity spread within the configured limits.
 * @returns {number} number of swaps applied
 */
function balanceGroupsByIr(groups, maxCellDiff, maxPackDiff, maxSwaps) {
  if (groups.length < 2) return 0;
  var limit = maxSwaps || 200;
  var caps = groups.map(groupDesignCapacity);
  var swaps = 0;
  for (var s = 0; s < limit; s++) {
    var best = null;
    for (var a = 0; a < groups.length; a++) {
      for (var b = a + 1; b < groups.length; b++) {
        for (var i = 0; i < groups[a].length; i++) {
          for (var j = 0; j < groups[b].length; j++) {
            var ca = groups[a][i], cb = groups[b][j];
            if (ca.internal_resistance_mohm === cb.internal_resistance_mohm) continue;
            var ga = groups[a].slice(); ga[i] = cb;
            var gb = groups[b].slice(); gb[j] = ca;
            if (groupDelta(ga).delta > maxCellDiff || groupDelta(gb).delta > maxCellDiff) continue;
            var capA = groupDesignCapacity(ga), capB = groupDesignCapacity(gb);
            var lo = Math.min(capA, capB), hi = Math.max(capA, capB);
            for (var k = 0; k < caps.length; k++) {
              if (k === a || k === b) continue;
              if (caps[k] < lo) lo = caps[k];
              if (caps[k] > hi) hi = caps[k];
            }
            if (hi - lo > maxPackDiff) continue;
            var before = Math.max(groupEquivalentIr(groups[a]), groupEquivalentIr(groups[b]));
            var after = Math.max(groupEquivalentIr(ga), groupEquivalentIr(gb));
            var gain = before - after;
            if (gain > 1e-9 && (!best || gain > best.gain + 1e-12)) best = { a: a, b: b, i: i, j: j, gain: gain, capA: capA, capB: capB };
          }
        }
      }
    }
    if (!best) break;
    var tmp = groups[best.a][best.i];
    groups[best.a][best.i] = groups[best.b][best.j];
    groups[best.b][best.j] = tmp;
    caps[best.a] = best.capA;
    caps[best.b] = best.capB;
    swaps++;
  }
  return swaps;
}

/**
 * @typedef {Object} BatteryPackPlan
 * @property {Object} project - name/revision/date/history/assumptions
 * @property {Object} configuration - series/parallel/voltages/capacity/energy/charger
 * @property {Object} cellSpec - 21700 physical and electrical constants
 * @property {Object} mechanical - dimensions, grid positions, casing and weights
 * @property {Object} bms - type, current ratings, fuse and pinout
 * @property {Object} nickel - strip sizing, layer count and total length
 * @property {Array<Object>} groups - per-series-group cells with capacity and IR
 * @property {Array<Object>} usedCells - placed cells with label and coordinates
 * @property {Array<Object>} cell_connections - per-cell parallel/series connection map
 * @property {Array<Object>} nets - electrical nets N0..NS with BMS pins
 * @property {Array<Object>} interconnects - nickel strip cut/weld schedule
 * @property {Array<Object>} bom - bill of materials rows
 * @property {Array<Object>} labels - print-ready cell labels
 * @property {Array<Object>} assembly_steps - ordered build instructions
 */
/**
 * Build a complete deterministic battery pack plan from tool arguments.
 * @param {Object} args - cells/capacities/cell_count, series_count or target_voltage, limits
 * @returns {BatteryPackPlan}
 */
function buildPlan(args) {
  var spec = resolveCellSpec(args.cell_model, args.cell_profile);
  var cellProfileSource = spec.profile_source;
  var cellProfileIsGeneric = spec.is_generic_profile;
  var cells = normalizeCellsInput(args);
  var N = cells.length;
  var ch = chooseSeriesCount(cells, args);
  var S = ch.series;
  var P = Math.floor(N / S);
  if (P < 1) throw new Error('Not enough cells for ' + S + 'S (' + N + ' cells)');
  var minCapCell = cells[0].capacity_mah;
  var maxCapCell = cells[0].capacity_mah;
  var c;
  for (c = 1; c < cells.length; c++) {
    if (cells[c].capacity_mah < minCapCell) minCapCell = cells[c].capacity_mah;
    if (cells[c].capacity_mah > maxCapCell) maxCapCell = cells[c].capacity_mah;
  }
  var maxCellDiff = args.max_cell_difference_mah !== undefined && args.max_cell_difference_mah !== null
    ? Number(args.max_cell_difference_mah)
    : Math.max(50, Math.round((minCapCell + maxCapCell) / 2 * 0.03));
  var maxPackDiff = args.max_pack_difference_mah !== undefined && args.max_pack_difference_mah !== null
    ? Number(args.max_pack_difference_mah)
    : Math.max(200, Math.round((minCapCell + maxCapCell) / 2 * P * 0.05));
  var packed = packSeriesGroups(cells, S, maxCellDiff, maxPackDiff, args.capacity_target);
  if (!packed) throw new Error('No valid UNIFORM ' + S + 'S' + P + 'P pack configuration found with given cell capacities and limits. Standard SxP topology requires exactly ' + P + ' cells in every group; adjust limits/cell profile or choose another configuration.');
  var irBefore = Math.max.apply(null, packed.used.map(groupEquivalentIr));
  var irSwaps = balanceGroupsByIr(packed.used, maxCellDiff, maxPackDiff, 200);
  var irAfter = Math.max.apply(null, packed.used.map(groupEquivalentIr));
  if (packed.used.length !== S || packed.used.some(function (g) { return g.length !== P; })) {
    throw new Error('Topology invariant violated: standard ' + S + 'S' + P + 'P mode requires all series groups to contain exactly ' + P + ' cells');
  }

  var mech = computeMechanical(S, P, spec, packed.used.map(function (x) { return x.length; }), args.layout_cols);
  var posByGroup = Object.create(null);
  for (var gp = 0; gp < mech.group_positions.length; gp++) posByGroup[mech.group_positions[gp].group_index] = mech.group_positions[gp];

  var usedCells = [];
  var groups = [];
  var seq = 1;
  for (var gi = 0; gi < S; gi++) {
    var pack = packed.used[gi];
    var pos = posByGroup[gi + 1];
    var topPol = (gi + 1) % 2 === 1 ? '+' : '-';
    var bottomPol = topPol === '+' ? '-' : '+';
    var groupCells = [];
    for (var pi = 0; pi < pack.length; pi++) {
      var cell = pack[pi];
      var slotX = pos.block_center_x_mm + (pi - (pack.length - 1) / 2) * spec.pitch_mm;
      var cellRec = {
        id: cell.id,
        label: 'S' + (gi + 1) + '-P' + (pi + 1),
        position: seq,
        group_index: gi + 1,
        group_label: 'S' + (gi + 1),
        parallel_position: pi + 1,
        capacity_mah: cell.capacity_mah,
        internal_resistance_mohm: cell.internal_resistance_mohm,
        layout_row: pos.layout_row,
        layout_col: pos.layout_col,
        block_x_mm: pos.block_center_x_mm,
        block_z_mm: pos.block_center_z_mm,
        cell_x_mm: round1(slotX),
        cell_z_mm: round1(pos.block_center_z_mm),
        positive_plane: topPol === '+' ? 'top' : 'bottom',
        negative_plane: bottomPol === '+' ? 'top' : 'bottom',
        placement: 'Block S' + (gi + 1) + ' (grid row ' + pos.layout_row + ', col ' + pos.layout_col + '), slot P' + (pi + 1)
      };
      groupCells.push(cellRec);
      usedCells.push(cellRec);
      seq++;
    }
    groups.push({
      index: gi + 1,
      label: 'S' + (gi + 1),
      capacity_mah: groupDesignCapacity(pack),
      sum_capacity_mah: groupSumCapacity(pack),
      delta_mah: groupDelta(pack).delta,
      min_capacity_mah: groupDelta(pack).min,
      max_capacity_mah: groupDelta(pack).max,
      equivalent_ir_mohm: groupEquivalentIr(pack),
      average_ir_mohm: groupAvgIr(pack),
      positive_plane: topPol === '+' ? 'top' : 'bottom',
      negative_plane: bottomPol === '+' ? 'top' : 'bottom',
      layout_row: pos.layout_row,
      layout_col: pos.layout_col,
      cells: groupCells
    });
  }

  var usedIds = Object.create(null);
  usedCells.forEach(function (x) { usedIds[x.id] = true; });
  var discardedCells = [];
  for (var ci = 0; ci < cells.length; ci++) {
    if (!usedIds[cells[ci].id]) {
      discardedCells.push({ id: cells[ci].id, capacity_mah: cells[ci].capacity_mah, internal_resistance_mohm: cells[ci].internal_resistance_mohm, status: 'unused spare / not placed' });
    }
  }

  var packDesignCap = groups[0].capacity_mah;
  var totalPackCap = groups[0].sum_capacity_mah;
  for (var gg = 1; gg < groups.length; gg++) {
    if (groups[gg].capacity_mah < packDesignCap) packDesignCap = groups[gg].capacity_mah;
    if (groups[gg].sum_capacity_mah < totalPackCap) totalPackCap = groups[gg].sum_capacity_mah;
  }
  var nominalV = round1(S * spec.nominal_v);
  var fullV = round1(S * spec.max_v);
  var cutoffV = round1(S * spec.min_v);
  var recCutoffV = round1(S * spec.recommended_cutoff_v);
  var capacityAh = round2(packDesignCap / 1000);
  var energyWh = round1(nominalV * capacityAh);
  var packIr = 0;
  for (gg = 0; gg < groups.length; gg++) packIr += groups[gg].equivalent_ir_mohm;
  packIr = round1(packIr);

  // Configuration evaluation
  var tv = args.target_voltage !== undefined && args.target_voltage !== null ? Number(args.target_voltage) : null;
  var alternatives = evaluateAlternatives(cells, tv || nominalV);

  // BMS / current budget: derive from the weakest actual group and cell profile limit
  var cellMaxCont = Number(spec.max_continuous_a || spec.typical_current_a || 8);
  var weakestGroupCells = Math.min.apply(null, packed.used.map(function (g) { return g.length; }));
  var maxCont = round1(Math.max(0.1, weakestGroupCells * cellMaxCont));
  var contStandards = [20, 30, 40, 50, 60, 80, 100, 120, 150, 200];
  var contA = contStandards[contStandards.length - 1];
  for (var cs = 0; cs < contStandards.length; cs++) if (contStandards[cs] >= maxCont) { contA = contStandards[cs]; break; }
  var peakA = contA * 2;
  var chargeC = Number(spec.max_charge_c || 0.5);
  var chargeA = round1(Math.min(10, Math.max(0.5, capacityAh * chargeC)));
  var fuseStandards = [10, 15, 20, 25, 30, 40, 50, 60, 80, 100, 125];
  var fuseA = fuseStandards[fuseStandards.length - 1];
  for (var fs = 0; fs < fuseStandards.length; fs++) if (fuseStandards[fs] >= contA * 1.25) { fuseA = fuseStandards[fs]; break; }
  var pinout = [];
  for (var pk = 0; pk <= S; pk++) {
    var pinSignal = 'B' + pk;
    var pinConnect, pinNet;
    if (pk === 0) { pinConnect = 'S1 NEG busbar (PACK- main negative)'; pinNet = 'N0'; }
    else if (pk === S) { pinConnect = 'S' + S + ' POS busbar (PACK+ main positive)'; pinNet = 'N' + S; }
    else { pinConnect = 'Junction: S' + pk + ' POS busbar / S' + (pk + 1) + ' NEG busbar'; pinNet = 'N' + pk; }
    pinout.push({ pin: pk + 1, signal: pinSignal, connects_to: pinConnect, net: pinNet });
  }
  var bms = {
    type: S + 'S ' + contA + 'A BMS, Li-ion, common port',
    selection_status: 'PLACEHOLDER / heuristic — exact manufacturer model and datasheet required; not a selected component',
    current_basis: 'Weakest actual group: ' + weakestGroupCells + ' cell(s) x ' + cellMaxCont + ' A cell_profile limit = ' + maxCont + ' A; BMS rounded to next nominal standard ' + contA + ' A (heuristic, not a component rating)',
    fuse_selection_status: 'PLACEHOLDER / heuristic — DC voltage rating must be >= ' + round1(fullV * 1.25) + ' V (1.25 x ' + fullV + ' V full charge); verify DC interrupt rating, time-current curve, holder and conductor protection. 32 V automotive ATO blade fuses and AC glass fuses are NOT acceptable.',
    peak_discharge_note: 'Assumed 2x continuous (heuristic; verify exact BMS datasheet pulse duration/derating)',
    charge_current_note: 'Derived from ' + chargeC + ' C assumed cell charge rate x ' + capacityAh + ' Ah pack capacity (cap 10 A); verify exact cell/BMS charge limits and temperature range',
    pinout_generic: true,
    pinout_note: 'GENERIC balance topology reference only — DO NOT use as a plug-in harness order. Follow the exact selected BMS manufacturer wiring diagram and terminal labels; verify with qualified review before connection.',
    series: S,
    continuous_discharge_a: contA,
    peak_discharge_a: peakA,
    charge_a: chargeA,
    cell_current_budget_a: maxCont,
    balance_wires_count: S + 1,
    connector: (S + 1) + '-pin balance connector',
    fuse_rating_a: fuseA,
    main_connections: [
      { pad: 'B-', connects_to: 'PACK- (N0, S1 negative busbar)', note: 'Main negative — short thick wire directly from BMS B- pad to S1 NEG busbar' },
      { pad: 'P-', connects_to: 'LOAD- (external negative output)', note: 'Protected negative output to XT60 black lead' },
      { pad: 'PACK+ sense / B+', connects_to: 'S' + S + ' POS busbar (N' + S + ') via balance harness pin B' + S, note: 'BMS senses pack positive through the balance connector B' + S },
      { pad: 'LOAD+', connects_to: 'PACK+ busbar through fuse F1 (' + fuseA + ' A)', note: 'Fuse in series on main positive before XT60 red lead' }
    ],
    pinout: pinout,
    features: ['cell over-voltage protection', 'cell under-voltage protection', 'over-current / short-circuit protection', 'temperature sensing (NTC)', 'passive balancing']
  };


  // ---- Component intake (exact datasheet values are user-supplied; nothing is invented) ----
  function readProfile(key, fields) {
    var raw = args[key];
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    var out = { provided: true, source: 'user-provided ' + key + ' (verify against exact datasheet)' };
    for (var i = 0; i < fields.length; i++) {
      var f = fields[i];
      if (raw[f] !== undefined && raw[f] !== null && raw[f] !== '') {
        var n = Number(raw[f]);
        if (!isFinite(n) || n <= 0) throw new Error(key + '.' + f + ' must be a positive number');
        out[f] = n;
      }
    }
    if (raw.label) out.label = String(raw.label).trim().slice(0, 80);
    return out;
  }
  var compBms = readProfile('bms_profile', ['max_continuous_a', 'max_charge_a', 'min_voltage_v', 'max_voltage_v', 'series_supported', 'peak_a', 'balance_wires']);
  var compFuse = readProfile('fuse_profile', ['rating_a', 'voltage_rating_v', 'interrupt_rating_a', 'time_constant_ms']);
  var compWire = readProfile('wire_profile', ['ampacity_a', 'cross_section_mm2', 'insulation_temp_c']);
  var compConn = readProfile('connector_profile', ['rating_a', 'rating_v']);

  var coordination = [];
  function coord(id, check, status, detail) { coordination.push({ id: id, check: check, status: status, detail: detail }); }

  var requiredCont = maxCont;
  if (compBms) {
    coord('BMS-CONT', 'BMS continuous rating vs cell-limited load', compBms.max_continuous_a >= requiredCont ? 'pass' : 'fail',
      'BMS ' + compBms.max_continuous_a + ' A vs ' + requiredCont + ' A cell-limited estimate (weakest group ' + weakestGroupCells + ' x ' + cellMaxCont + ' A)');
    if (compBms.max_voltage_v !== undefined) coord('BMS-VMAX', 'BMS maximum voltage vs pack full charge', compBms.max_voltage_v >= fullV ? 'pass' : 'fail', 'BMS ' + compBms.max_voltage_v + ' V vs pack ' + fullV + ' V full charge');
    if (compBms.min_voltage_v !== undefined) coord('BMS-VMIN', 'BMS minimum voltage vs pack cutoff', compBms.min_voltage_v <= cutoffV ? 'pass' : 'fail', 'BMS ' + compBms.min_voltage_v + ' V vs pack ' + cutoffV + ' V cutoff');
    if (compBms.series_supported !== undefined) coord('BMS-SERIES', 'BMS series support', compBms.series_supported === S ? 'pass' : 'fail', 'BMS supports ' + compBms.series_supported + 'S; pack is ' + S + 'S');
    if (compBms.max_charge_a !== undefined) coord('BMS-CHARGE', 'Charge current vs BMS charge limit', chargeA <= compBms.max_charge_a ? 'pass' : 'fail', 'planned ' + chargeA + ' A (heuristic) vs BMS ' + compBms.max_charge_a + ' A');
  } else {
    coord('BMS-CONT', 'BMS continuous rating vs cell-limited load', 'unverifiable', 'No BMS selected (heuristic placeholder ' + contA + ' A)');
  }

  if (compFuse) {
    coord('FUSE-BMS', 'Fuse rating vs BMS continuous current', compFuse.rating_a >= contA * 1.25 ? 'pass' : 'fail', 'Fuse ' + compFuse.rating_a + ' A vs required >= ' + round1(contA * 1.25) + ' A (1.25 x placeholder BMS ' + contA + ' A)');
    if (compFuse.voltage_rating_v !== undefined) coord('FUSE-V', 'Fuse voltage rating vs pack full charge', compFuse.voltage_rating_v >= fullV ? 'pass' : 'fail', 'Fuse ' + compFuse.voltage_rating_v + ' V DC vs pack ' + fullV + ' V');
    if (compWire && compWire.ampacity_a !== undefined) coord('FUSE-WIRE', 'Fuse rating vs conductor ampacity', compFuse.rating_a <= compWire.ampacity_a ? 'pass' : 'fail', 'Fuse ' + compFuse.rating_a + ' A vs wire ampacity ' + compWire.ampacity_a + ' A');
    if (compFuse.interrupt_rating_a !== undefined && args.prospective_short_circuit_a !== undefined && args.prospective_short_circuit_a !== null) {
      coord('FUSE-INTERRUPT', 'Fuse interrupt rating vs prospective fault current', compFuse.interrupt_rating_a >= Number(args.prospective_short_circuit_a) ? 'pass' : 'fail', 'Fuse ' + compFuse.interrupt_rating_a + ' A vs prospective ' + Number(args.prospective_short_circuit_a) + ' A');
    } else {
      coord('FUSE-INTERRUPT', 'Fuse interrupt rating vs prospective fault current', 'unverifiable', 'Provide fuse_profile.interrupt_rating_a and prospective_short_circuit_a (fault study)');
    }
  } else {
    coord('FUSE-BMS', 'Fuse rating vs BMS continuous current', 'unverifiable', 'No fuse selected (heuristic placeholder ' + fuseA + ' A)');
  }

  if (compWire) {
    coord('WIRE-LOAD', 'Conductor ampacity vs cell-limited load', compWire.ampacity_a >= requiredCont ? 'pass' : 'fail', 'Wire ' + compWire.ampacity_a + ' A vs ' + requiredCont + ' A');
  } else {
    coord('WIRE-LOAD', 'Conductor ampacity vs cell-limited load', 'unverifiable', 'No wire selected');
  }
  if (compConn) {
    coord('CONN-LOAD', 'Connector rating vs cell-limited load', compConn.rating_a >= requiredCont ? 'pass' : 'fail', 'Connector ' + compConn.rating_a + ' A vs ' + requiredCont + ' A');
    if (compConn.rating_v !== undefined) coord('CONN-V', 'Connector voltage rating vs pack full charge', compConn.rating_v >= fullV ? 'pass' : 'fail', 'Connector ' + compConn.rating_v + ' V vs pack ' + fullV + ' V');
  } else {
    coord('CONN-LOAD', 'Connector rating vs cell-limited load', 'unverifiable', 'No connector selected');
  }
  coord('PROT-COORD', 'Overall protection coordination', 'unverifiable', 'Requires selected BMS + fuse + conductor + connector datasheets, fault-current study and qualified review');

  // ---- First-order thermal estimate (0-D lumped, steady state; NOT a thermal simulation) ----
  var th = (args.thermal && typeof args.thermal === 'object') ? args.thermal : {};
  var thAmbient = th.ambient_c !== undefined ? Number(th.ambient_c) : 25;
  var thH = th.cooling_coefficient_w_per_m2k !== undefined ? Number(th.cooling_coefficient_w_per_m2k) : 5;
  if (!isFinite(thAmbient)) throw new Error('thermal.ambient_c must be a number');
  if (!isFinite(thH) || thH <= 0) throw new Error('thermal.cooling_coefficient_w_per_m2k must be positive');
  var thCurrent = th.current_a !== undefined ? Number(th.current_a) : maxCont;
  if (!isFinite(thCurrent) || thCurrent <= 0) throw new Error('thermal.current_a must be positive');
  var thR = th.effective_resistance_mohm !== undefined ? Number(th.effective_resistance_mohm) : packIr;
  if (!isFinite(thR) || thR <= 0) throw new Error('thermal.effective_resistance_mohm must be positive');
  var thAreaM2 = 2 * ((mech.casing.outer_mm.width * mech.casing.outer_mm.depth) + (mech.casing.outer_mm.width * mech.casing.outer_mm.height) + (mech.casing.outer_mm.depth * mech.casing.outer_mm.height)) / 1e6;
  var thHeatW = thCurrent * thCurrent * (thR / 1000);
  var thDeltaK = thHeatW / (thH * thAreaM2);
  var thMassKg = (usedCells.length * spec.weight_g + weightPreCells()) / 1000;
  var thCp = th.cell_cp_j_per_kgk !== undefined ? Number(th.cell_cp_j_per_kgk) : 1000;
  if (!isFinite(thCp) || thCp <= 0) throw new Error('thermal.cell_cp_j_per_kgk must be positive');
  var thTauS = (thMassKg * thCp) / (thH * thAreaM2);
  var thermal = {
    status: 'FIRST-ORDER LUMPED ESTIMATE ONLY — not a thermal simulation, no cell-level gradient, no runaway or ageing model',
    current_a: round1(thCurrent),
    effective_resistance_mohm: round1(thR),
    resistance_basis: th.effective_resistance_mohm !== undefined ? 'user-provided effective resistance' : 'cell-side pack IR only (excludes interconnects, welds, fuse, BMS, wiring and contact resistance -> under-estimates heating)',
    heat_generation_w: round2(thHeatW),
    surface_area_m2: round3(thAreaM2),
    cooling_coefficient_w_per_m2k: thH,
    ambient_c: thAmbient,
    steady_state_delta_k: round1(thDeltaK),
    steady_state_cell_c: round1(thAmbient + thDeltaK),
    thermal_mass_kg: round2(thMassKg),
    thermal_time_constant_s: Math.round(thTauS),
    assumptions: [
      'Uniform cell temperature (single lumped node); no hot spots, no cell-to-cell gradient',
      'Steady state: heat generated equals heat removed by convection only (h = ' + thH + ' W/m2K, assumed)',
      'Convection from casing outer surface ' + round3(thAreaM2) + ' m2; no conduction to mounts, no forced air',
      'Heat source I^2 R with R = ' + round1(thR) + ' mOhm (' + (th.effective_resistance_mohm !== undefined ? 'user value' : 'cell-side IR only') + ')',
      'No temperature dependence of resistance, no SOC dependence, no ageing, no thermal runaway or propagation',
      'Thermal mass ' + round2(thMassKg) + ' kg with cp ' + thCp + ' J/kgK (assumed)'
    ],
    note: 'Use only as a rough sanity check. Validate with measured temperature rise under the exact duty cycle, cooling and cell datasheet limits.'
  };

  // Helper used by the thermal mass above (cells + holders + casing + BMS/wiring, excluding nickel).
  function weightPreCells() {
    return Math.round((mech.pack_dimensions_mm.width * mech.pack_dimensions_mm.depth * 5 / 1000) * 1.05) + mech.casing.estimated_mass_g + 70 + 95;
  }


  // ---- First-order current sharing inside each parallel group (ideal DC, equal OCV) ----
  var shareCurrent = (args.discharge_current_a !== undefined && args.discharge_current_a !== null) ? Number(args.discharge_current_a) : maxCont;
  if (!isFinite(shareCurrent) || shareCurrent <= 0) throw new Error('discharge_current_a must be positive');
  var groupConductance = 0;
  var groupShare = [];
  for (var gsi = 0; gsi < groups.length; gsi++) {
    var gcond = 0;
    for (var gc = 0; gc < groups[gsi].cells.length; gc++) gcond += 1 / groups[gsi].cells[gc].internal_resistance_mohm;
    groupConductance += gcond;
    groupShare.push({ index: groups[gsi].index, conductance: gcond, equivalent_ir_mohm: round2(1 / gcond) });
  }
  // Series string: group resistances add. (1/sum G would be the parallel value and is wrong here.)
  var shareReq = packIr;
  var shareCells = [];
  var worstCell = null;
  for (var sg = 0; sg < groups.length; sg++) {
    var sgCond = groupShare[sg].conductance;
    for (var sc = 0; sc < groups[sg].cells.length; sc++) {
      var sCell = groups[sg].cells[sc];
      var cellI = shareCurrent * (1 / sCell.internal_resistance_mohm) / sgCond;
      var rec = {
        cell_id: sCell.id,
        group: groups[sg].index,
        internal_resistance_mohm: sCell.internal_resistance_mohm,
        current_a: round2(cellI),
        share_of_pack_pct: round1((cellI / shareCurrent) * 100),
        power_w: round2(cellI * cellI * sCell.internal_resistance_mohm / 1000)
      };
      shareCells.push(rec);
      if (!worstCell || cellI > worstCell.current_a_raw) { rec.current_a_raw = cellI; worstCell = rec; }
    }
  }
  var shareCurrents = shareCells.map(function (x) { return x.current_a; });
  var shareMax = Math.max.apply(null, shareCurrents);
  var shareMin = Math.min.apply(null, shareCurrents);
  var shareMean = round2(shareCurrents.reduce(function (a, b) { return a + b; }, 0) / shareCurrents.length);
  var cellsOverLimit = shareCells.filter(function (x) { return x.current_a > cellMaxCont + 1e-9; }).length;
  for (var swc = 0; swc < shareCells.length; swc++) delete shareCells[swc].current_a_raw;
  var currentSharing = {
    status: 'FIRST-ORDER IDEAL DC ESTIMATE ONLY — equal OCV/SOC/temperature assumed; excludes interconnect, weld, fuse, BMS, wiring and contact resistance',
    discharge_current_a: round1(shareCurrent),
    pack_equivalent_ir_mohm: round2(shareReq),
    pack_voltage_sag_v: round2(shareCurrent * shareReq / 1000),
    cell_limit_a: cellMaxCont,
    per_cell_current: { min_a: shareMin, mean_a: shareMean, max_a: shareMax, max_over_mean_ratio: round2(shareMax / Math.max(0.01, shareMean)), spread_a: round2(shareMax - shareMin) },
    cells_over_limit: cellsOverLimit,
    worst_cell: worstCell ? { cell_id: worstCell.cell_id, group: worstCell.group, current_a: worstCell.current_a, internal_resistance_mohm: worstCell.internal_resistance_mohm } : null,
    group_equivalent_ir_mohm: groupShare.map(function (g) { return { group: g.index, equivalent_ir_mohm: g.equivalent_ir_mohm }; }),
    cells: shareCells,
    assumptions: [
      'All cells share the same open-circuit voltage, SOC and temperature; only ohmic IR differences split current',
      'Parallel group cells split current in inverse proportion to their DCIR (conductance model)',
      'Resistance is constant (no temperature or SOC dependence); no interconnect/weld/BMS/fuse/wire losses',
      'No transients, no BMS current limiting, no cell protection dynamics'
    ],
    note: 'Use to spot severe IR imbalance before paralleling. With equal IR every cell carries I_total / P. Validate against measured DCIR at a defined SOC/temperature.'
  };
  coord('CELL-SHARING', 'Per-cell current vs cell continuous limit', cellsOverLimit > 0 ? 'fail' : 'pass',
    'At ' + round1(shareCurrent) + ' A: max cell ' + shareMax + ' A (' + (worstCell ? worstCell.cell_id : '-') + ') vs limit ' + cellMaxCont + ' A; ' + cellsOverLimit + ' cell(s) over');

  var coordinationPass = coordination.filter(function (x) { return x.status === 'pass'; }).length;
  var coordinationFail = coordination.filter(function (x) { return x.status === 'fail'; }).length;
  var coordinationUnverified = coordination.filter(function (x) { return x.status === 'unverifiable'; }).length;

  // Nickel strip current rating / layers (conservative: 8 A/mm2 continuous in free air)
  var nickelStripWidth = 8, nickelStripThickness = 0.15, nickelCurrentDensity = 8;
  var singleStripRating = round1(nickelStripWidth * nickelStripThickness * nickelCurrentDensity);
  var nickelLayers = Math.max(1, Math.ceil(contA / singleStripRating));
  var copperEquivalentArea = round2((contA / nickelCurrentDensity) * 1.0);

  // Netlist
  var nets = [];
  for (var nk = 0; nk <= S; nk++) {
    var netName, netConnects = [], netPlane;
    if (nk === 0) {
      netName = 'N0 — PACK- / B0';
      netPlane = 'bottom';
      netConnects = ['S1 NEG busbar (all S1 cell negative terminals)', 'BMS main B- pad', 'BMS balance connector pin 1 (B0)', 'Main negative lead (through BMS P- to LOAD-)'];
    } else if (nk === S) {
      netName = 'N' + S + ' — PACK+ / B' + S;
      netPlane = (S % 2 === 1) ? 'top' : 'bottom';
      netConnects = ['S' + S + ' POS busbar (all S' + S + ' cell positive terminals)', 'BMS balance connector pin ' + (S + 1) + ' (B' + S + ')', 'Fuse F1 (' + fuseA + ' A) input; fuse output = LOAD+ (XT60 red lead)'];
    } else {
      netName = 'N' + nk + ' — junction S' + nk + '+' + ' / S' + (nk + 1) + '-' + ' / B' + nk;
      netPlane = (nk % 2 === 1) ? 'top' : 'bottom';
      netConnects = ['S' + nk + ' POS busbar (drain)', 'S' + (nk + 1) + ' NEG busbar (source)', 'BMS balance connector pin ' + (nk + 1) + ' (B' + nk + ')'];
    }
    nets.push({ index: nk, net: 'N' + nk, name: netName, plane: netPlane, connections: netConnects, bms_pin: nk + 1, bms_signal: 'B' + nk });
  }

  // Interconnect schedule (nickel strips)
  var interconnects = [];
  for (gi = 0; gi < S; gi++) {
    var gnum = gi + 1;
    var gCells = groups[gi].cells;
    interconnects.push({
      id: 'BB-S' + gnum + '-TOP',
      type: 'parallel busbar',
      plane: 'top',
      net: 'N' + (groups[gi].positive_plane === 'top' ? gnum : gnum - 1),
      polarity: groups[gi].positive_plane === 'top' ? '+' : '-',
      groups: ['S' + gnum],
      cells: gCells.map(function (x) { return x.id; }),
      length_mm: round1((P - 1) * spec.pitch_mm + 12),
      width_mm: 8,
      thickness_mm: 0.15,
      note: 'Joins all top terminals of S' + gnum + ' cells in parallel'
    });
    interconnects.push({
      id: 'BB-S' + gnum + '-BOTTOM',
      type: 'parallel busbar',
      plane: 'bottom',
      net: 'N' + (groups[gi].positive_plane === 'bottom' ? gnum : gnum - 1),
      polarity: groups[gi].positive_plane === 'bottom' ? '+' : '-',
      groups: ['S' + gnum],
      cells: gCells.map(function (x) { return x.id; }),
      length_mm: round1((P - 1) * spec.pitch_mm + 12),
      width_mm: 8,
      thickness_mm: 0.15,
      note: 'Joins all bottom terminals of S' + gnum + ' cells in parallel'
    });
  }
  var LINK_OVERLAP_MM = 4;
  for (var lk = 1; lk < S; lk++) {
    var plane = (lk % 2 === 1) ? 'top' : 'bottom';
    var lpA = posByGroup[lk], lpB = posByGroup[lk + 1];
    var sameRowLink = lpA.layout_row === lpB.layout_row;
    var centerDist = sameRowLink ? mech.block_width_mm : mech.block_length_mm;
    // Along a row the busbar is long in the link direction; across rows the busbar is only
    // 8 mm deep, so the link is extended to overlap each busbar edge by LINK_OVERLAP_MM.
    var linkLenMm = round1(centerDist + (sameRowLink ? 0 : 2 * LINK_OVERLAP_MM));
    interconnects.push({
      id: 'LINK-N' + lk,
      type: 'series link',
      plane: plane,
      net: 'N' + lk,
      groups: ['S' + lk, 'S' + (lk + 1)],
      cells: [],
      orientation: sameRowLink ? 'horizontal (same row)' : 'vertical (row wrap)',
      center_distance_mm: centerDist,
      length_mm: linkLenMm,
      width_mm: 8,
      thickness_mm: 0.15,
      note: 'Connects S' + lk + ' POS busbar to S' + (lk + 1) + ' NEG busbar on the ' + plane + ' plane (' + (sameRowLink ? 'horizontal' : 'vertical') + ', ' + linkLenMm + ' mm); BMS balance tap B' + lk + ' attaches here'
    });
  }
  // End tags
  interconnects.push({ id: 'MAIN-NEG', type: 'main tap', plane: 'bottom', net: 'N0', groups: ['S1'], cells: [], length_mm: 0, width_mm: 0, thickness_mm: 0, note: 'Main negative lead (' + selectWireAwg(contA).awg + ' AWG black, 160 mm) from S1 NEG busbar to BMS B-' });
  interconnects.push({ id: 'MAIN-POS', type: 'main tap', plane: (S % 2 === 1) ? 'top' : 'bottom', net: 'N' + S, groups: ['S' + S], cells: [], length_mm: 0, width_mm: 0, thickness_mm: 0, note: 'Main positive lead (' + selectWireAwg(contA).awg + ' AWG red, 160 mm) from S' + S + ' POS busbar to fuse F1 (' + fuseA + ' A) then LOAD+/XT60 red' });

  for (var ixc = 0; ixc < interconnects.length; ixc++) {
    var icx = interconnects[ixc];
    if (icx.type === 'main tap') { icx.layers = 0; icx.total_length_mm = 0; }
    else { icx.layers = nickelLayers; icx.total_length_mm = round1(icx.length_mm * nickelLayers); }
  }
  // labels
  var labelSheet = usedCells.map(function (x) {
    return {
      cell_id: x.id,
      placement_code: x.label,
      group: 'S' + x.group_index,
      group_index: x.group_index,
      positive_up: x.group_index % 2 === 1,
      layout_row: x.layout_row,
      layout_col: x.layout_col,
      parallel_position: x.parallel_position,
      capacity_mah: x.capacity_mah,
      internal_resistance_mohm: x.internal_resistance_mohm,
      placement: x.placement,
      line1: x.id + '  |  ' + x.label,
      line2: x.capacity_mah + ' mAh  |  IR ' + x.internal_resistance_mohm + ' mOhm',
      line3: 'S' + x.group_index + ' P' + x.parallel_position + '  |  row ' + x.layout_row + ' col ' + x.layout_col
    };
  });

  var projectName = String(args.project_name || 'Battery Pack').trim().slice(0, 80);
  var revision = String(args.revision || 'A').trim().slice(0, 12);
  var dateStr = nowIsoDate();

  var capRange = minCapCell === maxCapCell ? String(minCapCell) : (minCapCell + '-' + maxCapCell);
  var usedIrs = usedCells.map(function (x) { return x.internal_resistance_mohm; });
  var minIr = Math.min.apply(null, usedIrs), maxIr = Math.max.apply(null, usedIrs);

  // weight estimate
  var parallelStripW = round1((P - 1) * spec.pitch_mm + 12);
  var nickelBaseMmW = 0;
  for (var nbi = 0; nbi < interconnects.length; nbi++) {
    if (interconnects[nbi].type !== 'main tap') nickelBaseMmW += interconnects[nbi].length_mm;
  }
  var totalNickelMmWasteW = nickelBaseMmW * 1.15 * nickelLayers;
  var totalNickelM = Math.ceil(totalNickelMmWasteW / 100) / 10;
  var nickelSpec = {
    strip_width_mm: nickelStripWidth,
    strip_thickness_mm: nickelStripThickness,
    current_density_a_per_mm2: nickelCurrentDensity,
    single_strip_rating_a: singleStripRating,
    continuous_current_a: contA,
    recommended_layers: nickelLayers,
    total_length_m: totalNickelM,
    rating_status: 'PRELIMINARY arithmetic screening only — NOT verified ampacity or electrothermal rating',
    note: 'Preliminary current-density screening only (assumes 8 A/mm2 free-air for 8 x 0.15 mm pure nickel; not a conductor rating). Stacking ' + nickelLayers + ' layer(s) per busbar/link is an unverified placeholder; validate strip cross-section (' + copperEquivalentArea + ' mm2 copper-equivalent area), weld/contact resistance, temperature rise, cooling and duty cycle with a qualified engineer and measurements.'
  };
  var chargerSpec = {
    chemistry: 'Li-ion',
    cells_series: S,
    cc_cv_voltage_v: fullV,
    max_charge_current_a: chargeA,
    estimated_charge_time_h: round2(capacityAh / Math.max(0.1, chargeA)),
    selection_status: 'placeholder recommendation — verify exact charger and BMS charge limits',
    time_estimate_note: 'Simplified Ah / CC-current quotient only; CC-CV taper, temperature, balancing and BMS interruptions are not modelled.',
    note: 'Preliminary recommendation: verify charger chemistry, ' + S + 'S CC/CV voltage (' + fullV + ' V) and current limit <= ' + chargeA + ' A against exact cell and BMS datasheets. Estimated time is a lower-order estimate, not a runtime prediction.'
  };
  var weight = {
    cells_g: Math.round(usedCells.length * spec.weight_g),
    holders_g: Math.round((mech.pack_dimensions_mm.width * mech.pack_dimensions_mm.depth * 5 / 1000) * 1.05),
    casing_g: mech.casing.estimated_mass_g,
    nickel_g: Math.round(totalNickelMmWasteW * 8 * 0.15 * 8.9e-3),
    bms_g: 70,
    wires_connectors_g: 95,
    total_g: 0,
    note: 'Estimated mass; verify final assembly on scale'
  };
  weight.total_g = weight.cells_g + weight.holders_g + weight.casing_g + weight.nickel_g + weight.bms_g + weight.wires_connectors_g;
  weight.total_kg = round2(weight.total_g / 1000);

  // warnings/provenance
  var minIrUsed = Math.min.apply(null, usedIrs);
  var maxIrUsed = Math.max.apply(null, usedIrs);
  var warnings = [
    'DESIGN STATUS: ESTIMATE — preliminary concept/estimate only; NOT construction-approved. Do not build from this output without qualified engineering review and exact datasheets.',
    'Cell profile: ' + cellProfileSource + (cellProfileIsGeneric ? ' — values are generic assumptions, not a manufacturer datasheet; provide cell_profile for traceable limits.' : ''),
    'BMS, fuse, connector, cable and charge current are heuristic placeholders, not selected hardware; verify exact datasheets, protection coordination and terminal/pinout documentation.',
    'Nickel strip layer count is preliminary arithmetic screening only, not verified ampacity; weld/contact resistance, temperature rise, cooling and duty cycle are not modelled.',
    'No electrothermal (coupled), cell-level thermal-gradient or ageing model is implemented; only a first-order lumped steady-state thermal estimate is provided (not a thermal simulation) and no runtime, thermal-runaway or usable-energy prediction is provided.',
    'Pack capacity/energy are nominal estimates; usable energy under load, temperature and ageing is not calculated.',
    'IR is recorded and summarised only; grouping optimises capacity and does not match or constrain DCIR.',
    'STL export is a multi-part assembly visualisation mesh, not a single watertight printable enclosure; casing/BMS/fuse geometry is simplified placeholder.',
    'BMS compartment, fuse/connector footprints and wire routes are conceptual overlays, not a verified mechanical/thermal design; verify real component envelopes, mounting, clearances, isolation and heat path.',
    'Assembly steps are verification gates/checklists only; exact cell and BMS manufacturer procedures and qualified review are required.'
  ];
  if (minIrUsed !== maxIrUsed && (maxIrUsed - minIrUsed) > Math.max(2, 0.25 * minIrUsed)) {
    warnings.push('Cell IR spread ' + minIrUsed + '-' + maxIrUsed + ' mOhm detected; grouping does not optimise IR — review current sharing before paralleling.');
  }
  if (cellProfileIsGeneric) {
    warnings.push('Generic 21700 voltage/current/geometry values used (nominal 3.6 V, max 4.2 V, min 2.5 V, 8 A continuous assumption). Replace with exact datasheet-backed cell_profile.');
  }
  if (!cellProfileIsGeneric && spec.assumed_fields.length > 0) {
    warnings.push('CELL PROFILE: these values were not supplied and are assumed: ' + spec.assumed_fields.map(function (name) { return name + '=' + spec[name]; }).join(', ') + '. Replace them with exact datasheet values.');
  }
  if (contA < maxCont || fuseA < contA * 1.25) {
    warnings.push('PLACEHOLDER LIMIT: the cells allow ' + maxCont + ' A, but the placeholder list ends at BMS ' + contA + ' A / fuse ' + fuseA + ' A. These two values are not matched to each other or to the pack; select both from exact datasheets.');
  }
  if (cellsOverLimit > 0) {
    warnings.push('CURRENT SHARING: ' + cellsOverLimit + ' cell(s) exceed the ' + cellMaxCont + ' A cell profile limit at ' + round1(shareCurrent) + ' A pack current (max ' + shareMax + ' A on ' + (worstCell ? worstCell.cell_id : '-') + '). IR imbalance must be corrected before paralleling.');
  }
  if (contA > maxCont) {
    warnings.push('BMS placeholder ' + contA + ' A exceeds the ' + maxCont + ' A cell-limited estimate: at ' + contA + ' A each cell would carry ' + round1(contA / weakestGroupCells) + ' A vs the ' + cellMaxCont + ' A profile limit. Select a BMS rated for the real limit or lower the load.');
  }
  if (nickelLayers > 2) {
    warnings.push('NICKEL: ' + nickelLayers + ' stacked layers are arithmetic screening only; stacking more than 2 layers is difficult to weld reliably and shares current unevenly. Consider a Ni-Cu sandwich or copper busbar of at least ' + copperEquivalentArea + ' mm2.');
  }
  if (fullV > 60) {
    warnings.push('VOLTAGE: full charge ' + fullV + ' V exceeds the common 60 V DC boundary; confirm the target standard, insulation, clearance and connector ratings before use.');
  }
  var groupIrSpread = Math.max.apply(null, groups.map(function (g) { return g.equivalent_ir_mohm; })) / Math.max(0.001, Math.min.apply(null, groups.map(function (g) { return g.equivalent_ir_mohm; })));
  if (groupIrSpread > 1.2) {
    warnings.push('IR SPREAD: group equivalent IR varies by ' + round2(groupIrSpread) + 'x; current sharing is uneven. Match cells by measured DCIR before paralleling.');
  }
  if (coordinationFail > 0) {
    warnings.push('PROTECTION COORDINATION: ' + coordinationFail + ' check(s) FAILED against supplied component data (' + coordination.filter(function (x) { return x.status === 'fail'; }).map(function (x) { return x.id; }).join(', ') + '). Do not build until resolved by a qualified engineer.');
  }
  if (coordinationUnverified > 0) {
    warnings.push('PROTECTION COORDINATION: ' + coordinationUnverified + ' of ' + coordination.length + ' checks unverifiable (' + coordinationPass + ' pass, ' + coordinationFail + ' fail) because BMS/fuse/conductor/connector are placeholders or fault data is missing.');
  }
  warnings.push('THERMAL: first-order lumped estimate only (' + thermal.heat_generation_w + ' W at ' + thermal.current_a + ' A -> ~' + thermal.steady_state_delta_k + ' K rise, ~' + thermal.steady_state_cell_c + ' degC surface lumped) with assumed convection; NOT a thermal simulation, no cell gradient, no runaway/ageing. Validate by measurement.');
  if (thermal.steady_state_delta_k > 30) {
    warnings.push('THERMAL: estimated rise ' + thermal.steady_state_delta_k + ' K is high; verify cooling, duty cycle, current limit and cell temperature limits with a qualified engineer.');
  }

  // assembly steps — verification checklist only (no generic construction instructions)
  var steps = [];
  steps.push({ step: 1, title: 'STOP — obtain exact cell and BMS data before any build', detail: 'This is a preliminary estimate and verification checklist, not an approved build procedure. Obtain the exact cell datasheet/model and selected BMS datasheet. Record measured OCV and DCIR with temperature, SOC/rest conditions and test method. Do not use generic voltage ranges or assumed IR as acceptance criteria.' });
  steps.push({ step: 2, title: 'Verify uniform topology (' + S + 'S' + P + 'P)', detail: 'Confirm every series group contains exactly ' + P + ' cells from the cell assignment table. A non-uniform configuration is invalid and must not be assembled. Verify cell IDs, labels, group membership and polarity against the table.' });
  steps.push({ step: 3, title: 'Interconnect plan — qualified engineering review required', detail: 'Use the interconnect schedule and cell assignment table. The nickel layer count is preliminary screening only; a qualified engineer must validate conductor cross-section, weld/contact resistance, temperature rise, cooling, insulation and mechanical loads before fabrication.' });
  steps.push({ step: 4, title: 'Mechanical fit — verify against purchased parts and tolerances', detail: 'Pack/casing dimensions, holder and BMS compartment are simplified estimates without tolerances, collisions or tolerance stack-up validation. Verify enclosure, holder, BMS/fuse/connector footprints, clearances, venting and mounting against real parts/CAD before cutting or printing.' });
  steps.push({ step: 5, title: 'Series links and insulation — follow exact netlist and approved procedure', detail: 'Follow netlist N0..N' + S + ' and interconnect IDs; confirm polarity and plane for every link. Use qualified assembly and insulation procedures for the selected materials. Do not rely on generic voltage assumptions or unverified tool settings.' });
  steps.push({ step: 6, title: 'Electrical verification — record actual measurements', detail: 'Measure each series group/junction and record actual values at known SOC and temperature. Compare against the exact cell datasheet, BMS limits and a written acceptance plan prepared by a qualified engineer; stop if any measurement is outside plan limits.' });
  steps.push({ step: 7, title: 'BMS and balance harness — exact manufacturer wiring required', detail: 'Do NOT use a generic B0..BS plug-in order. Wire the balance/main harness exactly according to the selected BMS manufacturer wiring diagram and terminal names. Have a qualified engineer review and verify pinout/continuity before connecting anything to the BMS.' });
  steps.push({ step: 8, title: 'Final assembly, insulation and enclosure — qualified inspection', detail: 'Install the NTC and main fuse/connector per exact component datasheets and thermal/enclosure design. Inspect creepage/clearance, insulation, strain relief, fastener torque and venting; record as-built measurements, revision and unresolved deviations.' });
  steps.push({ step: 9, title: 'Validation and release gate — not construction-approved', detail: 'Perform planned electrical, thermal, insulation, BMS protection, charger and enclosure tests prepared by a qualified engineer. This estimate must not be used for construction or release until validation evidence and sign-off are complete.' });

  var plan = {
    schema: 'battery-packer-plan/2.3',
    engine_version: ENGINE_VERSION,
    plugin_version: PLUGIN_VERSION,
    design_status: 'estimate',
    design_status_label: 'PRELIMINARY ESTIMATE — NOT CONSTRUCTION-APPROVED',
    design_status_note: 'Preliminary concept/estimate only. Requires exact cell and BMS datasheets, component selection, electrical/protection/thermal validation, mechanical tolerance checks and qualified engineering review before any construction.',
    model_fidelity: {
      electrical: 'first-order ideal DC cell-side estimate with static DCIR current sharing; excludes interconnect, weld, fuse, BMS, wiring and contact resistance; no OCV/SOC dynamics',
      thermal: 'first-order lumped steady-state estimate only (assumed convection, uniform cell temperature); no cell-level gradient, no electrothermal coupling, no runaway model',
      ageing: 'not implemented',
      grouping: 'uniform SxP capacity grouping' + (irSwaps > 0 ? ' with deterministic IR-balancing swaps (' + irSwaps + ')' : ' (no IR-balancing swap improved the worst group)') + '; OCV not considered',
      mechanical: 'simplified visual estimate; no tolerance stack-up or collision validation',
      three_d: 'assembly visualisation only; not manufacturing CAD'
    },
    provenance: {
      cell_profile: cellProfileSource,
      component_library: 'none — BMS/fuse/connector/cable values are heuristic placeholders',
      input_cells: N
    },
    project: {
      name: projectName,
      revision: revision,
      revision_label: 'Rev ' + revision,
      date: dateStr,
      generated_at: nowIsoStamp(),
      revision_history: [{ revision: revision, date: dateStr, description: 'Initial design generated by Battery Pack Builder plugin v' + PLUGIN_VERSION }],
      assumptions: [
        cellProfileIsGeneric ? 'Generic 21700 profile defaults: nominal 3.6 V, full 4.2 V, cutoff 2.5 V, 8 A continuous assumption, 21.2 x 70.5 mm, pitch 22.5 mm, holder 74 mm — assumptions, not a datasheet; override via cell_profile' : 'Cell values: ' + cellProfileSource,
        'Uniform SxP topology: every series group contains exactly P cells; extra cells are unused spares',
        'Holder, casing, weight, BMS/fuse/connector and charge values are simplified estimates/placeholders; verify against exact datasheets and purchased parts',
        'Capacity matching uses conservative group capacity = cells in group x smallest cell capacity in that group; IR is recorded but not optimised',
        'No thermal/electrothermal/ageing model; no usable-energy or runtime prediction'
      ]
    },
    inputs: {
      total_cells_available: N,
      cell_model: args.cell_model || '21700',
      target_voltage_v: tv,
      requested_series: args.series_count !== undefined && args.series_count !== null ? args.series_count : null,
      max_cell_difference_mah: maxCellDiff,
      max_pack_difference_mah: maxPackDiff,
      capacity_target_mah: args.capacity_target !== undefined && args.capacity_target !== null ? args.capacity_target : null
    },
    cellSpec: spec,
    configuration: {
      series: S,
      parallel: P,
      cells_used: usedCells.length,
      cells_spare: discardedCells.length,
      nominal_v: nominalV,
      full_charge_v: fullV,
      cutoff_v: cutoffV,
      recommended_cutoff_v: recCutoffV,
      capacity_mah: packDesignCap,
      sum_capacity_mah: totalPackCap,
      capacity_ah: capacityAh,
      energy_wh: energyWh,
      pack_ir_mohm: packIr,
      max_continuous_a: round1(maxCont),
      bms_continuous_a: contA,
      cell_max_continuous_a: cellMaxCont,
      weakest_group_cells: weakestGroupCells,
      current_limit_basis: 'weakest actual group cell count x cell_profile.max_continuous_a (heuristic cell limit)',
      charge_current_a: chargeA,
      cell_capacity_range_mah: capRange,
      cell_ir_range_mohm: minIr === maxIr ? String(minIr) : (minIr + '-' + maxIr),
      charger_recommended: 'Li-ion ' + S + 'S CC/CV charger, ' + fullV + ' V max, <= ' + chargeA + ' A (approx ' + round2(capacityAh / Math.max(0.1, chargeA)) + ' h)',
      auto_selected_series: ch.auto
    },
    alternatives: alternatives,
    usedCells: usedCells,
    discardedCells: discardedCells,
    groups: groups,
    nets: nets,
    interconnects: interconnects,
    bms: bms,
    protection_coordination: {
      status: coordinationFail > 0 ? 'FAIL' : (coordinationPass > 0 ? 'PARTIAL' : 'UNVERIFIABLE'),
      summary: coordinationPass + ' pass / ' + coordinationFail + ' fail / ' + coordinationUnverified + ' unverifiable of ' + coordination.length,
      components_supplied: { bms: !!compBms, fuse: !!compFuse, wire: !!compWire, connector: !!compConn },
      note: 'Checks compare supplied datasheet values against this plan. Missing component data is reported as unverifiable, never assumed to pass.',
      checks: coordination
    },
    ir_balancing: {
      applied: irSwaps > 0,
      swaps: irSwaps,
      max_group_ir_before_mohm: round2(irBefore),
      max_group_ir_after_mohm: round2(irAfter),
      note: 'Cells are capacity-grouped first, then swapped between groups to reduce the worst group equivalent IR while keeping capacity delta and pack spread limits. DCIR is still not the primary objective and OCV is not considered.'
    },
    current_sharing: currentSharing,
    thermal_estimate: thermal,
    nickel: nickelSpec,
    charger: chargerSpec,
    mechanical: mech,
    weight_estimate: weight,
    labels: labelSheet,
    assembly_steps: steps,
    warnings: warnings,
    checks: {
      voltage_feasible: true,
      series_count: S,
      parallel_count: P,
      cells_accounted: usedCells.length + discardedCells.length === N
    }
  };
  plan.bom = computeBom(plan);
  plan.cell_connections = buildCellConnectionRows(plan);
  return plan;
}

/* Legacy-compatible pack_cells implementation returning v1.1-shaped result */
function packCellsCompat(seriesCount, capacities, maxPackDifferential, maxDifferenceBetweenPacks, capacityTarget, verbose) {
  if (!seriesCount || seriesCount <= 0) throw new Error('series_count must be positive');
  if (!capacities || !Array.isArray(capacities) || capacities.length === 0) throw new Error('capacities must be a non-empty array');
  if (!maxPackDifferential || maxPackDifferential <= 0) throw new Error('max_cell_difference_mah must be positive');
  if (!maxDifferenceBetweenPacks || maxDifferenceBetweenPacks <= 0) throw new Error('max_pack_difference_mah must be positive');
  var N = capacities.length;
  var S = Number(seriesCount);
  if (!isFinite(S) || Math.floor(S) !== S || S < 1 || S > N) throw new Error('series_count must be an integer between 1 and number of cells (' + N + ')');
  var cells = capacities.map(function (v, i) {
    var n = Number(v);
    if (!isFinite(n) || n <= 0 || Math.floor(n) !== n) throw new Error('capacities[' + i + '] must be a positive integer');
    return { id: 'C' + padNum(i + 1, 3), capacity_mah: n, internal_resistance_mohm: 12 };
  });
  var packed = packSeriesGroups(cells, S, maxPackDifferential, maxDifferenceBetweenPacks, capacityTarget);
  if (!packed) return { valid: false, message: 'No valid pack configuration found.' };
  var used = packed.used;
  var discarded = packed.discarded;
  var expectedP = Math.floor(N / S);
  var groupCaps = used.map(function (g) { return groupDesignCapacity(g); });
  var delta = Math.max.apply(null, groupCaps) - Math.min.apply(null, groupCaps);
  var percentage = Math.max.apply(null, groupCaps) > 0 ? round1((delta / Math.max.apply(null, groupCaps)) * 100) : 0;
  var minCap = Math.min.apply(null, groupCaps);
  var ampHours = round2(minCap / 1000);
  var wattHours = Math.round(3.6 * S * ampHours);
  var totalCells = used.reduce(function (s, g) { return s + g.length; }, 0);
  var packs = used.map(function (g, i) {
    var caps = g.map(function (c) { return c.capacity_mah; }).sort(function (a, b) { return a - b; });
    return { index: i, capacity: groupDesignCapacity(g), delta: caps[caps.length - 1] - caps[0], cells: caps.slice().reverse() };
  });
  var verboseText = '';
  if (verbose) {
    verboseText = packs.map(function (p, i) {
      var capsAsc = used[i].map(function (c) { return c.capacity_mah; }).sort(function (a, b) { return a - b; });
      var d = capsAsc[capsAsc.length - 1] - capsAsc[0];
      var pct = round1((d / capsAsc[capsAsc.length - 1]) * 100);
      return 'Pack ' + i + ' (Capacity: ' + p.capacity + ' mAh: Delta: ' + d + ' mAh (' + pct + '%)): ' + JSON.stringify(capsAsc);
    }).join('\n') + '\n';
  }
  var discardedCaps = discarded.map(function (c) { return c.capacity_mah; }).sort(function (a, b) { return b - a; });
  var result = {
    valid: true,
    message: 'Pack is valid. Created ' + S + 'S ' + ampHours + ' Ah (' + wattHours + ' Wh) battery pack.',
    seriesCount: S,
    ampHours: ampHours,
    wattHours: wattHours,
    maxDelta: delta,
    deltaPercentage: percentage,
    totalCells: totalCells,
    totalAvailable: N,
    discardedCount: discarded.length,
    discardedCells: discardedCaps,
    packs: packs,
    verboseText: verboseText
  };
  if (verbose) {
    result.maxDeltaText = 'Maximum capacity delta between packs is ' + delta + ' (' + percentage + '%)';
    result.totalText = 'Total Cells: ' + totalCells + ' / ' + N;
    result.discardedText = 'Discarded Cells: ' + discarded.length + ' -> ' + JSON.stringify(discardedCaps);
  }
  return result;
}

function validatePackCompat(packs, maxPackDifferential, maxDifferenceBetweenPacks, seriesCount) {
  if (!packs || !Array.isArray(packs) || packs.length < seriesCount) return { valid: false, message: 'Not enough packs: need ' + seriesCount };
  var minCap = Infinity, maxCap = 0;
  var message = '';
  var expectedP = Array.isArray(packs[0]) ? packs[0].length : 0;
  if (expectedP < 1) return { valid: false, message: 'Pack 0 is empty' };
  for (var key = 0; key < seriesCount; key++) {
    var pack = packs[key];
    if (!pack || !Array.isArray(pack) || pack.length === 0) return { valid: false, message: 'Pack ' + key + ' is empty' };
    if (pack.length !== expectedP) return { valid: false, message: 'Non-uniform topology: pack 0 has ' + expectedP + ' cells, pack ' + key + ' has ' + pack.length + '; standard SxP requires every series group to have the same parallel count' };
    var sorted = pack.map(Number).sort(function (a, b) { return a - b; });
    for (var v = 0; v < sorted.length; v++) if (!isFinite(sorted[v]) || sorted[v] <= 0) return { valid: false, message: 'Invalid capacity in pack ' + key };
    var packDelta = sorted[sorted.length - 1] - sorted[0];
    var percentage = sorted[0] > 0 ? round3((packDelta / sorted[sorted.length - 1]) * 100) : 0;
    var mAh = sorted.length * sorted[0];
    if (packDelta > maxPackDifferential) {
      return { valid: false, message: 'Pack ' + key + ' cell capacity delta ' + packDelta + ' mAh exceeds max_pack_differential ' + maxPackDifferential + ' mAh' };
    }
    message += 'Pack ' + key + ' (Capacity: ' + mAh + ' mAh: Delta: ' + packDelta + ' mAh (' + percentage + '%)): ' + JSON.stringify(sorted) + '\n';
    if (mAh < minCap) minCap = mAh;
    if (mAh > maxCap) maxCap = mAh;
  }
  var spread = maxCap - minCap;
  if (spread > maxDifferenceBetweenPacks) {
    return { valid: false, message: 'Pack capacity spread ' + spread + ' mAh exceeds max_difference_between_packs ' + maxDifferenceBetweenPacks + ' mAh' };
  }
  return { valid: true, message: message };
}

/* ---- 20-diagrams.js ---- */
/* ============================================================================
 * 20-diagrams.js — diagram shape models (renderer-agnostic)
 *   shape = { type:'rect'|'line'|'circle'|'text'|'poly', ... }
 * ========================================================================== */

/**
 * @typedef {Object} DiagramShape
 * @property {'rect'|'line'|'circle'|'text'|'poly'} type
 * @property {number} [x] @property {number} [y] @property {number} [w] @property {number} [h]
 * @property {number} [cx] @property {number} [cy] @property {number} [r]
 * @property {string} [text] @property {string} [fill] @property {string} [stroke]
 * @property {Array<Array<number>>} [points]
 */
/**
 * @typedef {Object} DiagramModel
 * @property {number} width @property {number} height @property {Array<DiagramShape>} shapes
 */
var PALETTE = {
  bg: '#0b0f19',
  panel: '#111a2c',
  panel2: '#16233a',
  border: '#26364f',
  ink: '#f3f6fb',
  muted: '#94a3b8',
  amber: '#f59e0b',
  amberHi: '#fbbf24',
  cyan: '#22d3ee',
  green: '#34d399',
  red: '#f87171',
  purple: '#a855f7',
  silver: '#cbd5e1',
  cellFill: '#0f2137',
  cellStroke: '#f59e0b'
};

function mkRect(x, y, w, h, opts) {
  var o = { type: 'rect', x: x, y: y, w: w, h: h };
  if (opts) { o.rx = opts.rx || 0; o.fill = opts.fill || 'none'; o.stroke = opts.stroke || 'none'; o.sw = opts.sw === undefined ? 1 : opts.sw; if (opts.dash) o.dash = opts.dash; if (opts.opacity !== undefined) o.opacity = opts.opacity; }
  return o;
}
function mkLine(x1, y1, x2, y2, opts) {
  var o = { type: 'line', x1: x1, y1: y1, x2: x2, y2: y2, stroke: (opts && opts.stroke) || PALETTE.amber, sw: (opts && opts.sw !== undefined) ? opts.sw : 2 };
  if (opts && opts.dash) o.dash = opts.dash;
  if (opts && opts.opacity !== undefined) o.opacity = opts.opacity;
  return o;
}
function mkCircle(cx, cy, r, opts) {
  var o = { type: 'circle', cx: cx, cy: cy, r: r, fill: (opts && opts.fill) || 'none', stroke: (opts && opts.stroke) || 'none', sw: (opts && opts.sw !== undefined) ? opts.sw : 1 };
  if (opts && opts.opacity !== undefined) o.opacity = opts.opacity;
  return o;
}
function mkText(x, y, text, opts) {
  var o = { type: 'text', x: x, y: y, text: String(text), size: (opts && opts.size) || 12, fill: (opts && opts.fill) || PALETTE.ink, anchor: (opts && opts.anchor) || 'start', weight: (opts && opts.weight) || 'normal', family: (opts && opts.family) || 'sans' };
  if (opts && opts.opacity !== undefined) o.opacity = opts.opacity;
  if (opts && opts.rotate) o.rotate = opts.rotate;
  return o;
}
function mkPoly(points, opts) {
  var o = { type: 'poly', points: points, closed: !!(opts && opts.closed), fill: (opts && opts.fill) || 'none', stroke: (opts && opts.stroke) || 'none', sw: (opts && opts.sw !== undefined) ? opts.sw : 1 };
  if (opts && opts.dash) o.dash = opts.dash;
  if (opts && opts.opacity !== undefined) o.opacity = opts.opacity;
  return o;
}

/* --------------------------------------------------------------------------
 * Wiring / electrical schematic diagram
 * ------------------------------------------------------------------------ */
// Fixed vertical sizes of a wiring page; the PDF export uses them to decide how many rows fit.
var WIRING_PAGE = { top: 176, bottom: 130, rowStride: 214 };

function buildWiringModel(plan, opts) {
  opts = opts || {};
  var S = plan.configuration.series;
  var P = plan.configuration.parallel;
  var groups = plan.groups;
  var shapes = [];

  var cellW = 46, cellH = 84, cellGap = 8;
  var padX = 80;
  var padTop = WIRING_PAGE.top; // leaves room for title, status and legend above the first group header
  var groupW = P * cellW + (P - 1) * cellGap;
  var groupGap = Math.max(54, 130 - groupW); // the group subtitle must fit even above a single cell
  var rowStride = WIRING_PAGE.rowStride;
  var mech = plan.mechanical;
  var gridCols = mech.grid_cols;
  var gridRows = mech.grid_rows;
  // Paginate tall packs instead of shrinking them: a page holds at most rowsPerPage rows.
  var rowsPerPage = opts.rowsPerPage || gridRows;
  var rowStart = opts.rowStart !== undefined ? opts.rowStart : 0;
  var rowEnd = opts.rowEnd !== undefined ? opts.rowEnd : Math.min(gridRows, rowStart + rowsPerPage);
  var visRows = Math.max(1, rowEnd - rowStart);
  var pageIndex = Math.floor(rowStart / rowsPerPage) + 1;
  var pageCount = Math.ceil(gridRows / rowsPerPage);
  var leftWraps = gridRows > 2; // every second wrap runs on the left edge, next to the PACK- lead
  var gridX = padX + (leftWraps ? 40 : 0);
  var diagW = Math.max(660, gridX + padX + gridCols * groupW + (gridCols - 1) * groupGap + 70);
  var bottomBlockTop = padTop + visRows * rowStride;
  var diagH = bottomBlockTop + WIRING_PAGE.bottom;

  shapes.push(mkRect(0, 0, diagW, diagH, { fill: PALETTE.bg }));
  shapes.push(mkText(36, 38, plan.project.name + ' — ' + S + 'S' + P + 'P Wiring Diagram', { size: 24, weight: 'bold' }));
  shapes.push(mkText(36, 58, plan.configuration.nominal_v + ' V nominal / ' + plan.configuration.full_charge_v + ' V full / ' + plan.configuration.capacity_ah + ' Ah / ' + plan.configuration.energy_wh + ' Wh  •  uniform ' + S + 'S' + P + 'P  •  Rev ' + plan.project.revision + '  •  ' + plan.project.date, { size: 12, fill: PALETTE.muted }));
  shapes.push(mkText(36, 75, 'PRELIMINARY ESTIMATE — NOT CONSTRUCTION-APPROVED (see warnings)', { size: 11, fill: PALETTE.amber, weight: 'bold' }));
  shapes.push(mkText(36, 90, 'Amber = nickel busbars and series links  •  purple tags = BMS balance pins B0..B' + S, { size: 10, fill: PALETTE.muted }));
  shapes.push(mkText(36, 103, 'Odd groups +UP, even groups +DOWN  •  series links alternate top/bottom planes', { size: 10, fill: PALETTE.muted }));
  if (pageCount > 1) {
    shapes.push(mkText(36, 118, 'Page ' + pageIndex + ' / ' + pageCount + '  (rows ' + (rowStart + 1) + '-' + rowEnd + ' of ' + gridRows + ')', { size: 11, weight: 'bold', fill: PALETTE.cyan }));
  }

  // Layout comes from the mechanical grid (same serpentine positions as the top view),
  // so the schematic matches the physical placement instead of an independent order.
  var layout = [];
  for (var gi = 0; gi < S; gi++) {
    var pos = mech.group_positions[gi];
    var row = pos.layout_row - 1;
    var col = pos.layout_col - 1;
    var gx = gridX + col * (groupW + groupGap);
    var y0 = padTop + (row - rowStart) * rowStride;
    layout.push({
      index: gi + 1,
      row: row,
      col: col,
      visible: row >= rowStart && row < rowEnd,
      x: gx,
      y0: y0,
      cx: gx + groupW / 2,
      groupW: groupW,
      posPlane: groups[gi].positive_plane,
      negPlane: groups[gi].negative_plane
    });
  }
  function pageOfRow(row) { return Math.floor(row / rowsPerPage) + 1; }

  function busY(lay, plane) {
    return plane === 'top' ? lay.y0 - 7 : lay.y0 + cellH + 7;
  }

  // ---- series links (draw before groups so they tuck behind busbars) ----
  var links = [];
  for (var k = 1; k < S; k++) {
    var A = layout[k - 1], B = layout[k];
    var plane = (k % 2 === 1) ? 'top' : 'bottom';
    var yA = busY(A, plane), yB = busY(B, plane);
    var link = { netIndex: k, plane: plane, tapX: 0, tapY: 0, tapPlacement: 'above' };
    if (!A.visible && !B.visible) continue;
    if (A.row === B.row) {
      // horizontal neighbours
      var left = A.col < B.col ? A : B;
      var right = A.col < B.col ? B : A;
      var x1 = left.x + groupW + 4;
      var x2 = right.x - 4;
      shapes.push(mkRect(x1, yA - 4, x2 - x1, 8, { fill: PALETTE.amberHi, stroke: '#7c4a03', sw: 1 }));
      link.tapX = (x1 + x2) / 2;
      link.tapY = plane === 'top' ? yA - 36 : yA + 36;
      link.labelX = link.tapX + 4;
      link.labelY = plane === 'top' ? yA - 9 : yA + 17;
      link.tapPlacement = plane === 'top' ? 'above' : 'below';
      shapes.push(mkLine(link.tapX, link.tapY + (plane === 'top' ? 14 : -14), link.tapX, yA + (plane === 'top' ? -4 : 4), { stroke: PALETTE.purple, sw: 1.5, dash: '3,3' }));
      links.push(link);
      continue;
    }
    // Serpentine wrap: run it on the outer edge of the grid, where no other net passes.
    // Consecutive wraps alternate sides, so in a single column they never overlap either.
    var onLeft = A.row % 2 === 1;
    var edge = function (lay) { return onLeft ? lay.x - 5 : lay.x + groupW + 5; };
    var routeX = onLeft ? A.x - 34 : A.x + groupW + 27;
    link.tapPlacement = onLeft ? 'left' : 'right';
    link.tapX = routeX;
    link.labelX = routeX + (onLeft ? -18 : 18);
    if (A.visible && B.visible) {
      shapes.push(mkPoly([[edge(A), yA], [routeX, yA], [routeX, yB], [edge(B), yB]], { stroke: PALETTE.amberHi, sw: 6 }));
      link.tapY = (yA + yB) / 2;
    } else {
      // Page break: draw the half leaving (A) or entering (B) this page. The balance tag stays
      // with A, so every pin is tagged once across all pages.
      var vis = A.visible ? A : B;
      var stubFrom = busY(vis, plane);
      var stubTo = A.visible ? vis.y0 + cellH + 62 : vis.y0 - 40;
      shapes.push(mkPoly([[edge(vis), stubFrom], [routeX, stubFrom], [routeX, stubTo]], { stroke: PALETTE.amberHi, sw: 6 }));
      shapes.push(mkText(routeX, A.visible ? stubTo + 14 : stubTo - 6, 'N' + k + ' → page ' + pageOfRow(A.visible ? B.row : A.row), { size: 10, weight: 'bold', fill: PALETTE.cyan, anchor: 'middle' }));
      if (!A.visible) continue;
      link.tapY = vis.y0 + cellH + 36;
    }
    link.labelY = link.tapY + 4;
    links.push(link);
  }

  // ---- groups & cells ----
  for (gi = 0; gi < S; gi++) {
    var lay = layout[gi];
    if (!lay.visible) continue;
    var g = groups[gi];
    var x0 = lay.x, y0 = lay.y0;
    // header
    shapes.push(mkText(x0 + groupW / 2, y0 - 40, 'S' + (gi + 1), { size: 20, weight: 'bold', fill: PALETTE.amber, anchor: 'middle' }));
    shapes.push(mkText(x0 + groupW / 2, y0 - 26, g.cells.length + 'P / ' + g.capacity_mah + ' mAh' + (P > 1 ? ' / +' + (lay.posPlane === 'top' ? 'UP' : 'DOWN') : ''), { size: 10, fill: PALETTE.muted, anchor: 'middle' }));
    // cells
    for (var pi = 0; pi < g.cells.length; pi++) {
      var cell = g.cells[pi];
      var cx = x0 + pi * (cellW + cellGap);
      shapes.push(mkRect(cx, y0, cellW, cellH, { rx: 9, fill: PALETTE.cellFill, stroke: PALETTE.cellStroke, sw: 2 }));
      // positive terminal nub on the correct end
      var plusUp = lay.posPlane === 'top';
      if (plusUp) {
        shapes.push(mkRect(cx + cellW / 2 - 8, y0 - 4, 16, 5, { rx: 2, fill: PALETTE.green }));
        shapes.push(mkRect(cx + cellW / 2 - 10, y0 + cellH - 2, 20, 4, { rx: 1, fill: PALETTE.red }));
      } else {
        shapes.push(mkRect(cx + cellW / 2 - 8, y0 + cellH - 1, 16, 5, { rx: 2, fill: PALETTE.green }));
        shapes.push(mkRect(cx + cellW / 2 - 10, y0 - 2, 20, 4, { rx: 1, fill: PALETTE.red }));
      }
      shapes.push(mkText(cx + cellW / 2, y0 + 34, 'P' + (pi + 1), { size: 18, weight: 'bold', anchor: 'middle' }));
      shapes.push(mkText(cx + cellW / 2, y0 + 58, cell.id, { size: 12, fill: PALETTE.cyan, anchor: 'middle' }));
    }
    // busbars (drawn on top of cell edges)
    shapes.push(mkRect(x0 - 5, y0 - 8, groupW + 10, 8, { rx: 2, fill: PALETTE.amberHi, stroke: '#7c4a03', sw: 1 }));
    shapes.push(mkRect(x0 - 5, y0 + cellH, groupW + 10, 8, { rx: 2, fill: PALETTE.amberHi, stroke: '#7c4a03', sw: 1 }));
    // polarity and net of each busbar, clear of the links that leave its ends
    var topSign = lay.posPlane === 'top' ? '+' : '−';
    var botSign = lay.posPlane === 'top' ? '−' : '+';
    var signColor = function (sign) { return sign === '+' ? PALETTE.green : PALETTE.red; };
    var topNet = lay.posPlane === 'top' ? 'N' + (gi + 1) : 'N' + gi;
    var botNet = lay.posPlane === 'top' ? 'N' + gi : 'N' + (gi + 1);
    shapes.push(mkText(x0 - 2, y0 - 11, topSign + ' ' + topNet, { size: 11, weight: 'bold', fill: signColor(topSign), anchor: 'start' }));
    shapes.push(mkText(x0 - 2, y0 + cellH + 21, botSign + ' ' + botNet, { size: 11, weight: 'bold', fill: signColor(botSign), anchor: 'start' }));
  }

  // series link net labels
  for (var li = 0; li < links.length; li++) {
    var lk = links[li];
    shapes.push(mkText(lk.labelX, lk.labelY, 'N' + lk.netIndex, { size: 11, weight: 'bold', fill: PALETTE.cyan, anchor: lk.tapPlacement === 'left' ? 'end' : 'start' }));
  }

  // ---- BMS balance tags B0..BS ----
  function drawTag(x, y, label) {
    shapes.push(mkCircle(x, y, 14, { fill: '#3b0764', stroke: PALETTE.purple, sw: 2 }));
    shapes.push(mkText(x, y + 4, label, { size: 11, weight: 'bold', fill: '#e9d5ff', anchor: 'middle' }));
  }
  var lay0 = layout[0];
  var negPlane0 = lay0.negPlane;
  // PACK+ lead: leaves the last group on its free side, then drops below the grid
  var layL = layout[S - 1];
  var posPlaneL = layL.posPlane;
  var exitLeft = layL.row % 2 === 1;
  var plusX = exitLeft ? layL.x - 26 : layL.x + groupW + 26;
  // middle taps
  for (li = 0; li < links.length; li++) {
    lk = links[li];
    var lx = lk.tapX, ly = lk.tapY;
    drawTag(lx, ly, 'B' + lk.netIndex);
  }

  // ---- main output leads ----
  var leftX = 30;
  var rightX = diagW - 30;
  var termY = bottomBlockTop + 42;

  if (lay0.visible) {
    // PACK- : route from S1 NEG busbar left edge to left margin then down
    var yNegA = busY(lay0, negPlane0);
    var ptsNeg = [[lay0.x - 5, yNegA], [leftX, yNegA], [leftX, termY]];
    shapes.push(mkPoly(ptsNeg, { stroke: PALETTE.red, sw: 5 }));
    drawTag(leftX, lay0.y0 + cellH + 44, 'B0');
    shapes.push(mkText(leftX + 20, lay0.y0 + cellH + 48, 'N0 PACK-', { size: 11, weight: 'bold', fill: PALETTE.red, anchor: 'start' }));
    shapes.push(mkCircle(leftX, termY, 16, { fill: '#450a0a', stroke: PALETTE.red, sw: 3 }));
    shapes.push(mkText(leftX, termY + 5, '−', { size: 22, weight: 'bold', fill: '#fecaca', anchor: 'middle' }));
    shapes.push(mkText(leftX + 24, termY - 4, 'PACK- (N0)', { size: 12, weight: 'bold', fill: PALETTE.red }));
    shapes.push(mkText(leftX + 24, termY + 12, 'S1 negative busbar → BMS B-', { size: 10, fill: PALETTE.muted }));
  }

  if (layL.visible) {
    var yPosL = busY(layL, posPlaneL);
    var laneY = layL.y0 + cellH + 84;
    shapes.push(mkPoly([[exitLeft ? layL.x - 5 : layL.x + groupW + 5, yPosL], [plusX, yPosL], [plusX, laneY], [rightX, laneY], [rightX, termY - 42]], { stroke: PALETTE.green, sw: 5 }));
    drawTag(plusX, layL.y0 + cellH + 44, 'B' + S);
    shapes.push(mkText(plusX + 20, layL.y0 + cellH + 48, 'N' + S + ' PACK+', { size: 11, weight: 'bold', fill: PALETTE.green, anchor: 'start' }));
    // fuse symbol on PACK+ lead before terminal
    shapes.push(mkCircle(rightX, termY - 28, 14, { fill: '#1f2937', stroke: PALETTE.amber, sw: 2.5 }));
    shapes.push(mkText(rightX, termY - 24, 'F1', { size: 11, weight: 'bold', fill: PALETTE.amber, anchor: 'middle' }));
    shapes.push(mkLine(rightX, termY - 14, rightX, termY - 16, { stroke: PALETTE.green, sw: 5 }));
    shapes.push(mkLine(rightX, termY - 14, rightX, termY + 0, { stroke: PALETTE.green, sw: 5 }));
    shapes.push(mkCircle(rightX, termY + 14, 16, { fill: '#052e1b', stroke: PALETTE.green, sw: 3 }));
    shapes.push(mkText(rightX, termY + 20, '+', { size: 22, weight: 'bold', fill: '#bbf7d0', anchor: 'middle' }));
    shapes.push(mkText(rightX - 24, termY - 12, 'PACK+ (N' + S + ') → LOAD+ (XT60 Red)', { size: 12, weight: 'bold', fill: PALETTE.green, anchor: 'end' }));
    shapes.push(mkText(rightX - 24, termY + 4, 'S' + S + ' positive busbar → F1 ' + plan.bms.fuse_rating_a + ' A', { size: 10, fill: PALETTE.muted, anchor: 'end' }));
  }

  // BMS summary below the terminals
  var bx = diagW / 2;
  shapes.push(mkText(bx, termY + 46, 'BMS: ' + plan.bms.type + ' — balance harness ' + plan.bms.connector, { size: 12, weight: 'bold', fill: PALETTE.purple, anchor: 'middle' }));
  shapes.push(mkText(bx, termY + 61, 'Balance pins B0..B' + S + ' → nets N0..N' + S + ' as tagged. MAIN: B- = PACK-, P- = LOAD-, PACK+ → F1 → LOAD+', { size: 10, fill: PALETTE.muted, anchor: 'middle' }));
  shapes.push(mkText(bx, termY + 76, 'Pack IR (cell-side): ' + plan.configuration.pack_ir_mohm + ' mΩ  •  Max continuous ' + plan.configuration.max_continuous_a + ' A  •  Charge ' + plan.configuration.charge_current_a + ' A', { size: 10, fill: PALETTE.muted, anchor: 'middle' }));

  return { width: diagW, height: diagH, shapes: shapes, rowStart: rowStart, rowEnd: rowEnd, pageIndex: pageIndex, pageCount: pageCount, layout: layout.map(function (l) { return { group: l.index, row: l.row, col: l.col, visible: l.visible }; }) };
}

/* --------------------------------------------------------------------------
 * Mechanical drawing (top view + side section + dimensions)
 * ------------------------------------------------------------------------ */
function buildMechanicalModel(plan) {
  var mech = plan.mechanical;
  var S = plan.configuration.series;
  var P = plan.configuration.parallel;
  var outer = mech.casing.outer_mm;
  var inner = mech.casing.inner_mm;
  var packDims = mech.pack_dimensions_mm;
  var groups = plan.groups;
  var shapes = [];

  var scale = Math.min(2.2, 430 / (outer.width + 30));
  var marginL = 70, marginR = 90, topPad = 96;
  var topW = outer.width * scale;
  var topH = outer.depth * scale;
  var sideH = outer.height * scale;
  var gapBetweenViews = 86;
  var width = marginL + topW + marginR + 40;
  var height = topPad + topH + gapBetweenViews + sideH + 130;

  shapes.push(mkRect(0, 0, width, height, { fill: PALETTE.bg }));
  shapes.push(mkText(32, 42, plan.project.name + ' — Mechanical Layout & Casing', { size: 24, weight: 'bold' }));
  shapes.push(mkText(32, 64, 'Top view + side cross-section • dimensions in mm • scale 1:' + (1 / scale).toFixed(2) + ' (drawing units) • Rev ' + plan.project.revision, { size: 12, fill: PALETTE.muted }));

  var ox = marginL;
  var oy = topPad;

  function mmToSvgX(xmm, zmm) {
    return ox + (xmm + outer.width / 2) * scale;
  }
  function mmToSvgY(zmm) {
    return oy + (zmm + outer.depth / 2) * scale;
  }

  // casing outer & inner
  shapes.push(mkRect(ox, oy, topW, topH, { rx: 6, fill: '#0e1726', stroke: PALETTE.slate || '#64748b', sw: 2.5 }));
  shapes.push(mkRect(mmToSvgX(-inner.width / 2), mmToSvgY(-inner.depth / 2), inner.width * scale, inner.depth * scale, { rx: 4, fill: 'none', stroke: '#475569', sw: 1, dash: '5,4' }));

  // group blocks and cells
  var blockW = mech.block_width_mm, blockL = mech.block_length_mm;
  var spec = plan.cellSpec;
  for (var gi = 0; gi < groups.length; gi++) {
    var g = groups[gi];
    var pos = mech.group_positions[gi];
    var bcx = pos.block_center_x_mm, bcz = pos.block_center_z_mm;
    var bx = mmToSvgX(bcx - blockW / 2, 0);
    var by = mmToSvgY(bcz - blockL / 2);
    var bw = blockW * scale, bh = blockL * scale;
    shapes.push(mkRect(bx, by, bw, bh, { rx: 3, fill: '#13233b', stroke: PALETTE.amber, sw: 1.5 }));
    var up = (gi + 1) % 2 === 1;
    shapes.push(mkText(bx + 6, by + bh + 12 > by + bh ? by + 12 : by + 12, 'S' + (gi + 1) + (up ? ' +UP' : ' +DOWN'), { size: 10, weight: 'bold', fill: PALETTE.amber }));
    // cells as circles (real diameter, scaled)
    var rPx = (spec.diameter_mm / 2) * scale;
    for (var pi = 0; pi < g.cells.length; pi++) {
      var cell = g.cells[pi];
      var ccx = mmToSvgX(cell.cell_x_mm, 0);
      var ccz = mmToSvgY(cell.cell_z_mm);
      shapes.push(mkCircle(ccx, ccz, rPx, { fill: '#0f2137', stroke: PALETTE.cyan, sw: 1.3 }));
      // polarity dot
      var dotY = ccz + (up ? -rPx * 0.45 : rPx * 0.45);
      shapes.push(mkCircle(ccx, dotY, 2.2, { fill: up ? PALETTE.red : PALETTE.muted }));
      if (rPx > 14) {
        shapes.push(mkText(ccx, ccz + 3, cell.id.replace(/^C0*/, 'C'), { size: Math.min(9, rPx * 0.62), fill: PALETTE.ink, anchor: 'middle' }));
      }
    }
  }

  // BMS compartment outline (top, near back edge inside casing)
  var bmsW = mech.casing.bms_compartment.width_mm;
  var bmsD = mech.casing.bms_compartment.depth_mm;
  var bmsZ = -inner.depth / 2 + 10 + bmsD / 2;
  shapes.push(mkRect(mmToSvgX(-bmsW / 2, 0), mmToSvgY(bmsZ - bmsD / 2), bmsW * scale, bmsD * scale, { rx: 3, fill: 'none', stroke: PALETTE.green, sw: 1.4, dash: '6,4' }));
  shapes.push(mkText(mmToSvgX(0, 0), mmToSvgY(bmsZ) + 4, 'BMS compartment (top)', { size: 10, fill: PALETTE.green, anchor: 'middle' }));
  // group order marker
  shapes.push(mkText(ox, oy - 12, 'TOP VIEW — serpentine group order', { size: 14, weight: 'bold', fill: PALETTE.ink }));
  // dimensions (top view)
  var dimY = oy + topH + 34;
  shapes.push(mkLine(ox, dimY, ox + topW, dimY, { stroke: PALETTE.cyan, sw: 1.3 }));
  shapes.push(mkLine(ox, dimY - 7, ox, dimY + 7, { stroke: PALETTE.cyan, sw: 1.3 }));
  shapes.push(mkLine(ox + topW, dimY - 7, ox + topW, dimY + 7, { stroke: PALETTE.cyan, sw: 1.3 }));
  shapes.push(mkText(ox + topW / 2, dimY + 18, 'outer width ' + outer.width + ' mm (inner ' + inner.width + ' / pack ' + packDims.width + ')', { size: 11, fill: PALETTE.cyan, anchor: 'middle' }));
  var dimX = ox + topW + 34;
  shapes.push(mkLine(dimX, oy, dimX, oy + topH, { stroke: PALETTE.cyan, sw: 1.3 }));
  shapes.push(mkLine(dimX - 7, oy, dimX + 7, oy, { stroke: PALETTE.cyan, sw: 1.3 }));
  shapes.push(mkLine(dimX - 7, oy + topH, dimX + 7, oy + topH, { stroke: PALETTE.cyan, sw: 1.3 }));
  shapes.push(mkText(dimX + 10, oy + topH / 2, 'depth ' + outer.depth + ' mm (pack ' + packDims.depth + ')', { size: 11, fill: PALETTE.cyan, anchor: 'middle', rotate: 90 }));

  // ---- side section ----
  var sy = oy + topH + gapBetweenViews;
  var sx = ox;
  shapes.push(mkText(sx, sy - 16, 'SIDE CROSS-SECTION — vertical stack (height ' + outer.height + ' mm)', { size: 14, weight: 'bold', fill: PALETTE.ink }));
  var wall = mech.casing.wall_mm;
  // outer casing section
  shapes.push(mkRect(sx, sy, topW, sideH, { rx: 4, fill: '#0e1726', stroke: '#64748b', sw: 2 }));
  // inner cavity
  var ix = sx + wall * scale, iy = sy + wall * scale, iw = inner.width * scale, ih = inner.height * scale;
  shapes.push(mkRect(ix, iy, iw, ih, { rx: 2, fill: 'none', stroke: '#475569', sw: 1, dash: '4,4' }));
  // floor
  shapes.push(mkRect(sx, sy + sideH - wall * scale, topW, wall * scale, { fill: '#334155' }));
  // pack block cross section: cells vertical
  var cellBaseY = iy + ih - 3 * scale - (packDims.height - 3) * scale; // approx
  var cellHpx = spec.length_mm * scale;
  var holderHpx = spec.holder_height_mm * scale;
  var packBottomY = iy + ih - 3 * scale;
  var packTopY = packBottomY - holderHpx;
  // side section cuts across P parallel cells in one series group: show P cells (not S)
  var cellR = (spec.diameter_mm / 2) * scale;
  var cellHalf = Math.min(cellR, iw / P / 2 - 1);
  for (var ci = 0; ci < P; ci++) {
    var cxx = sx + (wall + 2.5 + (ci + 0.5) * (outer.width - 2 * wall - 5) / P) * scale;
    // vertical cylindrical cells appear as rectangles in a side section (diameter x length)
    shapes.push(mkRect(cxx - cellHalf, packBottomY - cellHpx, cellHalf * 2, cellHpx, { rx: 2, fill: '#1e293b', stroke: PALETTE.amber, sw: 1 }));
  }
  shapes.push(mkText(ix + 6, iy + 46, 'schematic section: P = ' + P + ' parallel cells shown across one series group (uniform ' + S + 'S' + P + 'P)', { size: 10, fill: PALETTE.muted }));
  shapes.push(mkText(ix + 6, iy + 14, 'cell height ' + spec.length_mm + ' mm • holder ' + spec.holder_height_mm + ' mm • busbar clearance', { size: 10, fill: PALETTE.muted }));
  shapes.push(mkText(ix + 6, iy + 30, 'BMS compartment top clearance ' + mech.casing.bms_clearance_top_mm + ' mm • lid ' + mech.casing.lid_thickness_mm + ' mm', { size: 10, fill: PALETTE.muted }));
  // dimension height right side
  var dhx = sx + topW + 34;
  shapes.push(mkLine(dhx, sy, dhx, sy + sideH, { stroke: PALETTE.cyan, sw: 1.3 }));
  shapes.push(mkLine(dhx - 7, sy, dhx + 7, sy, { stroke: PALETTE.cyan, sw: 1.3 }));
  shapes.push(mkLine(dhx - 7, sy + sideH, dhx + 7, sy + sideH, { stroke: PALETTE.cyan, sw: 1.3 }));
  shapes.push(mkText(dhx + 10, sy + sideH / 2, 'total height ' + outer.height + ' mm (inner ' + inner.height + ' / pack ' + packDims.height + ')', { size: 11, fill: PALETTE.cyan, anchor: 'middle', rotate: 90 }));

  // ---- notes panel ----
  var ny = sy + sideH + 36;
  var notes = [
    'Grid: ' + mech.grid_cols + ' columns x ' + mech.grid_rows + ' rows, serpentine series order, block size ' + mech.block_width_mm + ' x ' + mech.block_length_mm + ' mm, gap ' + mech.block_gap_mm + ' mm',
    'Group placement: ' + mech.group_positions.map(function (p) { return 'S' + p.group_index + '=r' + p.layout_row + 'c' + p.layout_col; }).join(', '),
    'Polarity rule: odd groups +UP, even groups +DOWN — series links alternate top/bottom planes (see wiring diagram)',
    'Casing: outer ' + outer.width + ' x ' + outer.depth + ' x ' + outer.height + ' mm, wall ' + wall + ' mm, inner ' + inner.width + ' x ' + inner.depth + ' x ' + inner.height + ' mm, ~' + mech.casing.estimated_mass_g + ' g',
    'Recommended material: ' + mech.casing.material_recommended
  ];
  for (var ni = 0; ni < notes.length; ni++) {
    shapes.push(mkText(32, ny + ni * 18, notes[ni], { size: 11, fill: ni === 0 ? PALETTE.ink : PALETTE.muted }));
  }

  return { width: width, height: height, shapes: shapes };
}

/* ---- 30-svg.js ---- */
/* ============================================================================
 * 30-svg.js — SVG renderer for shape models + HTML outputs
 * ========================================================================== */

function renderShapeSvg(shape, key) {
  var s = '';
  var f = shape.fill || 'none';
  var st = shape.stroke || 'none';
  var sw = shape.sw === undefined ? 1 : shape.sw;
  var op = shape.opacity !== undefined ? ' opacity="' + shape.opacity + '"' : '';
  var dash = shape.dash ? ' stroke-dasharray="' + shape.dash + '"' : '';
  if (shape.type === 'rect') {
    s += '<rect x="' + round2(shape.x) + '" y="' + round2(shape.y) + '" width="' + round2(shape.w) + '" height="' + round2(shape.h) + '" rx="' + round2(shape.rx || 0) + '" fill="' + f + '" stroke="' + st + '" stroke-width="' + sw + '"' + dash + op + '/>';
  } else if (shape.type === 'circle') {
    s += '<circle cx="' + round2(shape.cx) + '" cy="' + round2(shape.cy) + '" r="' + round2(shape.r) + '" fill="' + f + '" stroke="' + st + '" stroke-width="' + sw + '"' + dash + op + '/>';
  } else if (shape.type === 'line') {
    s += '<line x1="' + round2(shape.x1) + '" y1="' + round2(shape.y1) + '" x2="' + round2(shape.x2) + '" y2="' + round2(shape.y2) + '" stroke="' + st + '" stroke-width="' + sw + '" stroke-linecap="round"' + dash + op + '/>';
  } else if (shape.type === 'poly') {
    var pts = shape.points.map(function (p) { return round2(p[0]) + ',' + round2(p[1]); }).join(' ');
    var tag = shape.closed ? 'polygon' : 'polyline';
    s += '<' + tag + ' points="' + pts + '" fill="' + f + '" stroke="' + st + '" stroke-width="' + sw + '" stroke-linecap="round" stroke-linejoin="round"' + dash + op + '/>';
  } else if (shape.type === 'text') {
    var ff = shape.family === 'mono' ? "'JetBrains Mono','Courier New',monospace" : "Arial,Helvetica,sans-serif";
    var tr = shape.rotate ? ' transform="rotate(' + shape.rotate + ' ' + round2(shape.x) + ' ' + round2(shape.y) + ')"' : '';
    s += '<text x="' + round2(shape.x) + '" y="' + round2(shape.y) + '" font-family="' + ff + '" font-size="' + shape.size + '" font-weight="' + (shape.weight === 'bold' ? '700' : '400') + '" fill="' + shape.fill + '" text-anchor="' + shape.anchor + '"' + tr + op + '>' + svgEsc(shape.text) + '</text>';
  }
  return s;
}

function renderSvg(model) {
  var out = '<?xml version="1.0" encoding="UTF-8"?>\n';
  out += '<svg xmlns="http://www.w3.org/2000/svg" width="' + Math.ceil(model.width) + '" height="' + Math.ceil(model.height) + '" viewBox="0 0 ' + Math.ceil(model.width) + ' ' + Math.ceil(model.height) + '">\n';
  out += '<title>Battery Pack Builder diagram</title>\n';
  for (var i = 0; i < model.shapes.length; i++) out += renderShapeSvg(model.shapes[i]) + '\n';
  out += '</svg>\n';
  return out;
}

/* ---- 35-html.js ---- */
/* ============================================================================
 * 35-html.js — HTML overview & print-ready label sheet (uses SVG renderer)
 * ========================================================================== */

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

/* ---- 40-pdf.js ---- */
/* ============================================================================
 * 40-pdf.js — minimal PDF 1.4 writer + engineering report generator
 *   Pure JS, no dependencies, ASCII output (base-14 fonts)
 * ========================================================================== */

var PDF_HELV_W = (function () {
  // Helvetica AFM widths for ASCII 32..126 (per 1000 units)
  var w = [];
  var defs = {
    32: 278, 33: 278, 34: 355, 35: 556, 36: 556, 37: 889, 38: 667, 39: 191, 40: 333, 41: 333,
    42: 389, 43: 584, 44: 278, 45: 333, 46: 278, 47: 278, 48: 556, 49: 556, 50: 556, 51: 556,
    52: 556, 53: 556, 54: 556, 55: 556, 56: 556, 57: 556, 58: 278, 59: 278, 60: 584, 61: 584,
    62: 584, 63: 556, 64: 1015, 65: 667, 66: 667, 67: 722, 68: 722, 69: 667, 70: 611, 71: 778,
    72: 722, 73: 278, 74: 500, 75: 667, 76: 556, 77: 833, 78: 722, 79: 778, 80: 667, 81: 778,
    82: 722, 83: 667, 84: 611, 85: 722, 86: 667, 87: 944, 88: 667, 89: 667, 90: 611, 91: 278,
    92: 278, 93: 278, 94: 469, 95: 556, 96: 333, 97: 556, 98: 556, 99: 500, 100: 556, 101: 556,
    102: 278, 103: 556, 104: 556, 105: 222, 106: 222, 107: 500, 108: 222, 109: 833, 110: 556,
    111: 556, 112: 556, 113: 556, 114: 333, 115: 500, 116: 278, 117: 556, 118: 500, 119: 722,
    120: 500, 121: 500, 122: 500, 123: 334, 124: 260, 125: 334, 126: 584
  };
  for (var i = 0; i < 128; i++) w[i] = defs[i] !== undefined ? defs[i] : 556;
  return w;
})();

function pdfTextWidth(str, font, size) {
  var s = toPdfAscii(str);
  var total = 0;
  if (font === 'F3' || font === 'F4') {
    total = s.length * 600;
  } else {
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      total += c < 128 ? PDF_HELV_W[c] : 556;
    }
    if (font === 'F2') total *= 1.04;
  }
  return (total / 1000) * size;
}

function PdfDoc() { this.pages = []; }
PdfDoc.prototype.addPage = function (size) {
  var w = size === 'landscape' ? 841.89 : 595.28;
  var h = size === 'landscape' ? 595.28 : 841.89;
  var p = { w: w, h: h, size: size || 'portrait', ops: [] };
  this.pages.push(p);
  return p;
};
function pdfEsc(s) {
  return toPdfAscii(s).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}
function pdfFillStr(hex) {
  var c = hexToRgb01(hex);
  return c[0].toFixed(3) + ' ' + c[1].toFixed(3) + ' ' + c[2].toFixed(3);
}
PdfDoc.prototype.rect = function (p, x, y, w, h, opts) {
  opts = opts || {};
  var op = '';
  if (opts.fill && opts.fill !== 'none') op += pdfFillStr(opts.fill) + ' rg\n';
  if (opts.stroke && opts.stroke !== 'none') op += pdfFillStr(opts.stroke) + ' RG\n' + (opts.lw || 1) + ' w\n';
  if (opts.dash) op += '[' + opts.dash + '] 0 d\n';
  op += x.toFixed(2) + ' ' + (p.h - y - h).toFixed(2) + ' ' + w.toFixed(2) + ' ' + h.toFixed(2) + ' re\n';
  if (opts.fill && opts.fill !== 'none') op += 'f\n';
  if (opts.stroke && opts.stroke !== 'none') op += 'S\n';
  if (opts.dash) op += '[] 0 d\n';
  p.ops.push(op);
};
PdfDoc.prototype.line = function (p, x1, y1, x2, y2, opts) {
  opts = opts || {};
  var op = pdfFillStr(opts.stroke || '#000000') + ' RG\n' + (opts.lw || 1) + ' w\n';
  if (opts.dash) op += '[' + opts.dash + '] 0 d\n';
  op += '1 J\n' + x1.toFixed(2) + ' ' + (p.h - y1).toFixed(2) + ' m ' + x2.toFixed(2) + ' ' + (p.h - y2).toFixed(2) + ' l S\n';
  if (opts.dash) op += '[] 0 d\n';
  p.ops.push(op);
};
PdfDoc.prototype.circle = function (p, cx, cy, r, opts) {
  opts = opts || {};
  var k = 0.5522847498 * r;
  var X = cx, Y = p.h - cy;
  var op = '';
  if (opts.fill && opts.fill !== 'none') op += pdfFillStr(opts.fill) + ' rg\n';
  if (opts.stroke && opts.stroke !== 'none') op += pdfFillStr(opts.stroke) + ' RG\n' + (opts.lw || 1) + ' w\n';
  op += (X + r).toFixed(2) + ' ' + Y.toFixed(2) + ' m\n';
  op += (X + r).toFixed(2) + ' ' + (Y + k).toFixed(2) + ' ' + (X + k).toFixed(2) + ' ' + (Y + r).toFixed(2) + ' ' + X.toFixed(2) + ' ' + (Y + r).toFixed(2) + ' c\n';
  op += (X - k).toFixed(2) + ' ' + (Y + r).toFixed(2) + ' ' + (X - r).toFixed(2) + ' ' + (Y + k).toFixed(2) + ' ' + (X - r).toFixed(2) + ' ' + Y.toFixed(2) + ' c\n';
  op += (X - r).toFixed(2) + ' ' + (Y - k).toFixed(2) + ' ' + (X - k).toFixed(2) + ' ' + (Y - r).toFixed(2) + ' ' + X.toFixed(2) + ' ' + (Y - r).toFixed(2) + ' c\n';
  op += (X + k).toFixed(2) + ' ' + (Y - r).toFixed(2) + ' ' + (X + r).toFixed(2) + ' ' + (Y - k).toFixed(2) + ' ' + (X + r).toFixed(2) + ' ' + Y.toFixed(2) + ' c\n';
  if (opts.fill && opts.fill !== 'none') op += 'f\n';
  if (opts.stroke && opts.stroke !== 'none') op += 'S\n';
  p.ops.push(op);
};
PdfDoc.prototype.poly = function (p, pts, opts) {
  opts = opts || {};
  if (!pts || pts.length === 0) return;
  var op = '';
  if (opts.fill && opts.fill !== 'none') op += pdfFillStr(opts.fill) + ' rg\n';
  if (opts.stroke && opts.stroke !== 'none') op += pdfFillStr(opts.stroke) + ' RG\n' + (opts.lw || 1) + ' w\n1 J 1 j\n';
  if (opts.dash) op += '[' + opts.dash + '] 0 d\n';
  op += pts[0][0].toFixed(2) + ' ' + (p.h - pts[0][1]).toFixed(2) + ' m\n';
  for (var i = 1; i < pts.length; i++) op += pts[i][0].toFixed(2) + ' ' + (p.h - pts[i][1]).toFixed(2) + ' l\n';
  if (opts.closed) op += 'h\n';
  if (opts.fill && opts.fill !== 'none') op += 'f\n';
  if (opts.stroke && opts.stroke !== 'none') op += 'S\n';
  if (opts.dash) op += '[] 0 d\n';
  p.ops.push(op);
};
PdfDoc.prototype.text = function (p, x, y, text, opts) {
  opts = opts || {};
  var font = opts.font || 'F1';
  var size = opts.size || 10;
  var color = opts.color || '#000000';
  var str = toPdfAscii(text);
  if (!str) return;
  var tw = pdfTextWidth(str, font, size);
  var xx = x, yy = y, matrix = '1 0 0 1';
  if (opts.rotate === 90) {
    // 90 deg counter-clockwise: text advances upward on the page (decreasing top-down y)
    matrix = '0 1 -1 0';
    if (opts.align === 'center') yy = y + tw / 2; else if (opts.align === 'right') yy = y + tw;
  } else {
    if (opts.align === 'center') xx = x - tw / 2; else if (opts.align === 'right') xx = x - tw;
  }
  var op = 'BT /' + font + ' ' + size + ' Tf ' + pdfFillStr(color) + ' rg ' + matrix + ' ' + xx.toFixed(2) + ' ' + (p.h - yy).toFixed(2) + ' Tm (' + pdfEsc(str) + ') Tj ET\n';
  p.ops.push(op);
};
PdfDoc.prototype.build = function () {
  var objs = [];
  function addObj(s) { objs.push(s); return objs.length; }
  addObj('<< /Type /Catalog /Pages 2 0 R >>'); // 1
  var pagesId = addObj(''); // 2 placeholder
  var f1 = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  var f2 = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
  var f3 = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>');
  var f4 = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Courier-Bold /Encoding /WinAnsiEncoding >>');
  var pageIds = [];
  for (var i = 0; i < this.pages.length; i++) {
    var p = this.pages[i];
    var content = p.ops.join('');
    var cstream = '<< /Length ' + content.length + ' >>\nstream\n' + content + '\nendstream';
    var cid = addObj(cstream);
    var pid = addObj('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + p.w.toFixed(2) + ' ' + p.h.toFixed(2) + '] /Resources << /Font << /F1 ' + f1 + ' 0 R /F2 ' + f2 + ' 0 R /F3 ' + f3 + ' 0 R /F4 ' + f4 + ' 0 R >> >> /Contents ' + cid + ' 0 R >>');
    pageIds.push(pid);
  }
  objs[pagesId - 1] = '<< /Type /Pages /Kids [' + pageIds.map(function (id) { return id + ' 0 R'; }).join(' ') + '] /Count ' + pageIds.length + ' >>';
  var out = '%PDF-1.4\n';
  var offsets = [0];
  for (var o = 0; o < objs.length; o++) {
    offsets.push(out.length);
    out += (o + 1) + ' 0 obj\n' + objs[o] + '\nendobj\n';
  }
  var xrefPos = out.length;
  out += 'xref\n0 ' + (objs.length + 1) + '\n';
  out += '0000000000 65535 f \n';
  for (var x = 1; x < offsets.length; x++) out += padNum(offsets[x], 10) + ' 00000 n \n';
  out += 'trailer\n<< /Size ' + (objs.length + 1) + ' /Root 1 0 R >>\nstartxref\n' + xrefPos + '\n%%EOF\n';
  return out;
};

/* Render a shape model onto a PDF page region (top-down coords) */
function pdfRenderModel(doc, page, model, x0, y0, scale) {
  for (var i = 0; i < model.shapes.length; i++) {
    var sh = model.shapes[i];
    var x, y, w, h;
    if (sh.type === 'rect') {
      x = x0 + sh.x * scale; y = y0 + sh.y * scale; w = sh.w * scale; h = sh.h * scale;
      doc.rect(page, x, y, w, h, {
        fill: sh.fill, stroke: sh.stroke, lw: (sh.sw || 1) * scale,
        dash: sh.dash ? sh.dash.split(',').map(function (v) { return (Number(v) * scale).toFixed(1); }).join(' ') : undefined
      });
    } else if (sh.type === 'circle') {
      doc.circle(page, x0 + sh.cx * scale, y0 + sh.cy * scale, sh.r * scale, { fill: sh.fill, stroke: sh.stroke, lw: (sh.sw || 1) * scale });
    } else if (sh.type === 'line') {
      doc.line(page, x0 + sh.x1 * scale, y0 + sh.y1 * scale, x0 + sh.x2 * scale, y0 + sh.y2 * scale, { stroke: sh.stroke, lw: (sh.sw || 1) * scale, dash: sh.dash ? sh.dash.split(',').map(function (v) { return (Number(v) * scale).toFixed(1); }).join(' ') : undefined });
    } else if (sh.type === 'poly') {
      var pts = sh.points.map(function (pt) { return [x0 + pt[0] * scale, y0 + pt[1] * scale]; });
      doc.poly(page, pts, { closed: sh.closed, fill: sh.fill, stroke: sh.stroke, lw: (sh.sw || 1) * scale, dash: sh.dash ? sh.dash.split(',').map(function (v) { return (Number(v) * scale).toFixed(1); }).join(' ') : undefined });
    } else if (sh.type === 'text') {
      var font = sh.family === 'mono' ? (sh.weight === 'bold' ? 'F4' : 'F3') : (sh.weight === 'bold' ? 'F2' : 'F1');
      var tx = x0 + sh.x * scale;
      var ty = y0 + sh.y * scale;
      var size = sh.size * scale;
      if (sh.rotate === 90) {
        doc.text(page, tx, ty, sh.text, { font: font, size: size, color: sh.fill, align: 'center', rotate: 90 });
      } else {
        doc.text(page, tx, ty, sh.text, { font: font, size: size, color: sh.fill, align: sh.anchor === 'middle' ? 'center' : (sh.anchor === 'end' ? 'right' : 'left') });
      }
    }
  }
}

/* ============================ Report generation ========================== */

function wrapLines(text, font, size, maxWidth) {
  var raw = String(text === undefined || text === null ? '' : text).split(/\r?\n/);
  var out = [];
  for (var r = 0; r < raw.length; r++) {
    var words = raw[r].split(/\s+/).filter(function (w) { return w.length > 0; });
    if (words.length === 0) { out.push(''); continue; }
    var line = '';
    for (var i = 0; i < words.length; i++) {
      var test = line ? line + ' ' + words[i] : words[i];
      if (pdfTextWidth(test, font, size) <= maxWidth || !line) {
        // hard-split extremely long single words
        if (!line && pdfTextWidth(words[i], font, size) > maxWidth) {
          var wpiece = '';
          for (var ch = 0; ch < words[i].length; ch++) {
            if (pdfTextWidth(wpiece + words[i][ch], font, size) > maxWidth && wpiece) {
              out.push(wpiece); wpiece = words[i][ch];
            } else wpiece += words[i][ch];
          }
          line = wpiece;
        } else line = test;
      } else {
        out.push(line);
        line = words[i];
      }
    }
    if (line) out.push(line);
  }
  return out;
}

function generatePdfReport(plan, wiringModel, mechModel) {
  var doc = new PdfDoc();
  var PW = 595.28, PH = 841.89;
  var M = 42;
  var contentW = PW - 2 * M;
  var ink = '#0f172a', muted = '#64748b', lineCol = '#e2e8f0', amber = '#b45309', navy = '#0b0f19', cyan = '#0e7490';

  var contentPages = [];
  var state = { page: null, y: 0 };

  function drawHeaderFooter(page, isCover) {
    if (isCover) return;
    doc.rect(page, 0, 0, page.w, 34, { fill: '#0b0f19' });
    doc.text(page, M, 22, plan.project.name + '  |  ' + plan.configuration.series + 'S' + plan.configuration.parallel + 'P  |  ' + plan.configuration.nominal_v + 'V ' + plan.configuration.capacity_ah + 'Ah ' + plan.configuration.energy_wh + 'Wh', { font: 'F2', size: 8.5, color: '#f3f6fb' });
    doc.text(page, page.w - M, 22, 'Rev ' + plan.project.revision + '  |  ' + plan.project.date + '  |  Battery Pack Builder v' + plan.plugin_version, { font: 'F1', size: 8, color: '#94a3b8', align: 'right' });
  }

  function newContentPage() {
    state.page = doc.addPage('portrait');
    contentPages.push(state.page);
    drawHeaderFooter(state.page, false);
    state.y = 54;
    return state.page;
  }

  function ensure(space) {
    if (!state.page || state.y + space > PH - 34) newContentPage();
  }

  function heading(title, sub) {
    ensure(52);
    state.y += 6;
    doc.rect(state.page, M, state.y - 2, 3, 14, { fill: '#f59e0b' });
    doc.text(state.page, M + 10, state.y + 11, title, { font: 'F2', size: 14, color: ink });
    state.y += 20;
    if (sub) {
      doc.text(state.page, M, state.y + 8, sub, { font: 'F1', size: 8.5, color: muted });
      state.y += 14;
    }
    state.y += 4;
  }

  function para(text, opts) {
    opts = opts || {};
    var size = opts.size || 8.5, font = opts.font || 'F1', color = opts.color || ink, lh = opts.lh || size * 1.42;
    var lines = wrapLines(text, font, size, opts.width || contentW);
    for (var i = 0; i < lines.length; i++) {
      ensure(lh + 2);
      doc.text(state.page, opts.x !== undefined ? opts.x : M, state.y + size, lines[i], { font: font, size: size, color: color });
      state.y += lh;
    }
  }

  function keyValueRows(rows, cols) {
    var colCount = cols || 2;
    var colW = contentW / colCount;
    var i = 0;
    while (i < rows.length) {
      ensure(18);
      var rowH = 16;
      for (var c = 0; c < colCount && i < rows.length; c++, i++) {
        var x = M + c * colW;
        var r = rows[i];
        doc.rect(state.page, x, state.y, colW - 6, rowH, { fill: '#f8fafc', stroke: '#e2e8f0', lw: 0.5 });
        doc.text(state.page, x + 6, state.y + 11, r[0], { font: 'F1', size: 7.5, color: muted });
        var valLines = wrapLines(String(r[1]), 'F2', 7.5, colW - 150);
        doc.text(state.page, x + 104, state.y + 11, valLines[0], { font: 'F2', size: 7.5, color: ink });
      }
      state.y += rowH + 2;
    }
  }

  function table(cols, rows) {
    // cols: {title, width, font, size, color?, align?}
    var headerH = 17;
    function drawHeader() {
      doc.rect(state.page, M, state.y, contentW, headerH, { fill: '#0b0f19' });
      var x = M;
      for (var c = 0; c < cols.length; c++) {
        doc.text(state.page, x + 4, state.y + 11, cols[c].title, { font: 'F2', size: 6.8, color: '#f3f6fb' });
        x += cols[c].width;
      }
      state.y += headerH;
    }
    ensure(headerH + 22);
    drawHeader();
    for (var r = 0; r < rows.length; r++) {
      var cells = rows[r];
      var wrapped = [];
      var maxLines = 1;
      for (var c = 0; c < cols.length; c++) {
        var f = cols[c].font || 'F1';
        var sz = cols[c].size || 6.8;
        var lines = wrapLines(String(cells[c] === undefined || cells[c] === null ? '' : cells[c]), f, sz, cols[c].width - 7);
        wrapped.push(lines);
        if (lines.length > maxLines) maxLines = lines.length;
      }
      var rowH = maxLines * 8.2 + 5;
      if (state.y + rowH > PH - 40) {
        newContentPage();
        drawHeader();
      }
      if (r % 2 === 1) doc.rect(state.page, M, state.y, contentW, rowH, { fill: '#f8fafc' });
      doc.line(state.page, M, state.y + rowH, M + contentW, state.y + rowH, { stroke: '#e2e8f0', lw: 0.5 });
      var x = M;
      for (c = 0; c < cols.length; c++) {
        var f2 = cols[c].font || 'F1';
        var sz2 = cols[c].size || 6.8;
        var col = cols[c].color || ink;
        for (var li = 0; li < wrapped[c].length; li++) {
          doc.text(state.page, x + 4, state.y + 10 + li * 8.2, wrapped[c][li], { font: f2, size: sz2, color: col });
        }
        x += cols[c].width;
      }
      state.y += rowH;
    }
    state.y += 8;
  }

  // ============================ PAGE 1: COVER ============================
  var cover = doc.addPage('portrait');
  doc.rect(cover, 0, 0, PW, 258, { fill: '#0b0f19' });
  doc.rect(cover, 0, 258, PW, 5, { fill: '#f59e0b' });
  doc.text(cover, M, 54, 'PRELIMINARY BATTERY PACK ESTIMATE FILE', { font: 'F2', size: 9, color: '#fbbf24' });
  var titleLines = wrapLines(plan.project.name, 'F2', 28, contentW - 100);
  var ty = 96;
  for (var ti = 0; ti < titleLines.length; ti++) { doc.text(cover, M, ty, titleLines[ti], { font: 'F2', size: 28, color: '#ffffff' }); ty += 34; }
  doc.text(cover, M, ty + 4, plan.configuration.series + 'S' + plan.configuration.parallel + 'P  |  ' + plan.configuration.nominal_v + ' V nominal  |  ' + plan.configuration.capacity_ah + ' Ah  |  ' + plan.configuration.energy_wh + ' Wh', { font: 'F2', size: 13, color: '#22d3ee' });
  doc.text(cover, M, ty + 26, 'Preliminary estimate — NOT construction-approved. Wiring, cell map, BMS topology reference, dimensions, visualisation, BOM & labels.', { font: 'F1', size: 8.5, color: '#fbbf24' });
  doc.text(cover, M, ty + 40, 'Exact cell/BMS datasheets, component selection, thermal/protection validation and qualified review are required before any build.', { font: 'F1', size: 8, color: '#94a3b8' });
  // revision badge
  doc.rect(cover, PW - M - 86, 74, 86, 56, { fill: '#f59e0b' });
  doc.text(cover, PW - M - 43, 96, 'REV', { font: 'F2', size: 9, color: '#0b0f19', align: 'center' });
  doc.text(cover, PW - M - 43, 122, plan.project.revision, { font: 'F2', size: 26, color: '#0b0f19', align: 'center' });
  doc.text(cover, M, 246, 'Generated ' + plan.project.date + '  |  Engine v' + plan.engine_version + '  |  Plugin Battery Pack Builder v' + plan.plugin_version, { font: 'F1', size: 8, color: '#94a3b8' });

  // stat cards
  var cards = [
    ['NOMINAL VOLTAGE', plan.configuration.nominal_v + ' V', plan.configuration.full_charge_v + ' V full / ' + plan.configuration.cutoff_v + ' V cutoff'],
    ['CAPACITY', plan.configuration.capacity_ah + ' Ah', plan.configuration.capacity_mah + ' mAh design'],
    ['ENERGY', plan.configuration.energy_wh + ' Wh', plan.configuration.series + 'S' + plan.configuration.parallel + 'P'],
    ['MAX CONTINUOUS', plan.configuration.max_continuous_a + ' A', 'BMS ' + plan.bms.continuous_discharge_a + ' A / fuse ' + plan.bms.fuse_rating_a + ' A']
  ];
  var cw = (contentW - 3 * 8) / 4;
  for (var ci = 0; ci < cards.length; ci++) {
    var cx = M + ci * (cw + 8);
    doc.rect(cover, cx, 286, cw, 70, { fill: '#f8fafc', stroke: '#e2e8f0', lw: 0.7 });
    doc.rect(cover, cx, 286, cw, 3, { fill: ci % 2 === 0 ? '#f59e0b' : '#22d3ee' });
    doc.text(cover, cx + 9, 304, cards[ci][0], { font: 'F2', size: 6.4, color: muted });
    doc.text(cover, cx + 9, 327, cards[ci][1], { font: 'F2', size: 16, color: '#0b0f19' });
    doc.text(cover, cx + 9, 344, cards[ci][2], { font: 'F1', size: 6.6, color: muted });
  }

  state.page = cover; state.y = 378;
  heading('Design summary');
  keyValueRows([
    ['Configuration', plan.configuration.series + 'S' + plan.configuration.parallel + 'P (' + plan.usedCells.length + ' cells used, ' + plan.discardedCells.length + ' spare)'],
    ['Cell model', plan.cellSpec.label + ' — ' + plan.configuration.cell_capacity_range_mah + ' mAh, IR ' + plan.configuration.cell_ir_range_mohm + ' mOhm'],
    ['Pack dimensions (W x D x H)', plan.mechanical.pack_dimensions_mm.width + ' x ' + plan.mechanical.pack_dimensions_mm.depth + ' x ' + plan.mechanical.pack_dimensions_mm.height + ' mm'],
    ['Casing outer (W x D x H)', plan.mechanical.casing.outer_mm.width + ' x ' + plan.mechanical.casing.outer_mm.depth + ' x ' + plan.mechanical.casing.outer_mm.height + ' mm'],
    ['Estimated mass', plan.weight_estimate.total_g + ' g (' + plan.weight_estimate.total_kg + ' kg)'],
    ['Pack IR (cell-side)', plan.configuration.pack_ir_mohm + ' mOhm'],
    ['BMS', plan.bms.type],
    ['Cell holder grid', plan.mechanical.grid_cols + ' cols x ' + plan.mechanical.grid_rows + ' rows (serpentine series order)'],
    ['Recommended charger', plan.configuration.charger_recommended],
    ['Nickel strip', plan.nickel.recommended_layers + ' layer(s) x 8 x 0.15 mm; ' + plan.nickel.total_length_m + ' m total (' + plan.nickel.single_strip_rating_a + ' A/layer vs ' + plan.nickel.continuous_current_a + ' A continuous)'],
    ['Wiring', plan.nets.length + ' nets N0..N' + plan.configuration.series + ', ' + plan.interconnects.length + ' interconnect items'],
    ['Revision', plan.project.revision_label + ' — ' + plan.project.revision_history[0].description],
    ['Design status', plan.design_status_label || 'PRELIMINARY ESTIMATE — NOT CONSTRUCTION-APPROVED'],
    ['Cell profile provenance', plan.cellSpec.profile_source || 'not recorded'],
    ['Current limit basis', plan.configuration.current_limit_basis || 'not recorded']
  ], 2);

  heading('Warnings & limitations — read before use', 'This output is a preliminary estimate, not a construction-approved design');
  for (var wi = 0; wi < plan.warnings.length; wi++) {
    para('! ' + plan.warnings[wi], { size: 7.5, color: wi === 0 ? '#b45309' : '#334155' });
  }
  state.y += 4;

  heading('Engineering notes');
  var noteText = plan.engineering_notes || 'No engineering notes supplied.';
  doc.rect(cover, M, state.y, contentW, 8, { fill: '#ecfeff' });
  state.y += 6;
  var noteLines = wrapLines(noteText, 'F1', 8.2, contentW - 16);
  for (var nli = 0; nli < noteLines.length; nli++) {
    var needNew = state.y + 11 > PH - 46;
    if (needNew) {
      cover = doc.addPage('portrait');
      contentPages.push(cover);
      drawHeaderFooter(cover, false);
      state.page = cover; state.y = 54;
    }
    doc.text(state.page, M + 8, state.y + 10, noteLines[nli], { font: 'F1', size: 8.2, color: '#334155' });
    state.y += 11;
  }
  state.y += 8;

  heading('Assumptions & document control');
  para('Source note: ' + (plan.engineering_notes_source || 'deterministic'), { size: 7.5, color: muted });
  for (var ai = 0; ai < plan.project.assumptions.length; ai++) {
    para('• ' + plan.project.assumptions[ai], { size: 7.6, color: '#334155' });
  }

  // ============================ PAGE 2: ELECTRICAL ============================
  newContentPage();
  heading('Electrical design & netlist');
  para('Series/parallel configuration was selected automatically from the requested target voltage and available cell count. Uniform SxP topology: every series group must contain exactly ' + plan.configuration.parallel + ' cells; extra cells are unused spares. Conservative group capacity = cells-in-group x smallest cell capacity in the group. Per-cell voltage limits come from ' + (plan.cellSpec.profile_source || 'the selected profile') + ' (' + plan.cellSpec.nominal_v + ' V nominal / ' + plan.cellSpec.max_v + ' V full / ' + plan.cellSpec.min_v + ' V cutoff).', { size: 8.2, color: '#334155' });
  state.y += 4;

  heading('Configuration', 'Selected design and electrical parameters');
  keyValueRows([
    ['Series (S)', plan.configuration.series],
    ['Parallel per group (P)', plan.configuration.parallel],
    ['Cells used / available', plan.usedCells.length + ' / ' + plan.inputs.total_cells_available],
    ['Spare cells', plan.discardedCells.length],
    ['Nominal voltage', plan.configuration.nominal_v + ' V'],
    ['Full charge voltage', plan.configuration.full_charge_v + ' V'],
    ['Cutoff voltage', plan.configuration.cutoff_v + ' V (recommended ' + plan.configuration.recommended_cutoff_v + ' V)'],
    ['Design capacity', plan.configuration.capacity_mah + ' mAh / ' + plan.configuration.capacity_ah + ' Ah'],
    ['Energy', plan.configuration.energy_wh + ' Wh'],
    ['Pack IR (cell-side)', plan.configuration.pack_ir_mohm + ' mOhm'],
    ['Max continuous current (estimated)', plan.configuration.max_continuous_a + ' A cell-limited estimate [' + plan.configuration.current_limit_basis + ']; BMS placeholder ' + plan.bms.continuous_discharge_a + ' A'],
    ['Charge current', plan.configuration.charge_current_a + ' A'],
    ['Max cell capacity delta', plan.inputs.max_cell_difference_mah + ' mAh'],
    ['Max pack capacity difference', plan.inputs.max_pack_difference_mah + ' mAh'],
    ['Cell capacity range', plan.configuration.cell_capacity_range_mah + ' mAh'],
    ['Cell IR range', plan.configuration.cell_ir_range_mohm + ' mOhm'],
    ['Recommended charger', plan.configuration.charger_recommended],
    ['Nickel strip sizing', plan.nickel.single_strip_rating_a + ' A per 8x0.15 mm layer at ' + plan.nickel.current_density_a_per_mm2 + ' A/mm2 -> ' + plan.nickel.recommended_layers + ' layer(s) for ' + plan.nickel.continuous_current_a + ' A continuous; total ' + plan.nickel.total_length_m + ' m']
  ], 2);

  if (plan.alternatives && plan.alternatives.length > 1) {
    heading('Alternatives evaluated', 'Same cells, candidate series counts within voltage tolerance');
    table([
      { title: 'S', width: 34 }, { title: 'P', width: 34 }, { title: 'Cells used', width: 60 }, { title: 'Spare', width: 44 },
      { title: 'Nominal V', width: 62 }, { title: 'Design Ah', width: 62 }, { title: 'Energy Wh', width: 68 }, { title: 'Selected', width: 62 }
    ], plan.alternatives.map(function (a) {
      return [a.series, a.parallel, a.cells_used, a.cells_spare, a.nominal_v, a.capacity_ah, a.energy_wh, (a.series === plan.configuration.series ? 'YES' : '')];
    }));
  }

  heading('Netlist / exact connections', 'Each net is a welded node; BMS balance pin taps at the same net');
  table([
    { title: 'Net', width: 34, font: 'F3' }, { title: 'Plane', width: 46 }, { title: 'BMS pin', width: 46 },
    { title: 'Connections', width: contentW - 126 }
  ], plan.nets.map(function (n) {
    return [n.net, n.plane, 'B' + n.index + ' (pin ' + n.bms_pin + ')', n.connections.join('; ')];
  }));

  heading('Group-to-group connection map', 'Which cell IDs belong to each group and what each busbar / series link joins (per-cell detail in the Excel Cell Connections sheet)');
  table([
    { title: 'Group', width: 34, font: 'F2' }, { title: 'Cells in group', width: 92, font: 'F3' },
    { title: '+ busbar (net, plane)', width: 108 }, { title: '- busbar (net, plane)', width: 108 },
    { title: 'Series link out -> next group', width: contentW - 342 }
  ], plan.groups.map(function (g) {
    var gnum = g.index;
    var ids = g.cells.map(function (c) { return c.id; }).join(', ');
    var outLink;
    if (gnum < plan.configuration.series) {
      var nextG = plan.groups[gnum];
      outLink = 'LINK-N' + gnum + ' (' + ((gnum % 2 === 1) ? 'top' : 'bottom') + ' plane) joins S' + gnum + '+ busbar to S' + (gnum + 1) + '- busbar; next cells: ' + nextG.cells.map(function (c) { return c.id; }).join(', ');
    } else {
      outLink = 'PACK+ -> Fuse F1 (' + plan.bms.fuse_rating_a + ' A) -> LOAD+ (XT60 red)';
    }
    return ['S' + gnum, ids, 'N' + gnum + ' (' + g.positive_plane + ')', 'N' + (gnum - 1) + ' (' + g.negative_plane + ')', outLink];
  }));

  // ============================ CELL ASSIGNMENT ============================
  newContentPage();
  heading('Cell assignment map', 'Preliminary assignment: every used cell is listed with its physical group slot, capacity, IR and printed label. Verify cell IDs/capacities/IR against measured datasheet values before placing.');
  table([
    { title: '#', width: 22 }, { title: 'Cell ID', width: 54, font: 'F3' }, { title: 'Label', width: 44, font: 'F3' },
    { title: 'Group', width: 38 }, { title: 'Pos', width: 30 }, { title: 'Capacity mAh', width: 62, color: amber },
    { title: 'IR mOhm', width: 48 }, { title: 'Positive', width: 46 }, { title: 'Grid (row,col)', width: 66 },
    { title: 'Placement', width: contentW - 410 - 22 }
  ], plan.usedCells.map(function (c) {
    return [c.position, c.id, c.label, 'S' + c.group_index, 'P' + c.parallel_position, c.capacity_mah, c.internal_resistance_mohm, c.positive_plane === 'top' ? 'UP' : 'DOWN', 'r' + c.layout_row + ',c' + c.layout_col, c.placement];
  }));
  if (plan.discardedCells.length) {
    heading('Unused spare cells');
    table([{ title: 'Cell ID', width: 80, font: 'F3' }, { title: 'Capacity mAh', width: 90 }, { title: 'IR mOhm', width: 80 }, { title: 'Status', width: contentW - 250 }],
      plan.discardedCells.map(function (c) { return [c.id, c.capacity_mah, c.internal_resistance_mohm, c.status]; }));
  }

  // ============================ WIRING DIAGRAM (landscape, paginated) ============================
  (function () {
    var availW = 842 - 56;
    var availH = 595 - 112;
    var minScale = 0.5;
    var maxRowsFit = Math.max(1, Math.floor((availH / minScale - WIRING_PAGE.top - WIRING_PAGE.bottom) / WIRING_PAGE.rowStride));
    var totalRows = plan.mechanical.grid_rows;
    var rowsPerPage = Math.min(totalRows, maxRowsFit);
    for (var r0 = 0; r0 < totalRows; r0 += rowsPerPage) {
      var r1 = Math.min(totalRows, r0 + rowsPerPage);
      var wm = buildWiringModel(plan, { rowStart: r0, rowEnd: r1, rowsPerPage: rowsPerPage });
      var lp = doc.addPage('landscape');
      contentPages.push(lp);
      drawHeaderFooter(lp, false);
      doc.text(lp, 36, 54, 'Wiring diagram — ' + plan.configuration.series + 'S' + plan.configuration.parallel + 'P' + (wm.pageCount > 1 ? '  (page ' + wm.pageIndex + '/' + wm.pageCount + ', rows ' + (r0 + 1) + '-' + r1 + ')' : ''), { font: 'F2', size: 14, color: ink });
      doc.text(lp, 36, 68, 'Group order and grid match the top view. Odd groups positive UP, even groups positive DOWN; series links alternate top/bottom planes; a connection that continues on another page is marked N# -> page.', { font: 'F1', size: 8, color: muted });
      var sc = Math.min(availW / wm.width, availH / wm.height);
      var ox = (lp.w - wm.width * sc) / 2;
      var oy = 80 + (availH - wm.height * sc) / 2;
      pdfRenderModel(doc, lp, wm, ox, oy, sc);
    }
  })();

  // ============================ INTERCONNECTS / BMS ============================
  newContentPage();
  heading('Nickel strip schedule (interconnects) — PRELIMINARY', 'Topology reference only. Conductor cross-section, weld/contact resistance, temperature rise, cooling and duty cycle are NOT verified.');
  para('Nickel strip screening (' + plan.nickel.rating_status + '): one 8 x 0.15 mm pure nickel strip is assumed to carry ' + plan.nickel.single_strip_rating_a + ' A at ' + plan.nickel.current_density_a_per_mm2 + ' A/mm2 (free-air assumption, not a conductor rating). For the placeholder ' + plan.nickel.continuous_current_a + ' A current the arithmetic schedule shows ' + plan.nickel.recommended_layers + ' stacked layer(s) per busbar/link (total nickel ' + plan.nickel.total_length_m + ' m). ' + plan.nickel.note, { size: 7.5, color: '#b45309' });
  table([
    { title: 'ID', width: 52, font: 'F3' }, { title: 'Type', width: 46 }, { title: 'Plane', width: 34 }, { title: 'Net', width: 28 },
    { title: 'Groups', width: 44 }, { title: 'Cells', width: 92, font: 'F3' }, { title: 'L mm', width: 30 }, { title: 'Layers', width: 30 }, { title: 'Total mm', width: 40 }, { title: 'Note', width: contentW - 396 }
  ], plan.interconnects.map(function (ic) {
    return [ic.id, ic.type, ic.plane, ic.net, ic.groups.join(','), ic.cells.length ? ic.cells.join(',') : '-', ic.length_mm, ic.layers, ic.total_length_mm, ic.note];
  }));

  heading('BMS specification & pinout — PLACEHOLDER', 'Heuristic BMS/fuse values; generic topology reference only — NOT a plug-in harness order. Follow exact selected BMS datasheet/wiring diagram.');
  keyValueRows([
    ['BMS type (placeholder)', plan.bms.type],
    ['Selection status', plan.bms.selection_status],
    ['Current basis', plan.bms.current_basis],
    ['Continuous discharge (bounded to next standard)', plan.bms.continuous_discharge_a + ' A'],
    ['Peak discharge', plan.bms.peak_discharge_a + ' A — ' + plan.bms.peak_discharge_note],
    ['Charge current (heuristic)', plan.bms.charge_a + ' A — ' + plan.bms.charge_current_note],
    ['Fuse status', plan.bms.fuse_selection_status],
    ['Balance harness', plan.bms.connector + ' (' + plan.bms.balance_wires_count + ' wires B0..B' + plan.configuration.series + ')'],
    ['Main fuse', plan.bms.fuse_rating_a + ' A on PACK+ / LOAD+'],
    ['Features', plan.bms.features.join(', ')],
    ['BMS B- pad', 'PACK- main negative (S1 NEG busbar / N0)'],
    ['BMS P- pad', 'LOAD- external negative output (XT60 black)'],
    ['PACK+ path', 'S' + plan.configuration.series + ' POS busbar -> F1 ' + plan.bms.fuse_rating_a + 'A -> LOAD+ (XT60 red)']
  ], 2);
  para('Generic balance topology reference: ' + plan.bms.pinout_note, { size: 7.6, color: '#b45309' });
  state.y += 2;
  table([
    { title: 'Pin', width: 34 }, { title: 'Signal', width: 50, font: 'F3' }, { title: 'Net', width: 38, font: 'F3' }, { title: 'Generic topology reference (verify exact BMS wiring)', width: contentW - 122 }
  ], plan.bms.pinout.map(function (p) { return [p.pin, p.signal, p.net, p.connects_to + ' — tap B' + (p.pin - 1)]; }));

  heading('Protection coordination', 'Only supplied datasheet values are checked; missing data is reported as unverifiable, never assumed to pass');
  var pc = plan.protection_coordination;
  para('Status: ' + pc.status + ' (' + pc.summary + '). Components supplied: BMS ' + (pc.components_supplied.bms ? 'yes' : 'no') + ', fuse ' + (pc.components_supplied.fuse ? 'yes' : 'no') + ', wire ' + (pc.components_supplied.wire ? 'yes' : 'no') + ', connector ' + (pc.components_supplied.connector ? 'yes' : 'no') + '. ' + pc.note, { size: 7.6, color: pc.status === 'FAIL' ? '#b91c1c' : '#334155' });
  table([
    { title: 'ID', width: 58, font: 'F3' }, { title: 'Check', width: 130 }, { title: 'Status', width: 48 }, { title: 'Detail', width: contentW - 236 }
  ], pc.checks.map(function (chk) { return [chk.id, chk.check, chk.status.toUpperCase(), chk.detail]; }));

  heading('First-order thermal estimate', 'Lumped 0-D steady state with assumed convection — NOT a thermal simulation');
  var tq = plan.thermal_estimate;
  keyValueRows([
    ['Status', tq.status],
    ['Heat generation', tq.heat_generation_w + ' W at ' + tq.current_a + ' A (' + tq.effective_resistance_mohm + ' mOhm)'],
    ['Resistance basis', tq.resistance_basis],
    ['Cooling assumption', tq.cooling_coefficient_w_per_m2k + ' W/m2K over ' + tq.surface_area_m2 + ' m2 casing surface'],
    ['Ambient', tq.ambient_c + ' degC'],
    ['Steady-state rise', tq.steady_state_delta_k + ' K -> lumped ' + tq.steady_state_cell_c + ' degC'],
    ['Thermal time constant', tq.thermal_time_constant_s + ' s (' + tq.thermal_mass_kg + ' kg, assumed cp)']
  ], 2);
  for (var ta = 0; ta < tq.assumptions.length; ta++) para('• ' + tq.assumptions[ta], { size: 7.4, color: '#334155' });
  para(tq.note, { size: 7.4, color: '#b45309' });

  heading('Current sharing (parallel groups)', 'First-order ideal DC estimate: equal OCV/SOC/temperature assumed; only IR differences split current');
  var shr = plan.current_sharing;
  keyValueRows([
    ['Discharge current', shr.discharge_current_a + ' A'],
    ['Pack equivalent IR', shr.pack_equivalent_ir_mohm + ' mOhm -> ' + shr.pack_voltage_sag_v + ' V sag (excludes interconnects/BMS/fuse/wiring)'],
    ['Per-cell current', 'min ' + shr.per_cell_current.min_a + ' A / mean ' + shr.per_cell_current.mean_a + ' A / max ' + shr.per_cell_current.max_a + ' A (max/mean ' + shr.per_cell_current.max_over_mean_ratio + ')'],
    ['Worst cell', shr.worst_cell ? shr.worst_cell.cell_id + ' in S' + shr.worst_cell.group + ' at ' + shr.worst_cell.current_a + ' A (' + shr.worst_cell.internal_resistance_mohm + ' mOhm)' : 'n/a'],
    ['Cells over limit', shr.cells_over_limit + ' (cell limit ' + shr.cell_limit_a + ' A)']
  ], 2);
  para(shr.status + '. ' + shr.note, { size: 7.4, color: '#334155' });

  // ============================ MECHANICAL & CASING ============================
  newContentPage();
  heading('Mechanical layout, casing & weight', 'Simplified visual estimate — no tolerances, collisions or tolerance stack-up validation; verify against real parts/CAD.');
  keyValueRows([
    ['Pack dims (W x D x H)', plan.mechanical.pack_dimensions_mm.width + ' x ' + plan.mechanical.pack_dimensions_mm.depth + ' x ' + plan.mechanical.pack_dimensions_mm.height + ' mm'],
    ['Casing inner (W x D x H)', plan.mechanical.casing.inner_mm.width + ' x ' + plan.mechanical.casing.inner_mm.depth + ' x ' + plan.mechanical.casing.inner_mm.height + ' mm'],
    ['Casing outer (W x D x H)', plan.mechanical.casing.outer_mm.width + ' x ' + plan.mechanical.casing.outer_mm.depth + ' x ' + plan.mechanical.casing.outer_mm.height + ' mm'],
    ['Wall / lid', plan.mechanical.casing.wall_mm + ' mm wall / ' + plan.mechanical.casing.lid_thickness_mm + ' mm lid'],
    ['Cavity volume', plan.mechanical.casing.cavity_volume_l + ' L'],
    ['BMS compartment (top)', plan.mechanical.casing.bms_compartment.width_mm + ' x ' + plan.mechanical.casing.bms_compartment.depth_mm + ' x ' + plan.mechanical.casing.bms_compartment.height_mm + ' mm'],
    ['Cell holders', plan.mechanical.grid_cols + ' x ' + plan.mechanical.grid_rows + ' grid; block ' + plan.mechanical.block_width_mm + ' x ' + plan.mechanical.block_length_mm + ' mm'],
    ['Block gap', plan.mechanical.block_gap_mm + ' mm'],
    ['Lid', plan.mechanical.casing.lid],
    ['Mounting', plan.mechanical.casing.mounting],
    ['Recommended material', plan.mechanical.casing.material_recommended],
    ['Polarity rule', plan.mechanical.polarity_rule]
  ], 2);
  state.y += 4;
  heading('Weight estimate');
  table([{ title: 'Component', width: 180 }, { title: 'Mass (g)', width: 90 }, { title: 'Notes', width: contentW - 270 }], [
    ['Cells', plan.weight_estimate.cells_g, plan.usedCells.length + ' x ' + plan.cellSpec.weight_g + ' g'],
    ['Cell holders / spacers', plan.weight_estimate.holders_g, 'Estimate'],
    ['Casing + lid', plan.weight_estimate.casing_g, 'Estimate for ' + plan.mechanical.casing.material_recommended],
    ['Nickel strip', plan.weight_estimate.nickel_g, 'Pure nickel 8 x 0.15 mm'],
    ['BMS', plan.weight_estimate.bms_g, 'Typical ' + plan.configuration.series + 'S BMS'],
    ['Wires + connectors', plan.weight_estimate.wires_connectors_g, '12/22 AWG, XT60, fuse holder'],
    ['TOTAL', plan.weight_estimate.total_g + ' g (' + plan.weight_estimate.total_kg + ' kg)', plan.weight_estimate.note]
  ]);

  (function () {
    var lp = doc.addPage('portrait');
    contentPages.push(lp);
    drawHeaderFooter(lp, false);
    doc.text(lp, 36, 54, 'Mechanical layout & casing drawing', { font: 'F2', size: 14, color: ink });
    doc.text(lp, 36, 68, 'Top view: compact serpentine group grid and cell slots. Side cross-section: vertical stack with casing and BMS clearance.', { font: 'F1', size: 8, color: muted });
    var availW = lp.w - 56;
    var availH = lp.h - 104;
    var sc = Math.min(availW / mechModel.width, availH / mechModel.height);
    var ox = (lp.w - mechModel.width * sc) / 2;
    var oy = 80 + (availH - mechModel.height * sc) / 2;
    pdfRenderModel(doc, lp, mechModel, ox, oy, sc);
  })();

  // ============================ BOM ============================
  newContentPage();
  heading('Bill of materials');
  table([
    { title: 'Ref', width: 42, font: 'F3' }, { title: 'Description', width: 112 }, { title: 'Qty', width: 44 },
    { title: 'Spec', width: 175 }, { title: 'Note', width: contentW - 373 }
  ], plan.bom.map(function (b) {
    return [b.ref, b.description, b.qty + ' ' + b.unit, b.spec, b.note];
  }));

  // ============================ ASSEMBLY ============================
  heading('Assembly verification checklist', 'Verification gates only — NOT approved construction instructions. Obtain exact cell/BMS datasheets and qualified review before building.');
  var preparedSteps = plan.assembly_steps.map(function (st) {
    return { step: st.step, title: st.title, lines: wrapLines(st.title + ': ' + st.detail, 'F1', 8.2, contentW - 30) };
  });
  for (var si = 0; si < preparedSteps.length; si++) {
    var stp = preparedSteps[si];
    var lines = stp.lines;
    var blockH = lines.length * 10.5 + 14;
    var needH = blockH;
    if (si === preparedSteps.length - 2 && preparedSteps.length > 1) {
      needH += preparedSteps[si + 1].lines.length * 10.5 + 8;
    }
    ensure(needH);
    doc.rect(state.page, M, state.y + 1, 20, 14, { fill: '#f59e0b' });
    doc.text(state.page, M + 10, state.y + 11, String(stp.step), { font: 'F2', size: 8, color: '#0b0f19', align: 'center' });
    for (var lsi = 0; lsi < lines.length; lsi++) {
      doc.text(state.page, M + 28, state.y + 11 + lsi * 10.5, lines[lsi], { font: lsi === 0 ? 'F2' : 'F1', size: 8.2, color: ink });
    }
    state.y += lines.length * 10.5 + 8;
  }

  // ============================ LABELS ============================
  newContentPage();
  heading('Cell labels sheet', 'Print on sticker sheets, cut and stick one label per physical cell BEFORE spot welding.');
  (function () {
    var labels = plan.labels;
    var perRow = 2, perPage = 0;
    var colW = (contentW - 10) / perRow;
    var labelH = 54;
    var idx = 0;
    while (idx < labels.length) {
      var rowsOnPage = Math.floor((PH - 34 - state.y) / (labelH + 8));
      if (rowsOnPage < 1) { newContentPage(); continue; }
      for (var r = 0; r < rowsOnPage && idx < labels.length; r++) {
        for (var c = 0; c < perRow && idx < labels.length; c++, idx++) {
          var l = labels[idx];
          var x = M + c * (colW + 10);
          var y = state.y;
          doc.rect(state.page, x, y, colW, labelH, { fill: '#ffffff', stroke: '#94a3b8', lw: 0.8, dash: '3 2' });
          doc.text(state.page, x + 8, y + 16, l.cell_id + '  ->  ' + l.placement_code, { font: 'F4', size: 13, color: '#0b0f19' });
          doc.text(state.page, x + 8, y + 30, l.capacity_mah + ' mAh  |  IR ' + l.internal_resistance_mohm + ' mOhm  |  S' + l.group + ' P' + l.parallel_position, { font: 'F3', size: 8, color: '#b45309' });
          doc.text(state.page, x + 8, y + 42, 'row ' + l.layout_row + ', col ' + l.layout_col + '  |  ' + plan.configuration.series + 'S' + plan.configuration.parallel + 'P Rev ' + plan.project.revision + '  |  ' + plan.project.name, { font: 'F1', size: 7, color: muted });
          doc.text(state.page, x + 8, y + 51, 'Positive terminal: ' + (l.positive_up ? 'UP' : 'DOWN'), { font: 'F1', size: 7, color: muted });
        }
        state.y += labelH + 8;
      }
    }
  })();

  // ============================ REVISION ============================
  if (state.y > PH - 150) newContentPage();
  heading('Revision history & assumptions');
  table([{ title: 'Rev', width: 40 }, { title: 'Date', width: 70 }, { title: 'Description', width: contentW - 110 }],
    plan.project.revision_history.map(function (rh) { return [rh.revision, rh.date, rh.description]; }));
  for (ai = 0; ai < plan.project.assumptions.length; ai++) para('• ' + plan.project.assumptions[ai], { size: 7.6, color: '#334155' });

  // Footers on all pages except cover
  for (var pi = 0; pi < doc.pages.length; pi++) {
    var pg = doc.pages[pi];
    if (pi === 0) continue;
    doc.line(pg, M, pg.h - 26, pg.w - M, pg.h - 26, { stroke: '#e2e8f0', lw: 0.6 });
    doc.text(pg, M, pg.h - 14, plan.project.name + ' — ' + plan.project.revision_label + ' — PRELIMINARY ESTIMATE (NOT CONSTRUCTION-APPROVED) — Battery Pack Builder v' + plan.plugin_version + ' — engine v' + plan.engine_version, { font: 'F1', size: 6.5, color: muted });
    doc.text(pg, pg.w - M, pg.h - 14, 'Page ' + (pi + 1) + ' of ' + doc.pages.length, { font: 'F1', size: 6.8, color: muted, align: 'right' });
  }

  return doc.build();
}

/* ---- 50-xlsx.js ---- */
/* ============================================================================
 * 50-xlsx.js — minimal XLSX (Office Open XML) writer with stored ZIP entries
 * ========================================================================== */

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

/* ---- 60-glb.js ---- */
/* ============================================================================
 * 60-glb.js — 3D assembly model export (GLB glTF 2.0 + ASCII STL)
 *   Pure JS geometry builder; coordinates in mm internally, exported in meters
 * ========================================================================== */

var GLB_MATERIALS = [
  { key: 'cell', name: 'Cell wrap', color: [0.96, 0.62, 0.04, 1], metallic: 0.1, rough: 0.45 },
  { key: 'cell_pos', name: 'Positive terminal', color: [0.86, 0.15, 0.15, 1], metallic: 0.4, rough: 0.35 },
  { key: 'cell_neg', name: 'Negative terminal', color: [0.18, 0.22, 0.29, 1], metallic: 0.6, rough: 0.35 },
  { key: 'holder', name: 'Cell holder', color: [0.12, 0.16, 0.24, 1], metallic: 0.0, rough: 0.85 },
  { key: 'busbar', name: 'Nickel busbar (parallel)', color: [0.82, 0.85, 0.9, 1], metallic: 0.85, rough: 0.3 },
  { key: 'link', name: 'Nickel series link', color: [0.98, 0.75, 0.14, 1], metallic: 0.75, rough: 0.32 },
  { key: 'bms', name: 'BMS PCB', color: [0.09, 0.64, 0.29, 1], metallic: 0.1, rough: 0.6 },
  { key: 'bms_parts', name: 'BMS components', color: [0.05, 0.07, 0.1, 1], metallic: 0.2, rough: 0.6 },
  { key: 'fuse', name: 'Main fuse F1', color: [0.86, 0.15, 0.15, 1], metallic: 0.2, rough: 0.5 },
  { key: 'case', name: 'Casing (translucent)', color: [0.39, 0.45, 0.55, 0.16], metallic: 0.0, rough: 0.4, alphaMode: 'BLEND' },
  { key: 'floor', name: 'Casing floor', color: [0.12, 0.15, 0.2, 1], metallic: 0.0, rough: 0.8 },
  { key: 'connector', name: 'XT90 connector', color: [0.98, 0.8, 0.08, 1], metallic: 0.2, rough: 0.5 },
  { key: 'wire_red', name: 'Main positive wire', color: [0.86, 0.15, 0.15, 1], metallic: 0.0, rough: 0.7 },
  { key: 'wire_black', name: 'Main negative wire', color: [0.08, 0.09, 0.12, 1], metallic: 0.0, rough: 0.7 },
  { key: 'wire_purple', name: 'BMS balance harness', color: [0.66, 0.33, 0.97, 1], metallic: 0.0, rough: 0.7 }
];

function GeoBuilder() { this.mats = {}; }
GeoBuilder.prototype._mat = function (key) {
  if (!this.mats[key]) this.mats[key] = { positions: [], normals: [], indices: [] };
  return this.mats[key];
};
GeoBuilder.prototype.addBox = function (matKey, cx, cy, cz, sx, sy, sz) {
  var m = this._mat(matKey);
  var hx = sx / 2, hy = sy / 2, hz = sz / 2;
  var faces = [
    { n: [1, 0, 0], u: [0, 0, 1], v: [0, 1, 0], hu: hz, hv: hy, off: [hx, 0, 0] },
    { n: [-1, 0, 0], u: [0, 0, 1], v: [0, 1, 0], hu: hz, hv: hy, off: [-hx, 0, 0] },
    { n: [0, 1, 0], u: [1, 0, 0], v: [0, 0, 1], hu: hx, hv: hz, off: [0, hy, 0] },
    { n: [0, -1, 0], u: [1, 0, 0], v: [0, 0, 1], hu: hx, hv: hz, off: [0, -hy, 0] },
    { n: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0], hu: hx, hv: hy, off: [0, 0, hz] },
    { n: [0, 0, -1], u: [1, 0, 0], v: [0, 1, 0], hu: hx, hv: hy, off: [0, 0, -hz] }
  ];
  for (var f = 0; f < faces.length; f++) {
    var fc = faces[f];
    var base = m.positions.length / 3;
    var signs = [[-1, -1], [-1, 1], [1, 1], [1, -1]];
    for (var s = 0; s < 4; s++) {
      var px = cx + fc.off[0] + fc.u[0] * signs[s][0] * fc.hu + fc.v[0] * signs[s][1] * fc.hv;
      var py = cy + fc.off[1] + fc.u[1] * signs[s][0] * fc.hu + fc.v[1] * signs[s][1] * fc.hv;
      var pz = cz + fc.off[2] + fc.u[2] * signs[s][0] * fc.hu + fc.v[2] * signs[s][1] * fc.hv;
      m.positions.push(px, py, pz);
      m.normals.push(fc.n[0], fc.n[1], fc.n[2]);
    }
    m.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
};
GeoBuilder.prototype.addCylinder = function (matKey, cx, y0, cz, r, h, segs) {
  var m = this._mat(matKey);
  segs = segs || 18;
  // side
  var base = m.positions.length / 3;
  for (var i = 0; i <= segs; i++) {
    var th = (i / segs) * Math.PI * 2;
    var cos = Math.cos(th), sin = Math.sin(th);
    var x = cx + r * cos, z = cz + r * sin;
    m.positions.push(x, y0, z); m.normals.push(cos, 0, sin);
    m.positions.push(x, y0 + h, z); m.normals.push(cos, 0, sin);
  }
  for (i = 0; i < segs; i++) {
    var a = base + i * 2, b = a + 1, c = a + 2, d = a + 3;
    m.indices.push(a, c, b, b, c, d);
  }
  // top cap
  var tbase = m.positions.length / 3;
  m.positions.push(cx, y0 + h, cz); m.normals.push(0, 1, 0);
  for (i = 0; i <= segs; i++) {
    th = (i / segs) * Math.PI * 2;
    m.positions.push(cx + r * Math.cos(th), y0 + h, cz + r * Math.sin(th));
    m.normals.push(0, 1, 0);
  }
  for (i = 0; i < segs; i++) m.indices.push(tbase, tbase + 1 + i + 1, tbase + 1 + i);
  // bottom cap
  var bbase = m.positions.length / 3;
  m.positions.push(cx, y0, cz); m.normals.push(0, -1, 0);
  for (i = 0; i <= segs; i++) {
    th = (i / segs) * Math.PI * 2;
    m.positions.push(cx + r * Math.cos(th), y0, cz + r * Math.sin(th));
    m.normals.push(0, -1, 0);
  }
  for (i = 0; i < segs; i++) m.indices.push(bbase, bbase + 1 + i, bbase + 1 + i + 1);
};

function build3dGeometry(plan) {
  var geo = new GeoBuilder();
  var S = plan.configuration.series;
  var P = plan.configuration.parallel;
  var mech = plan.mechanical;
  var spec = plan.cellSpec;
  var pitch = spec.pitch_mm;
  var holderWall = mech.holder_wall_mm || spec.holder_wall_mm;
  var packW = mech.pack_dimensions_mm.width;
  var packD = mech.pack_dimensions_mm.depth;
  var packH = mech.pack_dimensions_mm.height;
  var cols = mech.grid_cols;
  var rows = mech.grid_rows;
  var totalCols = cols * P;
  var inner = mech.casing.inner_mm;
  var wall = mech.casing.wall_mm;
  var bottomPad = mech.casing.padding_bottom_mm;
  var innerH = inner.height;
  var lidT = mech.casing.lid_thickness_mm;

  // ---- Casing shell ---- (y=0 at outer bottom; exact outer width/depth/height)
  var outerW = inner.width + 2 * wall;
  var outerD = inner.depth + 2 * wall;
  var outerH = innerH + wall + lidT;
  var floorH = wall;
  geo.addBox('floor', 0, floorH / 2, 0, outerW, floorH, outerD);
  var wallH = innerH + wall;
  var wallCY = wallH / 2;
  geo.addBox('case', 0, wallCY, -inner.depth / 2 - wall / 2, outerW, wallH, wall);
  geo.addBox('case', 0, wallCY, inner.depth / 2 + wall / 2, outerW, wallH, wall);
  geo.addBox('case', -inner.width / 2 - wall / 2, wallCY, 0, wall, wallH, inner.depth);
  geo.addBox('case', inner.width / 2 + wall / 2, wallCY, 0, wall, wallH, inner.depth);
  geo.addBox('case', 0, innerH + wall + lidT / 2, 0, outerW, lidT, outerD);
  var packY0 = wall + bottomPad;

  // ---- Vertical stack constants ----
  var layers = (plan.nickel && plan.nickel.recommended_layers) ? plan.nickel.recommended_layers : 1;
  var busT = Math.max(0.75, layers * 0.15);
  var bottomFrameH = 2.2;
  var frameH = 2.2;
  var busDepth = 8;
  var busLenX = (P - 1) * pitch + 12;
  var cellR = spec.diameter_mm / 2;
  var cellLen = spec.length_mm;
  var bottomBusY0 = bottomFrameH;
  var cellY0 = bottomBusY0 + busT;
  var cellTop = cellY0 + cellLen; // ~72.7 + busT
  var topBusY0 = cellTop + frameH - 0.2;

  function addHolderFrame(y0, h) {
    // perimeter frame
    geo.addBox('holder', 0, y0 + h / 2, -packD / 2 + holderWall / 2, packW, h, holderWall);
    geo.addBox('holder', 0, y0 + h / 2, packD / 2 - holderWall / 2, packW, h, holderWall);
    geo.addBox('holder', -packW / 2 + holderWall / 2, y0 + h / 2, 0, holderWall, h, packD - 2 * holderWall);
    geo.addBox('holder', packW / 2 - holderWall / 2, y0 + h / 2, 0, holderWall, h, packD - 2 * holderWall);
    var barT = 1.4;
    var k;
    for (k = 1; k < totalCols; k++) {
      var x = -packW / 2 + holderWall + k * pitch;
      geo.addBox('holder', x, y0 + h / 2, 0, barT, h, packD - 2 * holderWall);
    }
    for (k = 1; k < rows; k++) {
      var z = -packD / 2 + holderWall + k * pitch;
      geo.addBox('holder', 0, y0 + h / 2, z, packW - 2 * holderWall, h, barT);
    }
  }

  // Bottom & top holder frames (grid cage around each cell)
  addHolderFrame(packY0, bottomFrameH);
  addHolderFrame(packY0 + cellTop - frameH + 0.6, frameH);

  // ---- Cells, terminals, busbars ----
  for (var gi = 0; gi < plan.groups.length; gi++) {
    var g = plan.groups[gi];
    var pos = mech.group_positions[gi];
    var bx = pos.block_center_x_mm;
    var bz = pos.block_center_z_mm;
    var plusUp = (gi + 1) % 2 === 1;
    for (var pi = 0; pi < g.cells.length; pi++) {
      var c = g.cells[pi];
      var cx = c.cell_x_mm;
      var cz = c.cell_z_mm;
      geo.addCylinder('cell', cx, packY0 + cellY0, cz, cellR, cellLen, 16);
      if (plusUp) {
        geo.addCylinder('cell_pos', cx, packY0 + cellTop - 0.8, cz, 5.0, 1.8, 14);
        geo.addCylinder('cell_neg', cx, packY0 + cellY0 - 0.5, cz, 5.0, 0.5, 14);
      } else {
        geo.addCylinder('cell_pos', cx, packY0 + cellY0 - 0.5, cz, 5.0, 1.8, 14);
        geo.addCylinder('cell_neg', cx, packY0 + cellTop - 0.8, cz, 5.0, 0.5, 14);
      }
    }
    // parallel busbars (stacked layers visualised by busT thickness)
    geo.addBox('busbar', bx, packY0 + topBusY0 + busT / 2, bz, busLenX, busT, busDepth);
    geo.addBox('busbar', bx, packY0 + bottomBusY0 + busT / 2, bz, busLenX, busT, busDepth);
  }

  // ---- Series links between consecutive groups (same-row and row-wrap) ----
  for (var k = 1; k < S; k++) {
    var pA = mech.group_positions[k - 1];
    var pB = mech.group_positions[k];
    var plane = (k % 2 === 1) ? 'top' : 'bottom';
    var ly = packY0 + (plane === 'top' ? (topBusY0 + busT / 2) : (bottomBusY0 + busT / 2));
    var sameRow = pA.layout_row === pB.layout_row;
    var linkItem = null;
    for (var li = 0; li < plan.interconnects.length; li++) {
      if (plan.interconnects[li].id === 'LINK-N' + k) { linkItem = plan.interconnects[li]; break; }
    }
    var linkL = linkItem ? linkItem.length_mm : pitch;
    if (sameRow) {
      var mx = (pA.block_center_x_mm + pB.block_center_x_mm) / 2;
      geo.addBox('link', mx, ly, pA.block_center_z_mm, linkL, busT + 0.25, busDepth);
    } else {
      var mz = (pA.block_center_z_mm + pB.block_center_z_mm) / 2;
      geo.addBox('link', pA.block_center_x_mm, ly, mz, busDepth, busT + 0.25, linkL);
    }
  }

  // ---- BMS, fuse, connector & harness on top ----
  var bmsW = mech.casing.bms_compartment.width_mm;
  var bmsD = mech.casing.bms_compartment.depth_mm;
  var bmsZ = -inner.depth / 2 + 8 + bmsD / 2;
  var bmsY = packY0 + packH + 2.0;
  geo.addBox('bms', 0, bmsY, bmsZ, bmsW, 1.8, bmsD);
  geo.addBox('bms_parts', -bmsW * 0.22, bmsY + 3.5, bmsZ, bmsW * 0.28, 5.2, bmsD * 0.55);
  geo.addBox('bms_parts', bmsW * 0.25, bmsY + 2.5, bmsZ + 2, bmsW * 0.18, 3.2, bmsD * 0.35);
  geo.addBox('bms_parts', bmsW / 2 - 12, bmsY + 2.2, bmsZ - bmsD / 2 + 5, 18, 4.4, 6); // balance connector

  // Fuse near front right + XT90 connector on front wall
  var fuseX = inner.width / 2 - 30;
  var fuseZ = inner.depth / 2 - 26;
  var topDeckY = packY0 + packH + 4.5;
  geo.addBox('fuse', fuseX, topDeckY, fuseZ, 22, 8, 10);
  var connX = inner.width / 2 - 70;
  var connZ = inner.depth / 2 - 6;
  geo.addBox('connector', connX, packY0 + packH + 2, connZ, 30, 16, 10);

  // Main positive lead (red): last group POS busbar -> fuse -> connector
  var lastPos = mech.group_positions[S - 1];
  var lastBusX = lastPos.block_center_x_mm + busLenX / 2;
  geo.addBox('wire_red', (lastBusX + fuseX) / 2, topDeckY + 2.6, (lastPos.block_center_z_mm + fuseZ) / 2, Math.abs(fuseX - lastBusX) + 4, 1.4, 2.4);
  geo.addBox('wire_red', (fuseX + connX) / 2, topDeckY + 2.6, (fuseZ + connZ) / 2, Math.abs(connX - fuseX) + 4, 1.4, 2.4);

  // Main negative lead (black): S1 NEG busbar -> BMS B- side
  var firstPos = mech.group_positions[0];
  var firstBusX = firstPos.block_center_x_mm - busLenX / 2;
  geo.addBox('wire_black', firstBusX - 4, topDeckY + 2.2, (firstPos.block_center_z_mm + bmsZ) / 2, 2.4, 1.4, Math.abs(bmsZ - firstPos.block_center_z_mm) + 12);
  geo.addBox('wire_black', (firstBusX - 4 + (-bmsW / 2 + 8)) / 2, topDeckY + 2.2, bmsZ, Math.abs(-bmsW / 2 + 8 - (firstBusX - 4)) + 2, 1.4, 2.4);

  // Balance harness trunk + branches (purple)
  var trunkX = inner.width / 2 - 5;
  var trunkY = packY0 + packH + 6.5;
  var trunkZ0 = bmsZ, trunkZ1 = rows > 1 ? (mech.group_positions[mech.group_positions.length - 1].block_center_z_mm) : 0;
  geo.addBox('wire_purple', trunkX, trunkY, (trunkZ0 + trunkZ1) / 2, 1.1, 1.1, Math.abs(trunkZ1 - trunkZ0) + 6);
  for (var t = 0; t <= S; t++) {
    var tapX, tapZ, tapY;
    if (t === 0) {
      tapX = firstPos.block_center_x_mm - busLenX / 2 + 2;
      tapZ = firstPos.block_center_z_mm;
      tapY = packY0 + bottomBusY0 + busT + 0.6;
    } else if (t === S) {
      tapX = lastPos.block_center_x_mm + busLenX / 2 - 2;
      tapZ = lastPos.block_center_z_mm;
      tapY = packY0 + ((S % 2 === 1) ? (topBusY0 + busT + 0.6) : (bottomBusY0 + busT + 0.6));
    } else {
      var a = mech.group_positions[t - 1], b = mech.group_positions[t];
      if (a.layout_row === b.layout_row) { tapX = (a.block_center_x_mm + b.block_center_x_mm) / 2; tapZ = a.block_center_z_mm; }
      else { tapX = a.block_center_x_mm; tapZ = (a.block_center_z_mm + b.block_center_z_mm) / 2; }
      tapY = packY0 + ((t % 2 === 1) ? (topBusY0 + busT + 0.6) : (bottomBusY0 + busT + 0.6));
    }
    // vertical riser to trunk height (only above the top deck for clarity)
    geo.addBox('wire_purple', tapX, trunkY, tapZ, 1.0, 1.0, 1.0);
    // horizontal branch to trunk
    geo.addBox('wire_purple', (tapX + trunkX) / 2, trunkY, tapZ, Math.abs(trunkX - tapX) + 1, 0.9, 0.9);
  }

  return geo;
}

function generateGlb(plan) {
  var geo = build3dGeometry(plan);
  var scale = 0.001; // mm -> meters
  var json = {
    asset: { version: '2.0', generator: 'Battery Pack Builder plugin v' + plan.plugin_version + ' (engine ' + plan.engine_version + ')' },
    scene: 0,
    scenes: [{ name: plan.project.name + ' Rev ' + plan.project.revision, nodes: [] }],
    nodes: [],
    meshes: [],
    materials: [],
    accessors: [],
    bufferViews: [],
    buffers: [{ byteLength: 0 }]
  };
  var bin = [];
  function align4() { while (bin.length % 4 !== 0) bin.push(0); }
  function addFloat32ArrayAccessor(values, type, componentType, target) {
    align4();
    var offset = bin.length;
    var b = new ArrayBuffer(4);
    var dv = new DataView(b);
    for (var i = 0; i < values.length; i++) {
      dv.setFloat32(0, values[i], true);
      bin.push(dv.getUint8(0), dv.getUint8(1), dv.getUint8(2), dv.getUint8(3));
    }
    var bv = { buffer: 0, byteOffset: offset, byteLength: values.length * 4, target: target || 34962 };
    json.bufferViews.push(bv);
    return json.bufferViews.length - 1;
  }
  var matIndexByKey = {};
  var matDefs = {};
  for (var mi = 0; mi < GLB_MATERIALS.length; mi++) matDefs[GLB_MATERIALS[mi].key] = GLB_MATERIALS[mi];

  var matKeys = Object.keys(geo.mats).filter(function (k) { return geo.mats[k].indices.length > 0; });
  for (var ki = 0; ki < matKeys.length; ki++) {
    var key = matKeys[ki];
    var mdata = geo.mats[key];
    var def = matDefs[key] || { name: key, color: [0.7, 0.7, 0.7, 1], metallic: 0, rough: 0.6 };
    // positions (scaled) & normals
    var posScaled = new Array(mdata.positions.length);
    for (var p = 0; p < mdata.positions.length; p++) posScaled[p] = mdata.positions[p] * scale;
    // accessors
    var posIdx = json.accessors.length;
    var minMax = [posScaled[0], posScaled[1], posScaled[2], posScaled[0], posScaled[1], posScaled[2]];
    for (p = 3; p < posScaled.length; p += 3) {
      for (var a = 0; a < 3; a++) {
        if (posScaled[p + a] < minMax[a]) minMax[a] = posScaled[p + a];
        if (posScaled[p + a] > minMax[3 + a]) minMax[3 + a] = posScaled[p + a];
      }
    }
    var posBV = addFloat32ArrayAccessor(posScaled, 'VEC3', 5126, 34962);
    json.accessors.push({ bufferView: posBV, componentType: 5126, count: posScaled.length / 3, type: 'VEC3', min: [minMax[0], minMax[1], minMax[2]], max: [minMax[3], minMax[4], minMax[5]] });
    var normBV = addFloat32ArrayAccessor(mdata.normals, 'VEC3', 5126, 34962);
    var normIdx = json.accessors.length;
    json.accessors.push({ bufferView: normBV, componentType: 5126, count: mdata.normals.length / 3, type: 'VEC3' });
    // indices uint16
    align4();
    var idxOffset = bin.length;
    for (var ii = 0; ii < mdata.indices.length; ii++) {
      var val = mdata.indices[ii];
      bin.push(val & 0xFF, (val >>> 8) & 0xFF);
    }
    json.bufferViews.push({ buffer: 0, byteOffset: idxOffset, byteLength: mdata.indices.length * 2, target: 34963 });
    var idxBV = json.bufferViews.length - 1;
    var idxAcc = json.accessors.length;
    json.accessors.push({ bufferView: idxBV, componentType: 5123, count: mdata.indices.length, type: 'SCALAR' });
    // material
    var mat = {
      name: def.name,
      pbrMetallicRoughness: { baseColorFactor: def.color, metallicFactor: def.metallic, roughnessFactor: def.rough },
      doubleSided: true
    };
    if (def.alphaMode) mat.alphaMode = def.alphaMode;
    json.materials.push(mat);
    var matIdx = json.materials.length - 1;
    json.meshes.push({
      name: def.name,
      primitives: [{ attributes: { POSITION: posIdx, NORMAL: normIdx }, indices: idxAcc, material: matIdx }]
    });
    var meshIdx = json.meshes.length - 1;
    json.nodes.push({ name: def.name, mesh: meshIdx });
    json.scenes[0].nodes.push(json.nodes.length - 1);
  }
  align4();
  json.buffers[0].byteLength = bin.length;

  // JSON chunk bytes
  var jsonStr = JSON.stringify(json);
  var jsonBytes = utf8Bytes(jsonStr);
  while (jsonBytes.length % 4 !== 0) jsonBytes.push(0x20);
  var total = 12 + 8 + jsonBytes.length + 8 + bin.length;
  var out = [];
  // header: magic glTF, version 2, length
  out.push(0x67, 0x6C, 0x54, 0x46);
  out.push(2, 0, 0, 0);
  out = out.concat(u32le(total));
  // JSON chunk
  out = out.concat(u32le(jsonBytes.length));
  out.push(0x4A, 0x53, 0x4F, 0x4E); // 'JSON'
  for (var jb = 0; jb < jsonBytes.length; jb++) out.push(jsonBytes[jb]);
  // BIN chunk
  out = out.concat(u32le(bin.length));
  out.push(0x42, 0x49, 0x4E, 0x00); // 'BIN\0'
  for (var bi = 0; bi < bin.length; bi++) out.push(bin[bi]);
  return out;
}

function generateStl(plan) {
  var geo = build3dGeometry(plan);
  var lines = ['solid battery_pack_' + plan.configuration.series + 'S' + plan.configuration.parallel + 'P'];
  var keys = Object.keys(geo.mats);
  for (var ki = 0; ki < keys.length; ki++) {
    var key = keys[ki];
    if (key === 'case') continue; // transparent enclosure walls are not printable geometry
    var mdata = geo.mats[key];
    var P = mdata.positions;
    var I = mdata.indices;
    for (var t = 0; t < I.length; t += 3) {
      var i0 = I[t] * 3, i1 = I[t + 1] * 3, i2 = I[t + 2] * 3;
      var ax = P[i0], ay = P[i0 + 1], az = P[i0 + 2];
      var bx = P[i1], by = P[i1 + 1], bz = P[i1 + 2];
      var cx = P[i2], cy = P[i2 + 1], cz = P[i2 + 2];
      var ux = bx - ax, uy = by - ay, uz = bz - az;
      var vx = cx - ax, vy = cy - ay, vz = cz - az;
      var nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      var len = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
      nx /= len; ny /= len; nz /= len;
      lines.push('  facet normal ' + nx.toFixed(5) + ' ' + ny.toFixed(5) + ' ' + nz.toFixed(5));
      lines.push('    outer loop');
      lines.push('      vertex ' + ax.toFixed(3) + ' ' + ay.toFixed(3) + ' ' + az.toFixed(3));
      lines.push('      vertex ' + bx.toFixed(3) + ' ' + by.toFixed(3) + ' ' + bz.toFixed(3));
      lines.push('      vertex ' + cx.toFixed(3) + ' ' + cy.toFixed(3) + ' ' + cz.toFixed(3));
      lines.push('    endloop');
      lines.push('  endfacet');
    }
  }
  lines.push('endsolid battery_pack');
  return lines.join('\n') + '\n';
}

/* --------------------------------------------------------------------------
 * Printable part meshes + integrity check
 *   Only explicitly constructed closed solids are exported as printable
 *   parts. The assembly visualisation is NOT a printable enclosure.
 * ------------------------------------------------------------------------ */
function emptyMesh() { return { positions: [], indices: [] }; }

function addQuad(mesh, p0, p1, p2, p3, outward) {
  // Orient the quad so its normal points along the requested outward vector.
  var ux = p1[0] - p0[0], uy = p1[1] - p0[1], uz = p1[2] - p0[2];
  var vx = p2[0] - p0[0], vy = p2[1] - p0[1], vz = p2[2] - p0[2];
  var nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
  var pts = [p0, p1, p2, p3];
  if (nx * outward[0] + ny * outward[1] + nz * outward[2] < 0) pts = [p0, p3, p2, p1];
  var base = mesh.positions.length / 3;
  for (var i = 0; i < 4; i++) mesh.positions.push(pts[i][0], pts[i][1], pts[i][2]);
  mesh.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
}

function boxMesh(cx, cy, cz, sx, sy, sz) {
  var m = emptyMesh();
  var hx = sx / 2, hy = sy / 2, hz = sz / 2;
  var x0 = cx - hx, x1 = cx + hx, y0 = cy - hy, y1 = cy + hy, z0 = cz - hz, z1 = cz + hz;
  addQuad(m, [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0]);
  addQuad(m, [x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1], [0, 1, 0]);
  addQuad(m, [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0]);
  addQuad(m, [x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0], [1, 0, 0]);
  addQuad(m, [x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [0, 0, -1]);
  addQuad(m, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1]);
  return m;
}

function trayMesh(outerW, outerD, outerH, wall, floorT) {
  // Closed hollow tray (open top) with outward-facing normals.
  var m = emptyMesh();
  var xo = outerW / 2, zo = outerD / 2, xi = xo - wall, zi = zo - wall;
  addQuad(m, [-xo, 0, -zo], [xo, 0, -zo], [xo, 0, zo], [-xo, 0, zo], [0, -1, 0]);
  addQuad(m, [-xo, 0, -zo], [xo, 0, -zo], [xo, outerH, -zo], [-xo, outerH, -zo], [0, 0, -1]);
  addQuad(m, [-xo, 0, zo], [xo, 0, zo], [xo, outerH, zo], [-xo, outerH, zo], [0, 0, 1]);
  addQuad(m, [-xo, 0, -zo], [-xo, 0, zo], [-xo, outerH, zo], [-xo, outerH, -zo], [-1, 0, 0]);
  addQuad(m, [xo, 0, -zo], [xo, 0, zo], [xo, outerH, zo], [xo, outerH, -zo], [1, 0, 0]);
  // top rim (annulus) at y = outerH, outward +Y: four trapezoids sharing corners
  var O = [[-xo, -zo], [xo, -zo], [xo, zo], [-xo, zo]];
  var Inn = [[-xi, -zi], [xi, -zi], [xi, zi], [-xi, zi]];
  for (var rq = 0; rq < 4; rq++) {
    var q1 = (rq + 1) % 4;
    addQuad(m, [O[rq][0], outerH, O[rq][1]], [O[q1][0], outerH, O[q1][1]], [Inn[q1][0], outerH, Inn[q1][1]], [Inn[rq][0], outerH, Inn[rq][1]], [0, 1, 0]);
  }
  // inner walls (normals point into the cavity)
  addQuad(m, [-xi, floorT, -zi], [xi, floorT, -zi], [xi, outerH, -zi], [-xi, outerH, -zi], [0, 0, 1]);
  addQuad(m, [-xi, floorT, zi], [xi, floorT, zi], [xi, outerH, zi], [-xi, outerH, zi], [0, 0, -1]);
  addQuad(m, [-xi, floorT, -zi], [-xi, floorT, zi], [-xi, outerH, zi], [-xi, outerH, -zi], [1, 0, 0]);
  addQuad(m, [xi, floorT, -zi], [xi, floorT, zi], [xi, outerH, zi], [xi, outerH, -zi], [-1, 0, 0]);
  // cavity floor
  addQuad(m, [-xi, floorT, -zi], [xi, floorT, -zi], [xi, floorT, zi], [-xi, floorT, zi], [0, 1, 0]);
  return m;
}

function meshKey(x, y, z) { return Math.round(x * 1e4) + ',' + Math.round(y * 1e4) + ',' + Math.round(z * 1e4); }

function checkMesh(mesh) {
  var P = mesh.positions, I = mesh.indices;
  var ids = [];
  var map = Object.create(null);
  for (var v = 0; v < P.length / 3; v++) {
    var k = meshKey(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]);
    if (map[k] === undefined) { map[k] = Object.keys(map).length; }
    ids[v] = map[k];
  }
  var edges = Object.create(null);
  var degenerate = 0;
  for (var t = 0; t < I.length; t += 3) {
    var a = ids[I[t]], b = ids[I[t + 1]], c = ids[I[t + 2]];
    if (a === b || b === c || a === c) { degenerate++; continue; }
    var tri = [[a, b], [b, c], [c, a]];
    for (var e = 0; e < 3; e++) {
      var u = tri[e][0], w = tri[e][1];
      var key = u < w ? u + '_' + w : w + '_' + u;
      if (!edges[key]) edges[key] = { fwd: 0, rev: 0 };
      if (u < w) edges[key].fwd++; else edges[key].rev++;
    }
  }
  var boundary = 0, nonManifold = 0, inconsistent = 0;
  for (var ek in edges) {
    var ed = edges[ek];
    var total = ed.fwd + ed.rev;
    if (total === 1) boundary++;
    else if (total > 2) nonManifold++;
    else if (ed.fwd !== 1 || ed.rev !== 1) inconsistent++;
  }
  var vol = 0;
  for (t = 0; t < I.length; t += 3) {
    var i0 = I[t] * 3, i1 = I[t + 1] * 3, i2 = I[t + 2] * 3;
    var ax = P[i0], ay = P[i0 + 1], az = P[i0 + 2];
    var bx = P[i1], by = P[i1 + 1], bz = P[i1 + 2];
    var cx = P[i2], cy = P[i2 + 1], cz = P[i2 + 2];
    vol += (ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx)) / 6;
  }
  return {
    triangles: I.length / 3,
    boundary_edges: boundary,
    non_manifold_edges: nonManifold,
    inconsistent_edges: inconsistent,
    degenerate_triangles: degenerate,
    signed_volume_mm3: Math.round(vol * 100) / 100,
    watertight: boundary === 0 && nonManifold === 0 && inconsistent === 0 && degenerate === 0 && vol > 0
  };
}

function buildPrintableParts(plan) {
  var casing = plan.mechanical.casing;
  var outer = casing.outer_mm;
  var wall = casing.wall_mm;
  var lidT = casing.lid_thickness_mm;
  var bodyH = outer.height - lidT;
  var parts = [];
  var body = trayMesh(outer.width, outer.depth, bodyH, wall, wall);
  parts.push({ name: 'printable-casing-body', label: 'Casing body (hollow tray, open top)', mesh: body, check: checkMesh(body), note: 'Closed solid with ' + wall + ' mm walls/floor; screw bosses, gasket groove and tolerances are NOT modelled.' });
  var lid = boxMesh(0, 0, 0, outer.width, lidT, outer.depth);
  parts.push({ name: 'printable-casing-lid', label: 'Casing lid plate', mesh: lid, check: checkMesh(lid), note: 'Plain plate ' + outer.width + ' x ' + outer.depth + ' x ' + lidT + ' mm; no screw holes, gasket groove or bosses.' });
  return parts;
}

function generatePartStl(part) {
  var lines = ['solid ' + part.name];
  var P = part.mesh.positions, I = part.mesh.indices;
  for (var t = 0; t < I.length; t += 3) {
    var i0 = I[t] * 3, i1 = I[t + 1] * 3, i2 = I[t + 2] * 3;
    var ax = P[i0], ay = P[i0 + 1], az = P[i0 + 2];
    var bx = P[i1], by = P[i1 + 1], bz = P[i1 + 2];
    var cx = P[i2], cy = P[i2 + 1], cz = P[i2 + 2];
    var ux = bx - ax, uy = by - ay, uz = bz - az;
    var vx = cx - ax, vy = cy - ay, vz = cz - az;
    var nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    var len = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
    nx /= len; ny /= len; nz /= len;
    lines.push('  facet normal ' + nx.toFixed(5) + ' ' + ny.toFixed(5) + ' ' + nz.toFixed(5));
    lines.push('    outer loop');
    lines.push('      vertex ' + ax.toFixed(3) + ' ' + ay.toFixed(3) + ' ' + az.toFixed(3));
    lines.push('      vertex ' + bx.toFixed(3) + ' ' + by.toFixed(3) + ' ' + bz.toFixed(3));
    lines.push('      vertex ' + cx.toFixed(3) + ' ' + cy.toFixed(3) + ' ' + cz.toFixed(3));
    lines.push('    endloop');
    lines.push('  endfacet');
  }
  lines.push('endsolid ' + part.name);
  return lines.join('\n') + '\n';
}

/* ---- 70-export.js ---- */
/* ============================================================================
 * 70-export.js — builds the complete file package (all deterministic)
 * ========================================================================== */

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

/* ---- 80-plugin.js ---- */
/* ============================================================================
 * 80-plugin.js — Cindy plugin handler (tool dispatch, notes, fs export)
 * ========================================================================== */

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

/* ---- Node export surface (guarded; inactive in the Cindy sandbox) ---- */
if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    ENGINE_VERSION: ENGINE_VERSION,
    PLUGIN_VERSION: PLUGIN_VERSION,
    CELL_SPECS: CELL_SPECS,
    buildPlan: buildPlan,
    packCellsCompat: packCellsCompat,
    validatePackCompat: validatePackCompat,
    buildCellConnectionRows: buildCellConnectionRows,
    buildWiringModel: buildWiringModel,
    buildMechanicalModel: buildMechanicalModel,
    renderSvg: renderSvg,
    buildLabelSheetHtml: buildLabelSheetHtml,
    buildLabelCsv: buildLabelCsv,
    buildReadme: buildReadme,
    buildIndexHtml: buildIndexHtml,
    generatePdfReport: generatePdfReport,
    generateXlsx: generateXlsx,
    generateGlb: generateGlb,
    generateStl: generateStl,
    buildPackageFiles: buildPackageFiles,
    deterministicNotes: deterministicNotes,
    bytesToBase64: bytesToBase64,
    utf8Bytes: utf8Bytes
  };
}
