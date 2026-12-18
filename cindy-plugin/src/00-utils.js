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

module.exports = { padNum, round1, round2, round3, clampInt, xmlEscape, svgEsc, hexToRgb01, utf8Bytes, bytesToBase64, latin1Bytes, crc32Bytes, u32be, u16le, u32le, fmtNum, toPdfAscii, sanitizeSegment, nowIsoDate, nowIsoStamp }; /* @bundle-strip */
