const assert = require('node:assert/strict');
const S = require('../src/05-schedule.js');
const E = require('../src/10-engine.js');

const spec = { label: '21700 Li-ion', diameter_mm: 21.2, length_mm: 70.5, pitch_mm: 22.5, holder_wall_mm: 1, holder_height_mm: 74, nominal_v: 3.6, max_v: 4.2, min_v: 2.5, recommended_cutoff_v: 3, weight_g: 70, typical_current_a: 8 };
const mech = S.computeMechanical(13, 3, spec);
assert.equal(mech.pack_dimensions_mm.width, 137);
assert.equal(mech.pack_dimensions_mm.depth, 159.5);
assert.equal(mech.grid_cols, 2);
assert.equal(mech.grid_rows, 7);
assert.equal(mech.group_positions.length, 13);
assert.ok(Math.abs(mech.casing.outer_mm.width - (mech.pack_dimensions_mm.width + 2 * mech.casing.padding_side_mm + 2 * mech.casing.wall_mm)) < 0.2);

const plan = E.buildPlan({ target_voltage: 48, cell_count: 50, cell_capacity_mah: 5000 });
const conns = S.buildCellConnectionRows(plan);
assert.equal(conns.length, 39);
assert.equal(conns[0].cell_id, 'C001');
assert.deepEqual(conns[0].parallel_connected_to, ['C002', 'C003']);
assert.equal(conns[0].series_out_link, 'LINK-N1');
const bom = S.computeBom(plan);
assert.ok(bom.length >= 12);
const cellsItem = bom.find(x => x.ref === 'CELL');
assert.equal(cellsItem.qty, 39);
const nickelItem = bom.find(x => x.ref === 'NKL');
assert.ok(nickelItem.qty > 0);
console.log('05-schedule tests passed');
