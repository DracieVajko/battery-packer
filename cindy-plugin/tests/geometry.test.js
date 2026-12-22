const assert = require('node:assert/strict');
const E = require('../src/10-engine.js');
const D = require('../src/20-diagrams.js');

const MIN_CLEARANCE_MM = 3;
const MIN_LINK_OVERLAP_MM = 4;

function checkPack(args) {
  const plan = E.buildPlan(args);
  const mech = plan.mechanical;
  const strips = plan.interconnects.filter(i => i.type === 'parallel busbar');
  const links = plan.interconnects.filter(i => i.type === 'series link');
  const posByGroup = {};
  mech.group_positions.forEach(p => { posByGroup[p.group_index] = p; });

  // --- busbar rectangles (x extent = strip length, z extent = 8 mm) must never be closer than MIN_CLEARANCE_MM ---
  const rects = strips.map(s => {
    const g = Number(s.groups[0].slice(1));
    const pos = posByGroup[g];
    return { id: s.id, x: pos.block_center_x_mm, z: pos.block_center_z_mm, hx: s.length_mm / 2, hz: s.width_mm / 2 };
  });
  for (let a = 0; a < rects.length; a++) {
    for (let b = a + 1; b < rects.length; b++) {
      if (rects[a].x === rects[b].x && rects[a].z === rects[b].z) continue; // same group, top+bottom
      const dx = Math.abs(rects[a].x - rects[b].x) - (rects[a].hx + rects[b].hx);
      const dz = Math.abs(rects[a].z - rects[b].z) - (rects[a].hz + rects[b].hz);
      if (dx < 0 && dz < 0) throw new Error('busbars overlap: ' + rects[a].id + ' / ' + rects[b].id);
      const clearance = Math.max(dx, dz);
      assert.ok(clearance >= MIN_CLEARANCE_MM, rects[a].id + '/' + rects[b].id + ' clearance ' + clearance.toFixed(2) + ' mm');
    }
  }

  // --- each series link must cover both connected busbars on the link axis ---
  for (const link of links) {
    const from = Number(link.groups[0].slice(1));
    const to = Number(link.groups[1].slice(1));
    const a = posByGroup[from], b = posByGroup[to];
    const horizontal = a.layout_row === b.layout_row;
    const centerDist = horizontal ? Math.abs(a.block_center_x_mm - b.block_center_x_mm) : Math.abs(a.block_center_z_mm - b.block_center_z_mm);
    assert.ok(Math.abs(centerDist - link.center_distance_mm) < 0.01, link.id + ' center distance');
    const half = link.length_mm / 2;
    // busbar half-extent along the link axis: long axis when horizontal, 8 mm width when vertical
    const busHalf = horizontal ? link.length_mm / 2 : 4;
    const overlapEach = half - centerDist / 2 + busHalf;
    assert.ok(overlapEach >= MIN_LINK_OVERLAP_MM, link.id + ' overlap ' + overlapEach.toFixed(2) + ' mm');
    assert.equal(link.orientation, horizontal ? 'horizontal (same row)' : 'vertical (row wrap)');
  }

  // --- no two cell centres closer than the holder pitch ---
  const pts = plan.usedCells.map(c => [c.cell_x_mm, c.cell_z_mm]);
  for (let i = 0; i < pts.length; i++) {
    for (let j = i + 1; j < pts.length; j++) {
      const d = Math.hypot(pts[i][0] - pts[j][0], pts[i][1] - pts[j][1]);
      assert.ok(d >= plan.cellSpec.pitch_mm - 1e-6, 'cells too close: ' + d.toFixed(2) + ' mm');
    }
  }

  // --- wiring diagram uses the same serpentine grid as the mechanical top view ---
  const wiring = D.buildWiringModel(plan);
  assert.equal(wiring.layout.length, plan.groups.length);
  for (let i = 0; i < wiring.layout.length; i++) {
    const mp = plan.mechanical.group_positions[i];
    assert.equal(wiring.layout[i].row, mp.layout_row - 1, 'wiring row of S' + (i + 1));
    assert.equal(wiring.layout[i].col, mp.layout_col - 1, 'wiring col of S' + (i + 1));
  }
  // --- tall packs are paginated, not squeezed ---
  const page = D.buildWiringModel(plan, { rowStart: 0, rowEnd: 2, rowsPerPage: 2 });
  assert.equal(page.pageCount, Math.ceil(plan.mechanical.grid_rows / 2));
  assert.equal(page.pageIndex, 1);
  assert.ok(page.height < wiring.height);

  // --- side section draws P cell rectangles of true length (not S circles) ---
  const mechModel = D.buildMechanicalModel(plan);
  const sectionCells = mechModel.shapes.filter(sh => sh.type === 'rect' && sh.stroke === D.PALETTE.amber && sh.fill === '#1e293b');
  assert.equal(sectionCells.length, plan.configuration.parallel);
  const ratio = sectionCells[0].h / sectionCells[0].w;
  assert.ok(Math.abs(ratio - plan.cellSpec.length_mm / plan.cellSpec.diameter_mm) < 0.05, 'side section cell aspect ratio');
  return plan;
}

checkPack({ target_voltage: 48, cell_count: 50, cell_capacity_mah: 5000 });
checkPack({ target_voltage: 72, cell_count: 80, cell_capacity_mah: 5000 });
checkPack({ series_count: 5, cell_count: 5, cell_capacity_mah: 5000 });   // 5S1P
checkPack({ series_count: 4, cell_count: 20, cell_capacity_mah: 5000 });  // 4S5P
console.log('geometry tests passed');
