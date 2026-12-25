/* The wiring diagram must never draw two different nets touching each other:
 * a crossing reads as a short circuit. Works on the drawn conductors only. */
const assert = require('assert');
const E = require('../src/10-engine.js');
const D = require('../src/20-diagrams.js');
const P = D.PALETTE;

/** Conductors as thin boxes: busbars, link bars, routed links, PACK+/PACK- leads. */
function conductors(model) {
  const out = [];
  for (const s of model.shapes) {
    if (s.type === 'rect' && s.fill === P.amberHi && s.h === 8) out.push([s.x, s.y, s.x + s.w, s.y + s.h]);
    if (s.type === 'poly' && [P.amberHi, P.red, P.green].includes(s.stroke) && s.sw >= 5) {
      const boxes = [];
      for (let i = 1; i < s.points.length; i++) {
        const [a, b] = [s.points[i - 1], s.points[i]], h = s.sw / 2;
        boxes.push([Math.min(a[0], b[0]) - h, Math.min(a[1], b[1]) - h, Math.max(a[0], b[0]) + h, Math.max(a[1], b[1]) + h]);
      }
      out.push(boxes);
    }
  }
  return out.map(c => (Array.isArray(c[0]) ? c : [c]));
}
const touch = (a, b) => a.some(p => b.some(q => p[0] <= q[2] && q[0] <= p[2] && p[1] <= q[3] && q[1] <= p[3]));

/** Connected copper islands on one page; each must hold a single net, so there are at least as many as nets shown. */
function islands(model) {
  const c = conductors(model), root = c.map((_, i) => i);
  const find = i => (root[i] === i ? i : (root[i] = find(root[i])));
  for (let i = 0; i < c.length; i++) for (let j = 0; j < i; j++) if (touch(c[i], c[j])) root[find(i)] = find(j);
  return new Set(c.map((_, i) => find(i))).size;
}

const bad = [];
for (let s = 1; s <= 32; s++) {
  for (const p of [1, 2, 3, 6]) {
    for (const layout_cols of [undefined, 1, 2, 3, 4, s]) {
      if (layout_cols > s) continue;
      const plan = E.buildPlan({ series_count: s, cell_count: s * p, cell_capacity_mah: 5000, layout_cols });
      const rows = plan.mechanical.grid_rows;
      for (const per of new Set([rows, 3])) {
        for (let r = 0; r < rows; r += per) {
          const end = Math.min(rows, r + per);
          const m = D.buildWiringModel(plan, { rowStart: r, rowEnd: end, rowsPerPage: per });
          const nets = new Set();
          m.layout.filter(l => l.visible).forEach(l => { nets.add(l.group - 1); nets.add(l.group); });
          if (islands(m) !== nets.size) bad.push(`${s}S${p}P cols=${plan.mechanical.grid_cols} rows ${r + 1}-${end}: ${islands(m)} islands for ${nets.size} nets`);
        }
      }
    }
  }
}
assert.equal(bad.length, 0, bad.length + ' page(s) short or split a net, e.g.\n' + bad.slice(0, 6).join('\n'));
console.log('wiring-crossings tests passed');
