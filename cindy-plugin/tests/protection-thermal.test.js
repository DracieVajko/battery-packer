const assert = require('node:assert/strict');
const E = require('../src/10-engine.js');
const X = require('../src/70-export.js');

const base = { target_voltage: 48, cell_count: 50, cell_capacity_mah: 5000 };

// Without component data everything is unverifiable, never "pass"
const p0 = E.buildPlan(base);
assert.equal(p0.protection_coordination.status, 'PARTIAL');
const p0by = Object.fromEntries(p0.protection_coordination.checks.map(c => [c.id, c]));
assert.equal(p0by['CELL-SHARING'].status, 'pass', 'equal IR -> equal sharing within cell limit');
assert.ok(p0.protection_coordination.checks.filter(c => c.id !== 'CELL-SHARING').every(c => c.status === 'unverifiable'));
assert.ok(p0.warnings.some(w => w.includes('PROTECTION COORDINATION')));
assert.ok(p0.warnings.some(w => w.includes('THERMAL: first-order')));
assert.ok(p0.thermal_estimate.status.includes('FIRST-ORDER'));
assert.ok(p0.thermal_estimate.heat_generation_w > 0);
assert.ok(p0.thermal_estimate.steady_state_delta_k > 0);
assert.ok(p0.thermal_estimate.assumptions.some(a => a.includes('no thermal runaway')));

// Supplied component data is checked; a bad BMS fails
const bad = E.buildPlan(Object.assign({}, base, {
  bms_profile: { label: 'Weak BMS', max_continuous_a: 10, max_voltage_v: 40, min_voltage_v: 20, series_supported: 10 }
}));
assert.equal(bad.protection_coordination.status, 'FAIL');
const byId = Object.fromEntries(bad.protection_coordination.checks.map(c => [c.id, c]));
assert.equal(byId['BMS-CONT'].status, 'fail');
assert.equal(byId['BMS-VMAX'].status, 'fail');
assert.equal(byId['BMS-SERIES'].status, 'fail');
assert.ok(bad.warnings.some(w => w.includes('check(s) FAILED')));

// A matching component set passes the checks it can evaluate
const good = E.buildPlan(Object.assign({}, base, {
  bms_profile: { max_continuous_a: 30, max_charge_a: 10, min_voltage_v: 30, max_voltage_v: 60, series_supported: 13 },
  fuse_profile: { rating_a: 40, voltage_rating_v: 80, interrupt_rating_a: 1000 },
  wire_profile: { ampacity_a: 50, cross_section_mm2: 4 },
  connector_profile: { rating_a: 40, rating_v: 80 },
  prospective_short_circuit_a: 800
}));
const gid = Object.fromEntries(good.protection_coordination.checks.map(c => [c.id, c]));
assert.equal(gid['BMS-CONT'].status, 'pass');
assert.equal(gid['BMS-VMAX'].status, 'pass');
assert.equal(gid['BMS-SERIES'].status, 'pass');
assert.equal(gid['FUSE-BMS'].status, 'pass');
assert.equal(gid['FUSE-INTERRUPT'].status, 'pass');
assert.equal(gid['FUSE-WIRE'].status, 'pass');
assert.equal(gid['WIRE-LOAD'].status, 'pass');
assert.equal(gid['CONN-LOAD'].status, 'pass');
assert.equal(good.protection_coordination.status, 'PARTIAL');
assert.equal(gid['CELL-SHARING'].status, 'pass');

// Fuse interrupting capacity too low -> fail
const badFuse = E.buildPlan(Object.assign({}, base, {
  fuse_profile: { rating_a: 40, interrupt_rating_a: 100 }, prospective_short_circuit_a: 800
}));
assert.equal(Object.fromEntries(badFuse.protection_coordination.checks.map(c => [c.id, c]))['FUSE-INTERRUPT'].status, 'fail');

// Thermal inputs are honoured and validated
const hot = E.buildPlan(Object.assign({}, base, {
  thermal: { current_a: 60, effective_resistance_mohm: 100, cooling_coefficient_w_per_m2k: 3, ambient_c: 30 }
}));
assert.equal(hot.thermal_estimate.current_a, 60);
assert.ok(hot.thermal_estimate.steady_state_delta_k > 30);
assert.ok(hot.warnings.some(w => w.includes('estimated rise')));
assert.throws(() => E.buildPlan(Object.assign({}, base, { thermal: { cooling_coefficient_w_per_m2k: 0 } })), /cooling_coefficient/);
assert.throws(() => E.buildPlan(Object.assign({}, base, { bms_profile: { max_continuous_a: -5 } })), /bms_profile\.max_continuous_a/);

