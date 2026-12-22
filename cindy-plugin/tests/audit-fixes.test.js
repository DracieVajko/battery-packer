const assert = require('node:assert/strict');
const E = require('../src/10-engine.js');
const D = require('../src/20-diagrams.js');
const P = require('../src/40-pdf.js');
const G = require('../src/60-glb.js');
const X = require('../src/70-export.js');

// 1) Uniform SxP topology: adversarial capacities must never create uneven groups
const adversarial = [9000, 9000, 2000, 2000, 2000, 2000, 2000, 2000, 2000];
const pAdv = E.buildPlan({ series_count: 3, capacities: adversarial, max_cell_difference_mah: 50000, max_pack_difference_mah: 50000 });
assert.equal(pAdv.groups.length, 3);
for (const g of pAdv.groups) assert.equal(g.cells.length, 3, 'uniform 3P group required');
assert.equal(pAdv.configuration.cells_used, 9);
assert.equal(pAdv.usedCells.length + pAdv.discardedCells.length, adversarial.length);
const uniqueIds = new Set(pAdv.usedCells.map(c => c.id));
assert.equal(uniqueIds.size, pAdv.usedCells.length, 'no cell may appear twice');

// Uneven leftovers must become spares, never a short parallel group
const pSpare = E.buildPlan({ series_count: 3, cell_count: 10, cell_capacity_mah: 5000 });
assert.equal(pSpare.configuration.parallel, 3);
assert.equal(pSpare.groups.length, 3);
for (const g of pSpare.groups) assert.equal(g.cells.length, 3);
assert.equal(pSpare.configuration.cells_used, 9);
assert.equal(pSpare.configuration.cells_spare, 1);
assert.equal(pSpare.usedCells.length + pSpare.discardedCells.length, 10);

// Legacy packer also produces uniform groups
const legacy = E.packCellsCompat(3, [9000, 9000, 2000, 2000, 2000, 2000, 2000, 2000, 2000], 50000, 50000);
assert.equal(legacy.valid, true);
assert.equal(legacy.packs.length, 3);
for (const pk of legacy.packs) assert.equal(pk.cells.length, 3);


// Exact audit reproduction 1: 2S input with permissive limits must stay 2S3P uniform
const pRepro1 = E.buildPlan({
  series_count: 2,
  cells: [7000, 7000, 3000, 3000, 3000, 3000].map((capacity_mah, i) => ({ id: 'c' + i, capacity_mah, internal_resistance_mohm: 10 })),
  max_cell_difference_mah: 10000,
  max_pack_difference_mah: 100000,
  capacity_target: 10000
});
assert.equal(pRepro1.configuration.series, 2);
assert.equal(pRepro1.configuration.parallel, 3);
assert.deepEqual(pRepro1.groups.map(g => g.cells.length), [3, 3]);
assert.equal(pRepro1.configuration.cells_used, 6);
assert.equal(pRepro1.configuration.cells_spare, 0);
assert.equal(pRepro1.configuration.max_continuous_a, 24);
assert.equal(pRepro1.bms.cell_current_budget_a, 24);
// Exact audit reproduction 2: 3S input must not become [1,1,5]
const pRepro2 = E.buildPlan({
  series_count: 3,
  capacities: [9000, 9000, 2000, 2000, 2000, 2000, 2000, 2000, 2000],
  max_cell_difference_mah: 10000,
  max_pack_difference_mah: 100000
});
assert.equal(pRepro2.configuration.series, 3);
assert.equal(pRepro2.configuration.parallel, 3);
assert.deepEqual(pRepro2.groups.map(g => g.cells.length), [3, 3, 3]);
assert.ok(pRepro2.usedCells.every(c => c.block_x_mm > -100 && c.block_x_mm < 100));

// Randomized invariant sweep
let seed = 12345;
function rnd() { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; }
for (let s = 1; s <= 5; s++) {
  for (let trial = 0; trial < 15; trial++) {
    const n = s + Math.floor(rnd() * 12);
    const caps = Array.from({ length: n }, () => 4800 + Math.floor(rnd() * 250));
    let p;
    try {
      p = E.buildPlan({ series_count: s, capacities: caps, max_cell_difference_mah: 2000, max_pack_difference_mah: 20000 });
    } catch (e) {
      assert.match(e.message, /No valid UNIFORM/);
      continue;
    }
    const P = Math.floor(n / s);
    assert.equal(p.configuration.parallel, P);
    assert.equal(p.groups.length, s);
    for (const g of p.groups) assert.equal(g.cells.length, P);
    assert.equal(p.usedCells.length + p.discardedCells.length, n);
    assert.equal(new Set(p.usedCells.map(c => c.id)).size, p.usedCells.length);
  }
}

