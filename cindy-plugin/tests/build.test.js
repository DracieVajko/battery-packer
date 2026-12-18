const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { build } = require('../build.cjs');

const result = build();
assert.ok(result.files.length >= 9);
assert.ok(result.chars > 10000);
const main = fs.readFileSync(path.join(__dirname, '..', 'main.js'), 'utf8');
assert.ok(main.includes('function buildPlan'));
assert.ok(!main.includes('@bundle-strip'));
assert.ok(!/^const \{[^}]*\} = require\(/m.test(main));
const E = require('../main.js');
assert.equal(typeof E.buildPlan, 'function');
assert.equal(E.ENGINE_VERSION, '2.3.0');
console.log('build tests passed');