// Exports carry the new sections
const pkg = X.buildPackageFiles(good);
const html = pkg.files.find(f => f.name === 'index.html').content;
assert.ok(html.includes('Protection coordination'));
assert.ok(html.includes('First-order thermal estimate'));
assert.ok(html.includes('BMS-CONT'));
const pdf = pkg.files.find(f => f.name === 'battery-pack-report.pdf').content;
assert.ok(pdf.includes('Protection coordination'));
assert.ok(pdf.includes('First-order thermal estimate'));
assert.ok(!pdf.includes('??'));

// Current sharing: IR imbalance loads the low-IR cells harder
const uneven = [];
for (let i = 0; i < 9; i++) uneven.push({ id: 'U' + (i + 1), capacity_mah: 5000, internal_resistance_mohm: [8, 12, 20][i % 3] });
const pu = E.buildPlan({ series_count: 3, cells: uneven, discharge_current_a: 24 });
const cs = pu.current_sharing;
assert.equal(cs.discharge_current_a, 24);
assert.equal(cs.pack_equivalent_ir_mohm, pu.configuration.pack_ir_mohm);
assert.ok(Math.abs(cs.pack_voltage_sag_v - Math.round(24 * pu.configuration.pack_ir_mohm / 10) / 100) < 0.02, 'sag = I x pack IR');
assert.ok(cs.worst_cell.internal_resistance_mohm <= 8);
assert.ok(cs.per_cell_current.max_a > cs.per_cell_current.mean_a);
assert.ok(cs.per_cell_current.min_a < cs.per_cell_current.mean_a);
assert.equal(cs.cells.length, 9);
assert.ok(cs.assumptions.some(a => a.includes('open-circuit voltage')));
assert.ok(cs.status.includes('FIRST-ORDER'));
// Equal IR -> every cell carries I/P
const pe = E.buildPlan({ series_count: 3, cell_count: 9, cell_capacity_mah: 5000, discharge_current_a: 24 });
assert.equal(pe.current_sharing.per_cell_current.max_a, 8);
assert.equal(pe.current_sharing.per_cell_current.min_a, 8);
assert.equal(pe.current_sharing.cells_over_limit, 0);
// Over the cell limit -> fail + warning
const po = E.buildPlan({ series_count: 3, cell_count: 9, cell_capacity_mah: 5000, discharge_current_a: 60 });
assert.ok(po.current_sharing.cells_over_limit > 0);
assert.equal(Object.fromEntries(po.protection_coordination.checks.map(c => [c.id, c]))['CELL-SHARING'].status, 'fail');
assert.ok(po.warnings.some(w => w.includes('CURRENT SHARING')));
assert.throws(() => E.buildPlan(Object.assign({}, base, { discharge_current_a: 0 })), /discharge_current_a/);
// Exports carry the current-sharing section
const pkgShare = X.buildPackageFiles(po);
assert.ok(pkgShare.files.find(f => f.name === 'index.html').content.includes('Current sharing'));
assert.ok(pkgShare.files.find(f => f.name === 'battery-pack-report.pdf').content.includes('Current sharing'));

// IR balancing: deterministic, capacity-constrained, never worse than before
const irCells = [];
for (let i = 0; i < 12; i++) irCells.push({ id: 'X' + (i + 1), capacity_mah: 5000, internal_resistance_mohm: [30, 20, 12, 8][i % 4] });
const pir = E.buildPlan({ series_count: 4, cells: irCells, max_cell_difference_mah: 5000, max_pack_difference_mah: 50000 });
assert.ok(pir.ir_balancing.max_group_ir_after_mohm <= pir.ir_balancing.max_group_ir_before_mohm);
assert.equal(pir.ir_balancing.applied, true);
assert.ok(pir.groups.every(g => g.cells.length === 3));
assert.ok(pir.groups.every(g => g.delta_mah <= 5000));
const pir2 = E.buildPlan({ series_count: 4, cells: irCells, max_cell_difference_mah: 5000, max_pack_difference_mah: 50000 });
assert.deepEqual(pir2.groups.map(g => g.cells.map(c => c.id)), pir.groups.map(g => g.cells.map(c => c.id)));
assert.match(pir.model_fidelity.grouping, /IR-balancing swaps|no IR-balancing swap/);

console.log('protection-thermal tests passed');
