const assert = require('node:assert/strict');
const E = require('../src/10-engine.js');
const D = require('../src/20-diagrams.js');
const P = require('../src/40-pdf.js');

const plan = E.buildPlan({ target_voltage: 48, cell_count: 50, cell_capacity_mah: 5000 });
const pdf = P.generatePdfReport(plan, D.buildWiringModel(plan), D.buildMechanicalModel(plan));
assert.ok(pdf.startsWith('%PDF-1.4'));
assert.ok(pdf.trim().endsWith('%%EOF'));
assert.ok(pdf.includes('/Type /Catalog'));
const pos = pdf.lastIndexOf('startxref');
const off = parseInt(pdf.slice(pos + 9).trim().split(/\s/)[0], 10);
assert.equal(pdf.slice(off, off + 4), 'xref');
const xref = pdf.slice(off, pdf.indexOf('trailer', off));
const lines = xref.split('\n').slice(2).filter(l => /^\d{10} \d{5} n/.test(l));
assert.ok(lines.length > 10);
for (const l of lines) {
  const o = parseInt(l.slice(0, 10), 10);
  assert.ok(/\d+ 0 obj/.test(pdf.slice(o, o + 20)), 'bad xref offset ' + o);
}
assert.ok((pdf.match(/\/Type \/Page[^s]/g) || []).length >= 10);
assert.equal((pdf.match(/\?/g) || []).length, 0, 'no unmapped characters in the PDF');
assert.ok(P.pdfTextWidth('Hello', 'F1', 10) > 0);
assert.ok(P.wrapLines('one two three', 'F1', 10, 40).length >= 2);
console.log('40-pdf tests passed');
