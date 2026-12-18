const assert = require('node:assert/strict');
const E = require('../src/10-engine.js');
const X = require('../src/70-export.js');

const plan = E.buildPlan({ target_voltage: 48, cell_count: 50, cell_capacity_mah: 5000, project_name: 'Export Test' });
plan.engineering_notes = 'notes';
plan.engineering_notes_source = 'test';
const pkg = X.buildPackageFiles(plan);
assert.equal(pkg.files.length, 13);
const names = pkg.files.map(f => f.name);
for (const n of ['battery-pack-report.pdf', 'battery-pack-data.xlsx', 'wiring-diagram.svg', 'mechanical-layout.svg', 'battery-pack-3d.glb', 'battery-pack-3d.stl', 'cell-labels.html', 'cell-labels.csv', 'battery-pack-spec.json', 'index.html', 'README.md']) {
  assert.ok(names.includes(n), 'missing ' + n);
}
const csv = X.buildLabelCsv(plan);
assert.ok(csv.includes('C001'));
assert.ok(csv.split('\r\n').length >= 40);
const readme = X.buildReadme(plan);
assert.ok(readme.includes('13S3P'));
const spec = JSON.parse(pkg.files.find(f => f.name === 'battery-pack-spec.json').content);
assert.equal(spec.cell_connections.length, 39);
assert.equal(spec.configuration.series, 13);
// printable parts: separate, watertight by edge/winding/volume check
assert.equal(spec.printable_parts.length, 2);
for (const part of spec.printable_parts) {
  assert.equal(part.check.boundary_edges, 0, part.name + ' boundary edges');
  assert.equal(part.check.non_manifold_edges, 0, part.name + ' non-manifold edges');
  assert.equal(part.check.inconsistent_edges, 0, part.name + ' inconsistent winding');
  assert.equal(part.check.degenerate_triangles, 0, part.name + ' degenerate triangles');
  assert.ok(part.check.signed_volume_mm3 > 0, part.name + ' positive volume');
  assert.equal(part.check.watertight, true, part.name + ' must be watertight');
  const stl = pkg.files.find(f => f.name === part.name + '.stl').content;
  assert.ok(stl.startsWith('solid ' + part.name));
  assert.ok(stl.trim().endsWith('endsolid ' + part.name));
  assert.equal((stl.match(/facet normal/g) || []).length, part.check.triangles);
}
const body = spec.printable_parts.find(p => p.name === 'printable-casing-body');
const mc = plan.mechanical.casing;
const expectedVol = (mc.outer_mm.width * mc.outer_mm.depth * (mc.outer_mm.height - mc.lid_thickness_mm)) - (mc.inner_mm.width * mc.inner_mm.depth * mc.inner_mm.height);
assert.ok(Math.abs(body.check.signed_volume_mm3 - expectedVol) < 1, 'casing body volume = outer - cavity');
console.log('70-export tests passed');
