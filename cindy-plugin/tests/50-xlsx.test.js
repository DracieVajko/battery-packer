const assert = require('node:assert/strict');
const E = require('../src/10-engine.js');
const X = require('../src/50-xlsx.js');

const plan = E.buildPlan({ target_voltage: 48, cell_count: 50, cell_capacity_mah: 5000 });
const bytes = X.generateXlsx(plan);
assert.ok(bytes.length > 1000);
assert.equal(bytes[0], 0x50);
assert.equal(bytes[1], 0x4b);
let off = 0;
const names = [];
while (off + 4 <= bytes.length && bytes[off] === 0x50 && bytes[off + 1] === 0x4b && bytes[off + 2] === 3 && bytes[off + 3] === 4) {
  const nameLen = bytes[off + 26] | (bytes[off + 27] << 8);
  const extraLen = bytes[off + 28] | (bytes[off + 29] << 8);
  const size = (bytes[off + 18] | (bytes[off + 19] << 8) | (bytes[off + 20] << 16) | (bytes[off + 21] << 24)) >>> 0;
  let name = '';
  for (let i = 0; i < nameLen; i++) name += String.fromCharCode(bytes[off + 30 + i]);
  names.push(name);
  off += 30 + nameLen + extraLen + size;
}
assert.ok(names.includes('[Content_Types].xml'));
assert.ok(names.includes('xl/workbook.xml'));
assert.equal(names.filter(n => /^xl\/worksheets\/sheet\d+\.xml$/.test(n)).length, 10);
assert.equal(X.xlsxColName(0), 'A');
assert.equal(X.xlsxColName(26), 'AA');
console.log('50-xlsx tests passed');
