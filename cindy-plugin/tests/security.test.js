const assert = require('node:assert/strict');
const E = require('../src/10-engine.js');
const D = require('../src/20-diagrams.js');
const S = require('../src/30-svg.js');
const H = require('../src/35-html.js');
const X = require('../src/70-export.js');
const U = require('../src/00-utils.js');

// 1) CSV formula injection is neutralised.
assert.equal(X.csvField('=1+1'), "'=1+1");
assert.equal(X.csvField('+SUM(A1:A2)'), "'+SUM(A1:A2)");
assert.equal(X.csvField('@cmd'), "'@cmd");
assert.equal(X.csvField('-2+3'), "'-2+3");
assert.equal(X.csvField('normal text'), 'normal text');
assert.equal(X.csvField('a,b'), '"a,b"');

// 2) Malicious cell IDs / project names are escaped in generated HTML and CSV.
const malicious = '<img src=x onerror=alert(1)>';
const plan = E.buildPlan({
  project_name: '<script>alert(1)</script>',
  series_count: 2,
  max_cell_difference_mah: 100,
  max_pack_difference_mah: 1000,
  cells: [
    { id: malicious, capacity_mah: 5000 },
    { id: '=HYPERLINK("http://evil")', capacity_mah: 5000 },
    { id: 'C003', capacity_mah: 5000 },
    { id: 'C004', capacity_mah: 5000 }
  ]
});
const wiringSvg = S.renderSvg(D.buildWiringModel(plan));
const mechSvg = S.renderSvg(D.buildMechanicalModel(plan));
const index = H.buildIndexHtml(plan, [{ name: 'a.html', bytes: 1 }], wiringSvg, mechSvg);
assert.ok(!index.includes('<img src=x onerror='));
assert.ok(index.includes('&lt;img src=x onerror='));
assert.ok(!index.includes('<script>alert(1)</script>'));
assert.ok(index.includes('rel="noopener noreferrer"'));
const labels = H.buildLabelSheetHtml(plan);
assert.ok(!labels.includes('<script>alert(1)</script>'));
const csv = X.buildLabelCsv(plan);
assert.ok(!/(^|,)"?=/.test(csv.split('\r\n').slice(1).join('\r\n')));
assert.ok(csv.includes("'=HYPERLINK"));

// 3) Prototype-like IDs do not collide with normal object keys.
const p2 = E.buildPlan({
  series_count: 2,
  max_cell_difference_mah: 100,
  max_pack_difference_mah: 1000,
  cells: [
    { id: '__proto__', capacity_mah: 5000 },
    { id: 'constructor', capacity_mah: 5000 },
    { id: 'toString', capacity_mah: 5000 },
    { id: 'C004', capacity_mah: 5000 }
  ]
});
assert.equal(p2.usedCells.length + p2.discardedCells.length, 4);
assert.equal(new Set(p2.usedCells.map(c => c.id)).size, p2.usedCells.length);
assert.ok(p2.usedCells.every(c => typeof c.id === 'string' && c.id.length > 0));

// 4) Control characters are stripped from cell IDs.
const p3 = E.buildPlan({ series_count: 1, max_cell_difference_mah: 100, max_pack_difference_mah: 1000, cells: [{ id: 'C\u00001\n', capacity_mah: 5000 }] });
assert.equal(p3.usedCells[0].id, 'C1');

// 5) Output subdirectory sanitisation blocks path traversal and separator injection.
assert.equal(U.sanitizeSegment('../../evil', 'x'), 'evil');
assert.equal(U.sanitizeSegment('a/b\\c', 'x'), 'a-b-c');
assert.ok(!U.sanitizeSegment('..', 'x').includes('/'));
assert.ok(!U.sanitizeSegment('..', 'x').includes('\\'));

console.log('security regression tests passed');
