/* ============================================================================
 * 30-svg.js — SVG renderer for shape models + HTML outputs
 * ========================================================================== */
const { round2, xmlEscape, svgEsc } = require('./00-utils.js'); /* @bundle-strip */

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

module.exports = { renderShapeSvg, renderSvg }; /* @bundle-strip */
