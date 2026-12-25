/* ============================================================================
 * 40-pdf.js — minimal PDF 1.4 writer + engineering report generator
 *   Pure JS, no dependencies, ASCII output (base-14 fonts)
 * ========================================================================== */
const { padNum, hexToRgb01, toPdfAscii } = require('./00-utils.js'); /* @bundle-strip */
const { WIRING_PAGE, buildWiringModel } = require('./20-diagrams.js'); /* @bundle-strip */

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

module.exports = { PDF_HELV_W, pdfTextWidth, PdfDoc, pdfEsc, pdfFillStr, pdfRenderModel, wrapLines, generatePdfReport }; /* @bundle-strip */
