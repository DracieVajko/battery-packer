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

module.exports = { PALETTE, mkRect, mkLine, mkCircle, mkText, mkPoly, WIRING_PAGE, buildWiringModel, buildMechanicalModel }; /* @bundle-strip */
