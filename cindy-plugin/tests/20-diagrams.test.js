const assert = require('node:assert/strict');
const E = require('../src/10-engine.js');
const D = require('../src/20-diagrams.js');

const plan = E.buildPlan({ target_voltage: 72, cell_count: 80, cell_capacity_mah: 5000, cell_internal_resistance_mohm: 12 });
const wiring = D.buildWiringModel(plan);
assert.ok(wiring.width > 500 && wiring.height > 400);
const texts = wiring.shapes.filter(s => s.type === 'text').map(s => s.text);
assert.ok(texts.includes('B0'));
assert.ok(texts.includes('B20'));
assert.ok(texts.some(t => t.includes('Wiring Diagram')));
const links = wiring.shapes.filter(s => s.type === 'poly' && s.stroke === D.PALETTE.amberHi);
assert.ok(links.length > 0, 'vertical row-wrap series links must be polylines');
for (const l of links) {
  assert.equal(l.points.length, 4);
  assert.equal(l.points[1][0], l.points[2][0]);
}
const mech = D.buildMechanicalModel(plan);
assert.ok(mech.width > 300 && mech.height > 500);
assert.ok(mech.shapes.some(s => s.type === 'text' && String(s.text).includes('TOP VIEW')));
const rect = D.mkRect(1, 2, 3, 4, { fill: '#000' });
assert.equal(rect.type, 'rect');
assert.equal(D.mkCircle(1, 2, 3).r, 3);
console.log('20-diagrams tests passed');