// 2) Current budget derived from actual weakest group and profile limit
const pProf = E.buildPlan({
  series_count: 3, cell_count: 9, cell_capacity_mah: 5000,
  cell_profile: { label: 'Testcell 5000 datasheet', max_continuous_a: 5, nominal_v: 3.7, typical_current_a: 5 }
});
assert.equal(pProf.configuration.weakest_group_cells, 3);
assert.equal(pProf.configuration.max_continuous_a, 15);
assert.equal(pProf.configuration.bms_continuous_a, 20);
assert.equal(pProf.bms.continuous_discharge_a, 20);
assert.equal(pProf.bms.cell_current_budget_a, 15);
assert.match(pProf.bms.current_basis, /3 cell\(s\) x 5 A cell_profile limit = 15 A/);
assert.equal(pProf.configuration.nominal_v, 11.1);
assert.equal(pProf.cellSpec.is_generic_profile, false);
assert.match(pProf.cellSpec.profile_source, /user-provided cell_profile/);
assert.equal(pProf.design_status, 'estimate');
assert.ok(pProf.warnings.some(w => w.includes('DESIGN STATUS: ESTIMATE')));
assert.ok(pProf.warnings.some(w => w.includes('first-order lumped steady-state thermal estimate')));
assert.ok(pProf.warnings.some(w => w.includes('STL export is a multi-part assembly visualisation mesh')));
assert.ok(pProf.bms.selection_status.includes('PLACEHOLDER'));
assert.ok(pProf.bms.pinout_note.includes('DO NOT use as a plug-in harness order'));
assert.ok(pProf.nickel.rating_status.includes('NOT verified'));
// generic profile flagged
const pGeneric = E.buildPlan({ target_voltage: 48, cell_count: 50, cell_capacity_mah: 5000 });
assert.equal(pGeneric.cellSpec.is_generic_profile, true);
assert.match(pGeneric.cellSpec.profile_source, /NOT a manufacturer datasheet/);
assert.ok(pGeneric.warnings.some(w => w.includes('Generic 21700')));
assert.throws(() => E.buildPlan({ series_count: 2, cell_count: 4, cell_capacity_mah: 5000, cell_profile: { max_v: 2, min_v: 3 } }), /max_v/);

// 3) Assembly checklist must not contain unsafe generic construction specifics
const stepsText = pGeneric.assembly_steps.map(s => s.title + ': ' + s.detail).join('\n');
assert.ok(!stepsText.includes('3.0-3.6 V'));
assert.ok(!stepsText.includes('B0 -> N0'));
assert.ok(stepsText.includes('STOP — obtain exact cell and BMS data'));
assert.match(stepsText, /do NOT use a generic B0\.\.BS plug-in order/i);
assert.ok(/Verification gates|checklist/i.test(stepsText));

// 4) Mechanical side section shows P parallel cells, not S
const mech = D.buildMechanicalModel(pSpare);
const mt = mech.shapes.filter(sh => sh.type === 'text').map(sh => sh.text);
assert.ok(mt.some(t => t.includes('P = 3 parallel cells shown across one series group')));

// 5) GLB bounding box exactly matches casing outer dimensions (mm -> m)
const geo = G.build3dGeometry(pGeneric);
let mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
for (const k of Object.keys(geo.mats)) {
  const pos = geo.mats[k].positions;
  for (let i = 0; i < pos.length; i += 3) {
    for (let a = 0; a < 3; a++) { mn[a] = Math.min(mn[a], pos[i + a]); mx[a] = Math.max(mx[a], pos[i + a]); }
  }
}
const outer = pGeneric.mechanical.casing.outer_mm;
assert.ok(Math.abs((mx[0] - mn[0]) - outer.width) < 1e-6);
assert.ok(Math.abs((mx[2] - mn[2]) - outer.depth) < 1e-6);
assert.ok(Math.abs((mx[1] - mn[1]) - outer.height) < 1e-6);
assert.ok(Math.abs(mn[1]) < 1e-6);

// 6) Exported package carries estimate status/warnings and no ambiguous 3D claims
const pkg = X.buildPackageFiles(pGeneric);
const byName = Object.fromEntries(pkg.files.map(f => [f.name, f]));
assert.ok(byName['index.html'].content.includes('PRELIMINARY ESTIMATE'));
assert.ok(byName['index.html'].content.includes('role="alert"'));
assert.ok(byName['README.md'].content.includes('NOT CONSTRUCTION-APPROVED'));
assert.ok(byName['README.md'].content.includes('NOT a single watertight printable enclosure'));
const spec = JSON.parse(byName['battery-pack-spec.json'].content);
assert.equal(spec.design_status, 'estimate');
assert.equal(spec.design_status_label, 'PRELIMINARY ESTIMATE — NOT CONSTRUCTION-APPROVED');
assert.equal(spec.provenance.cell_profile, pGeneric.cellSpec.profile_source);
// PDF encodes text as ASCII; must contain status marker (no '?' corruption)
const pdf = byName['battery-pack-report.pdf'].content;
assert.ok(pdf.includes('PRELIMINARY ESTIMATE'));
assert.ok(pdf.includes('NOT CONSTRUCTION-APPROVED'));
assert.ok(!pdf.includes('??'));

console.log('audit-fixes tests passed');

// Custom cell geometry: any cylindrical cell via cell_profile
const custom = E.buildPlan({
  cell_model: 'custom',
  cell_profile: { label: '18650-class cell', diameter_mm: 18.4, length_mm: 65, pitch_mm: 19.4, holder_height_mm: 68, nominal_v: 3.6, max_v: 4.2, min_v: 2.5, max_continuous_a: 6 },
  series_count: 5,
  cell_count: 10
});
assert.equal(custom.cellSpec.diameter_mm, 18.4);
assert.equal(custom.cellSpec.is_generic_profile, false);
assert.equal(custom.configuration.series, 5);
assert.equal(custom.configuration.parallel, 2);
assert.equal(custom.configuration.max_continuous_a, 12);
assert.ok(custom.mechanical.pack_dimensions_mm.width < 60);
assert.throws(() => E.buildPlan({ cell_model: '18650', series_count: 2, cell_count: 4, cell_capacity_mah: 3000 }), /Unsupported cell model/);
