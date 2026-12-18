const zlib = require('zlib');
const fs = require('fs');
const W = 512, H = 512;

const bg = [11, 15, 25, 255];      // deep navy
const amber = [245, 158, 11, 255]; // battery charge amber
const amberDark = [209, 123, 8, 255];
const cyan = [34, 211, 238, 255];  // fill cyan
const white = [255, 255, 255, 255];

const px = Buffer.alloc(W * H * 4);
let idx = 0;

function fillRect(x0, y0, x1, y1, color) {
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const i = (y * W + x) * 4;
      px[i] = color[0]; px[i+1] = color[1]; px[i+2] = color[2]; px[i+3] = color[3];
    }
  }
}

function strokeRoundRect(x0, y0, x1, y1, r, color, thickness) {
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      let onEdge = false;
      // Top edge
      if (y >= y0 && y < y0 + thickness && x >= x0 + r && x <= x1 - r) onEdge = true;
      // Bottom edge
      if (y > y1 - thickness && y <= y1 && x >= x0 + r && x <= x1 - r) onEdge = true;
      // Left edge
      if (x >= x0 && x < x0 + thickness && y >= y0 + r && y <= y1 - r) onEdge = true;
      // Right edge
      if (x > x1 - thickness && x <= x1 && y >= y0 + r && y <= y1 - r) onEdge = true;
      // Corners
      for (const [cx, cy] of [[x0 + r, y0 + r], [x1 - r, y0 + r], [x0 + r, y1 - r], [x1 - r, y1 - r]]) {
        if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r &&
            (x - cx) ** 2 + (y - cy) ** 2 > (r - thickness) ** 2) {
          // Check if this corner pixel is on the outer ring
          const dx = Math.abs(x - cx), dy = Math.abs(y - cy);
          if (dx >= r - thickness || dy >= r - thickness) onEdge = true;
        }
      }
      if (onEdge) {
        const i = (y * W + x) * 4;
        px[i] = color[0]; px[i+1] = color[1]; px[i+2] = color[2]; px[i+3] = color[3];
      }
    }
  }
}

function fillRoundRect(x0, y0, x1, y1, r, color) {
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      let inside = false;
      if (x >= x0 + r && x <= x1 - r && y >= y0 && y <= y1) inside = true;
      if (y >= y0 + r && y <= y1 - r && (x < x0 + r || x > x1 - r)) inside = true;
      for (const [cx, cy] of [[x0 + r, y0 + r], [x1 - r, y0 + r], [x0 + r, y1 - r], [x1 - r, y1 - r]]) {
        if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r) inside = true;
      }
      if (inside) {
        const i = (y * W + x) * 4;
        px[i] = color[0]; px[i+1] = color[1]; px[i+2] = color[2]; px[i+3] = color[3];
      }
    }
  }
}

// Background: deep navy
fillRect(0, 0, W - 1, H - 1, bg);

// Battery body parameters
const cx = W / 2, cy = H / 2;
const bw = 260, bh = 160;
const bx0 = cx - bw / 2, by0 = cy - bh / 2, bx1 = cx + bw / 2, by1 = cy + bh / 2;
const r = 28; // corner radius

// Terminal (positive nub) on top
const tw = 100, th = 40;
const tx0 = cx - tw / 2, ty0 = by0 - th, tx1 = cx + tw / 2, ty1 = by0;

// Draw battery body fill (dark inside)
fillRoundRect(bx0 + 4, by0 + 4, bx1 - 4, by1 - 4, r - 4, [20, 30, 45, 255]);

// Draw charge level: cyan fill from bottom up to 75%
const fillY = by1 - 8 - Math.floor((bh - 16) * 0.75);
fillRoundRect(bx0 + 6, fillY + 2, bx1 - 6, by1 - 6, r - 6, cyan);

// Draw amber outline
strokeRoundRect(bx0, by0, bx1, by1, r, amber, 6);

// Draw terminal outline
strokeRoundRect(tx0, ty0, tx1, ty1, 6, amber, 4);

// Add a subtle highlight line on top
for (let x = bx0 + 10; x <= bx1 - 10; x++) {
  const i = ((by0 + 10) * W + x) * 4;
  px[i] = 255; px[i+1] = 220; px[i+2] = 180; px[i+3] = 60;
}

// Add "%" symbol overlay in center-right
const pctX = cx + 40, pctY = cy + 10;
for (let dy = -14; dy <= 14; dy++) {
  for (let dx = -6; dx <= 6; dx++) {
    let draw = false;
    // Percent sign: two circles with diagonal line
    if ((dx*dx + dy*dy) <= 49 && Math.abs(dx) + Math.abs(dy) > 8) draw = true; // circle ring
    if (Math.abs(dx + dy) <= 2 && Math.abs(dx) <= 4 && Math.abs(dy) <= 4) draw = true; // diagonal
    if (draw) {
      const x = pctX + dx, y = pctY + dy;
      if (x >= 0 && x < W && y >= 0 && y < H) {
        const i = (y * W + x) * 4;
        px[i] = amber[0]; px[i+1] = amber[1]; px[i+2] = amber[2]; px[i+3] = 200;
      }
    }
  }
}

let filtered = Buffer.alloc(H * (1 + W * 4));
let fi = 0;
for (let y = 0; y < H; y++) {
  filtered[fi++] = 0;
  px.copy(filtered, fi, y * W * 4, (y + 1) * W * 4);
  fi += W * 4;
}
const compressed = zlib.deflateSync(filtered, { level: 6 });

function crc32buf(buf) {
  let crc = 0xFFFFFFFF;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (0xEDB88320 & (-(crc & 1)));
    }
  }
  return (crc ^ 0xFFFFFFFF) >>> 0;
}

function chunk(ctype, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length, 0);
  const ctypeBuf = Buffer.from(ctype);
  const all = Buffer.concat([ctypeBuf, data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32buf(all), 0);
  return Buffer.concat([len, ctypeBuf, data, crc]);
}

function ihdr() {
  const b = Buffer.alloc(13);
  b.writeUInt32BE(W, 0); b.writeUInt32BE(H, 4);
  b[8] = 8; b[9] = 6; b[10] = 0; b[11] = 0; b[12] = 0;
  return b;
}

let png = Buffer.from('\x89PNG\r\n\x1a\n', 'latin1');
png = Buffer.concat([png, chunk('IHDR', ihdr())]);
png = Buffer.concat([png, chunk('IDAT', compressed)]);
png = Buffer.concat([png, chunk('IEND', Buffer.alloc(0))]);
fs.writeFileSync('assets/icon.png', png);
console.log('Icon written:', png.length, 'bytes');
