/* Regression tests: incomplete custom cell profiles and wiring pages.
 * Each case fails on plugin 2.3.2. */
const assert = require('assert');
const E = require('../src/10-engine.js');
const D = require('../src/20-diagrams.js');
const X = require('../src/70-export.js');
const { classifyError } = require('../src/80-plugin.js');

const full = {
  label: '4680 test cell', diameter_mm: 46, length_mm: 80,
  nominal_v: 3.7, max_v: 4.2, min_v: 2.5, max_continuous_a: 60
};
const base = { series_count: 4, cell_count: 8, cell_capacity_mah: 5000 };
const plan = (extra) => E.buildPlan(Object.assign({}, base, extra));

// --- 1) a non-21700 cell never inherits 21700 size, voltage or current silently ---
for (const cell_profile of [{}, { label: '4680 cell' }, { nominal_v: 3.2 }]) {
  assert.throws(() => plan({ cell_model: '4680', cell_profile }), /Missing required cell_profile/);
}
for (const field of ['diameter_mm', 'length_mm', 'nominal_v', 'max_v', 'min_v', 'max_continuous_a']) {
  const partial = Object.assign({}, full);
  delete partial[field];
  let err = null;
  try { plan({ cell_model: 'custom', cell_profile: partial }); } catch (e) { err = e; }
  assert.ok(err && err.message.includes(field), 'missing ' + field + ' must be named');
  assert.equal(classifyError(err), 'INVALID_INPUT');
}

// --- 2) optional values are derived from the cell itself and reported as assumed ---
const big = plan({ cell_model: 'custom', cell_profile: full });
assert.ok(big.cellSpec.pitch_mm > 46, 'pitch follows the diameter');
assert.ok(big.cellSpec.holder_height_mm > 80, 'holder follows the length');
assert.ok(big.cellSpec.weight_g > 250 && big.cellSpec.weight_g < 450, 'weight scales with volume');
assert.ok(big.cellSpec.assumed_fields.includes('pitch_mm'));
assert.ok(!big.cellSpec.assumed_fields.includes('diameter_mm'));
assert.ok(big.warnings.some(w => w.startsWith('CELL PROFILE:') && w.includes('pitch_mm')));

// --- 3) a partial profile on the default 21700 names what is still generic ---
const part = plan({ cell_profile: { label: 'Cell X', max_continuous_a: 5 } });
assert.match(part.cellSpec.profile_source, /user-provided cell_profile/);
assert.match(part.cellSpec.profile_source, /max_v/);
assert.ok(part.warnings.some(w => w.startsWith('CELL PROFILE:') && w.includes('max_v')));
const wide = plan({ cell_profile: { diameter_mm: 26, length_mm: 65 } });
assert.ok(wide.cellSpec.pitch_mm > 26, 'pitch is never smaller than an overridden diameter');

// --- 4) impossible geometry and voltages are refused ---
assert.throws(() => plan({ cell_model: 'custom', cell_profile: Object.assign({}, full, { pitch_mm: 40 }) }), /pitch_mm must be/);
assert.throws(() => plan({ cell_model: 'custom', cell_profile: Object.assign({}, full, { holder_height_mm: 70 }) }), /holder_height_mm must be/);
assert.throws(() => plan({ cell_model: 'custom', cell_profile: Object.assign({}, full, { nominal_v: 9 }) }), /nominal_v must be/);

// --- 5) outputs of a custom cell do not call it a 21700 ---
for (const f of X.buildPackageFiles(big).files) {
  const text = typeof f.content === 'string' ? f.content : Buffer.from(f.content).toString('latin1');
  assert.ok(!text.includes('21700'), f.name + ' mentions 21700 for a custom cell');
}

// --- 6) every balance tag is drawn exactly once across the wiring pages ---
for (const [s, p] of [[13, 3], [20, 6], [32, 10], [60, 4]]) {
  const x = E.buildPlan({ series_count: s, cell_count: s * p, cell_capacity_mah: 5000 });
  const rows = x.mechanical.grid_rows;
  for (const per of [1, 2, 3, rows]) {
    const tags = [];
    let crossings = 0, markers = 0;
    for (let k = 1; k < s; k++) {
      const a = x.mechanical.group_positions[k - 1].layout_row - 1, b = x.mechanical.group_positions[k].layout_row - 1;
      if (Math.floor(a / per) !== Math.floor(b / per)) crossings++;
    }
    for (let r = 0; r < rows; r += per) {
      const m = D.buildWiringModel(x, { rowStart: r, rowEnd: Math.min(rows, r + per), rowsPerPage: per });
      for (const sh of m.shapes) {
        if (sh.type !== 'text') continue;
        if (/^B\d+$/.test(sh.text)) tags.push(sh.text);
        if (/→ page \d+/.test(sh.text)) {
          markers++;
          assert.ok(sh.y > 0 && sh.y < m.height && sh.x > 0 && sh.x < m.width, 'marker inside the page');
        }
        assert.ok(!sh.text.includes('str.'), 'no Slovak label in the English diagram');
      }
    }
    assert.equal(tags.length, s + 1, s + 'S' + p + 'P, ' + per + ' rows per page: one tag per balance pin');
    assert.equal(new Set(tags).size, s + 1);
    assert.equal(markers, 2 * crossings, 'a crossing is marked on its two pages only');
  }
}

// --- 7) placeholders that ran out of standard sizes say so ---
const huge = E.buildPlan({ series_count: 4, cell_count: 160, cell_capacity_mah: 5000 });
assert.ok(huge.warnings.some(w => w.startsWith('PLACEHOLDER LIMIT:')));
assert.ok(!big.warnings.some(w => w.startsWith('PLACEHOLDER LIMIT:')) === (big.bms.fuse_rating_a >= big.bms.continuous_discharge_a * 1.25));

console.log('custom-cell-wiring tests passed');
