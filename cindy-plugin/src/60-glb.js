/* ============================================================================
 * 60-glb.js — 3D assembly model export (GLB glTF 2.0 + ASCII STL)
 *   Pure JS geometry builder; coordinates in mm internally, exported in meters
 * ========================================================================== */
const { utf8Bytes, u32le } = require('./00-utils.js'); /* @bundle-strip */

var GLB_MATERIALS = [
  { key: 'cell', name: 'Cell wrap (21700)', color: [0.96, 0.62, 0.04, 1], metallic: 0.1, rough: 0.45 },
  { key: 'cell_pos', name: 'Positive terminal', color: [0.86, 0.15, 0.15, 1], metallic: 0.4, rough: 0.35 },
  { key: 'cell_neg', name: 'Negative terminal', color: [0.18, 0.22, 0.29, 1], metallic: 0.6, rough: 0.35 },
  { key: 'holder', name: 'Cell holder', color: [0.12, 0.16, 0.24, 1], metallic: 0.0, rough: 0.85 },
  { key: 'busbar', name: 'Nickel busbar (parallel)', color: [0.82, 0.85, 0.9, 1], metallic: 0.85, rough: 0.3 },
  { key: 'link', name: 'Nickel series link', color: [0.98, 0.75, 0.14, 1], metallic: 0.75, rough: 0.32 },
  { key: 'bms', name: 'BMS PCB', color: [0.09, 0.64, 0.29, 1], metallic: 0.1, rough: 0.6 },
  { key: 'bms_parts', name: 'BMS components', color: [0.05, 0.07, 0.1, 1], metallic: 0.2, rough: 0.6 },
  { key: 'fuse', name: 'Main fuse F1', color: [0.86, 0.15, 0.15, 1], metallic: 0.2, rough: 0.5 },
  { key: 'case', name: 'Casing (translucent)', color: [0.39, 0.45, 0.55, 0.16], metallic: 0.0, rough: 0.4, alphaMode: 'BLEND' },
  { key: 'floor', name: 'Casing floor', color: [0.12, 0.15, 0.2, 1], metallic: 0.0, rough: 0.8 },
  { key: 'connector', name: 'XT90 connector', color: [0.98, 0.8, 0.08, 1], metallic: 0.2, rough: 0.5 },
  { key: 'wire_red', name: 'Main positive wire', color: [0.86, 0.15, 0.15, 1], metallic: 0.0, rough: 0.7 },
  { key: 'wire_black', name: 'Main negative wire', color: [0.08, 0.09, 0.12, 1], metallic: 0.0, rough: 0.7 },
  { key: 'wire_purple', name: 'BMS balance harness', color: [0.66, 0.33, 0.97, 1], metallic: 0.0, rough: 0.7 }
];

function GeoBuilder() { this.mats = {}; }
GeoBuilder.prototype._mat = function (key) {
  if (!this.mats[key]) this.mats[key] = { positions: [], normals: [], indices: [] };
  return this.mats[key];
};
GeoBuilder.prototype.addBox = function (matKey, cx, cy, cz, sx, sy, sz) {
  var m = this._mat(matKey);
  var hx = sx / 2, hy = sy / 2, hz = sz / 2;
  var faces = [
    { n: [1, 0, 0], u: [0, 0, 1], v: [0, 1, 0], hu: hz, hv: hy, off: [hx, 0, 0] },
    { n: [-1, 0, 0], u: [0, 0, 1], v: [0, 1, 0], hu: hz, hv: hy, off: [-hx, 0, 0] },
    { n: [0, 1, 0], u: [1, 0, 0], v: [0, 0, 1], hu: hx, hv: hz, off: [0, hy, 0] },
    { n: [0, -1, 0], u: [1, 0, 0], v: [0, 0, 1], hu: hx, hv: hz, off: [0, -hy, 0] },
    { n: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0], hu: hx, hv: hy, off: [0, 0, hz] },
    { n: [0, 0, -1], u: [1, 0, 0], v: [0, 1, 0], hu: hx, hv: hy, off: [0, 0, -hz] }
  ];
  for (var f = 0; f < faces.length; f++) {
    var fc = faces[f];
    var base = m.positions.length / 3;
    var signs = [[-1, -1], [-1, 1], [1, 1], [1, -1]];
    for (var s = 0; s < 4; s++) {
      var px = cx + fc.off[0] + fc.u[0] * signs[s][0] * fc.hu + fc.v[0] * signs[s][1] * fc.hv;
      var py = cy + fc.off[1] + fc.u[1] * signs[s][0] * fc.hu + fc.v[1] * signs[s][1] * fc.hv;
      var pz = cz + fc.off[2] + fc.u[2] * signs[s][0] * fc.hu + fc.v[2] * signs[s][1] * fc.hv;
      m.positions.push(px, py, pz);
      m.normals.push(fc.n[0], fc.n[1], fc.n[2]);
    }
    m.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
};
GeoBuilder.prototype.addCylinder = function (matKey, cx, y0, cz, r, h, segs) {
  var m = this._mat(matKey);
  segs = segs || 18;
  // side
  var base = m.positions.length / 3;
  for (var i = 0; i <= segs; i++) {
    var th = (i / segs) * Math.PI * 2;
    var cos = Math.cos(th), sin = Math.sin(th);
    var x = cx + r * cos, z = cz + r * sin;
    m.positions.push(x, y0, z); m.normals.push(cos, 0, sin);
    m.positions.push(x, y0 + h, z); m.normals.push(cos, 0, sin);
  }
  for (i = 0; i < segs; i++) {
    var a = base + i * 2, b = a + 1, c = a + 2, d = a + 3;
    m.indices.push(a, c, b, b, c, d);
  }
  // top cap
  var tbase = m.positions.length / 3;
  m.positions.push(cx, y0 + h, cz); m.normals.push(0, 1, 0);
  for (i = 0; i <= segs; i++) {
    th = (i / segs) * Math.PI * 2;
    m.positions.push(cx + r * Math.cos(th), y0 + h, cz + r * Math.sin(th));
    m.normals.push(0, 1, 0);
  }
  for (i = 0; i < segs; i++) m.indices.push(tbase, tbase + 1 + i + 1, tbase + 1 + i);
  // bottom cap
  var bbase = m.positions.length / 3;
  m.positions.push(cx, y0, cz); m.normals.push(0, -1, 0);
  for (i = 0; i <= segs; i++) {
    th = (i / segs) * Math.PI * 2;
    m.positions.push(cx + r * Math.cos(th), y0, cz + r * Math.sin(th));
    m.normals.push(0, -1, 0);
  }
  for (i = 0; i < segs; i++) m.indices.push(bbase, bbase + 1 + i, bbase + 1 + i + 1);
};

function build3dGeometry(plan) {
  var geo = new GeoBuilder();
  var S = plan.configuration.series;
  var P = plan.configuration.parallel;
  var mech = plan.mechanical;
  var spec = plan.cellSpec;
  var pitch = spec.pitch_mm;
  var holderWall = mech.holder_wall_mm || spec.holder_wall_mm;
  var packW = mech.pack_dimensions_mm.width;
  var packD = mech.pack_dimensions_mm.depth;
  var packH = mech.pack_dimensions_mm.height;
  var cols = mech.grid_cols;
  var rows = mech.grid_rows;
  var totalCols = cols * P;
  var inner = mech.casing.inner_mm;
  var wall = mech.casing.wall_mm;
  var bottomPad = mech.casing.padding_bottom_mm;
  var innerH = inner.height;
  var lidT = mech.casing.lid_thickness_mm;

  // ---- Casing shell ---- (y=0 at outer bottom; exact outer width/depth/height)
  var outerW = inner.width + 2 * wall;
  var outerD = inner.depth + 2 * wall;
  var outerH = innerH + wall + lidT;
  var floorH = wall;
  geo.addBox('floor', 0, floorH / 2, 0, outerW, floorH, outerD);
  var wallH = innerH + wall;
  var wallCY = wallH / 2;
  geo.addBox('case', 0, wallCY, -inner.depth / 2 - wall / 2, outerW, wallH, wall);
  geo.addBox('case', 0, wallCY, inner.depth / 2 + wall / 2, outerW, wallH, wall);
  geo.addBox('case', -inner.width / 2 - wall / 2, wallCY, 0, wall, wallH, inner.depth);
  geo.addBox('case', inner.width / 2 + wall / 2, wallCY, 0, wall, wallH, inner.depth);
  geo.addBox('case', 0, innerH + wall + lidT / 2, 0, outerW, lidT, outerD);
  var packY0 = wall + bottomPad;

  // ---- Vertical stack constants ----
  var layers = (plan.nickel && plan.nickel.recommended_layers) ? plan.nickel.recommended_layers : 1;
  var busT = Math.max(0.75, layers * 0.15);
  var bottomFrameH = 2.2;
  var frameH = 2.2;
  var busDepth = 8;
  var busLenX = (P - 1) * pitch + 12;
  var cellR = spec.diameter_mm / 2;
  var cellLen = spec.length_mm;
  var bottomBusY0 = bottomFrameH;
  var cellY0 = bottomBusY0 + busT;
  var cellTop = cellY0 + cellLen; // ~72.7 + busT
  var topBusY0 = cellTop + frameH - 0.2;

  function addHolderFrame(y0, h) {
    // perimeter frame
    geo.addBox('holder', 0, y0 + h / 2, -packD / 2 + holderWall / 2, packW, h, holderWall);
    geo.addBox('holder', 0, y0 + h / 2, packD / 2 - holderWall / 2, packW, h, holderWall);
    geo.addBox('holder', -packW / 2 + holderWall / 2, y0 + h / 2, 0, holderWall, h, packD - 2 * holderWall);
    geo.addBox('holder', packW / 2 - holderWall / 2, y0 + h / 2, 0, holderWall, h, packD - 2 * holderWall);
    var barT = 1.4;
    var k;
    for (k = 1; k < totalCols; k++) {
      var x = -packW / 2 + holderWall + k * pitch;
      geo.addBox('holder', x, y0 + h / 2, 0, barT, h, packD - 2 * holderWall);
    }
    for (k = 1; k < rows; k++) {
      var z = -packD / 2 + holderWall + k * pitch;
      geo.addBox('holder', 0, y0 + h / 2, z, packW - 2 * holderWall, h, barT);
    }
  }

  // Bottom & top holder frames (grid cage around each cell)
  addHolderFrame(packY0, bottomFrameH);
  addHolderFrame(packY0 + cellTop - frameH + 0.6, frameH);

  // ---- Cells, terminals, busbars ----
  for (var gi = 0; gi < plan.groups.length; gi++) {
    var g = plan.groups[gi];
    var pos = mech.group_positions[gi];
    var bx = pos.block_center_x_mm;
    var bz = pos.block_center_z_mm;
    var plusUp = (gi + 1) % 2 === 1;
    for (var pi = 0; pi < g.cells.length; pi++) {
      var c = g.cells[pi];
      var cx = c.cell_x_mm;
      var cz = c.cell_z_mm;
      geo.addCylinder('cell', cx, packY0 + cellY0, cz, cellR, cellLen, 16);
      if (plusUp) {
        geo.addCylinder('cell_pos', cx, packY0 + cellTop - 0.8, cz, 5.0, 1.8, 14);
        geo.addCylinder('cell_neg', cx, packY0 + cellY0 - 0.5, cz, 5.0, 0.5, 14);
      } else {
        geo.addCylinder('cell_pos', cx, packY0 + cellY0 - 0.5, cz, 5.0, 1.8, 14);
        geo.addCylinder('cell_neg', cx, packY0 + cellTop - 0.8, cz, 5.0, 0.5, 14);
      }
    }
    // parallel busbars (stacked layers visualised by busT thickness)
    geo.addBox('busbar', bx, packY0 + topBusY0 + busT / 2, bz, busLenX, busT, busDepth);
    geo.addBox('busbar', bx, packY0 + bottomBusY0 + busT / 2, bz, busLenX, busT, busDepth);
  }

  // ---- Series links between consecutive groups (same-row and row-wrap) ----
  for (var k = 1; k < S; k++) {
    var pA = mech.group_positions[k - 1];
    var pB = mech.group_positions[k];
    var plane = (k % 2 === 1) ? 'top' : 'bottom';
    var ly = packY0 + (plane === 'top' ? (topBusY0 + busT / 2) : (bottomBusY0 + busT / 2));
    var sameRow = pA.layout_row === pB.layout_row;
    var linkItem = null;
    for (var li = 0; li < plan.interconnects.length; li++) {
      if (plan.interconnects[li].id === 'LINK-N' + k) { linkItem = plan.interconnects[li]; break; }
    }
    var linkL = linkItem ? linkItem.length_mm : pitch;
    if (sameRow) {
      var mx = (pA.block_center_x_mm + pB.block_center_x_mm) / 2;
      geo.addBox('link', mx, ly, pA.block_center_z_mm, linkL, busT + 0.25, busDepth);
    } else {
      var mz = (pA.block_center_z_mm + pB.block_center_z_mm) / 2;
      geo.addBox('link', pA.block_center_x_mm, ly, mz, busDepth, busT + 0.25, linkL);
    }
  }

  // ---- BMS, fuse, connector & harness on top ----
  var bmsW = mech.casing.bms_compartment.width_mm;
  var bmsD = mech.casing.bms_compartment.depth_mm;
  var bmsZ = -inner.depth / 2 + 8 + bmsD / 2;
  var bmsY = packY0 + packH + 2.0;
  geo.addBox('bms', 0, bmsY, bmsZ, bmsW, 1.8, bmsD);
  geo.addBox('bms_parts', -bmsW * 0.22, bmsY + 3.5, bmsZ, bmsW * 0.28, 5.2, bmsD * 0.55);
  geo.addBox('bms_parts', bmsW * 0.25, bmsY + 2.5, bmsZ + 2, bmsW * 0.18, 3.2, bmsD * 0.35);
  geo.addBox('bms_parts', bmsW / 2 - 12, bmsY + 2.2, bmsZ - bmsD / 2 + 5, 18, 4.4, 6); // balance connector

  // Fuse near front right + XT90 connector on front wall
  var fuseX = inner.width / 2 - 30;
  var fuseZ = inner.depth / 2 - 26;
  var topDeckY = packY0 + packH + 4.5;
  geo.addBox('fuse', fuseX, topDeckY, fuseZ, 22, 8, 10);
  var connX = inner.width / 2 - 70;
  var connZ = inner.depth / 2 - 6;
  geo.addBox('connector', connX, packY0 + packH + 2, connZ, 30, 16, 10);

  // Main positive lead (red): last group POS busbar -> fuse -> connector
  var lastPos = mech.group_positions[S - 1];
  var lastBusX = lastPos.block_center_x_mm + busLenX / 2;
  geo.addBox('wire_red', (lastBusX + fuseX) / 2, topDeckY + 2.6, (lastPos.block_center_z_mm + fuseZ) / 2, Math.abs(fuseX - lastBusX) + 4, 1.4, 2.4);
  geo.addBox('wire_red', (fuseX + connX) / 2, topDeckY + 2.6, (fuseZ + connZ) / 2, Math.abs(connX - fuseX) + 4, 1.4, 2.4);

  // Main negative lead (black): S1 NEG busbar -> BMS B- side
  var firstPos = mech.group_positions[0];
  var firstBusX = firstPos.block_center_x_mm - busLenX / 2;
  geo.addBox('wire_black', firstBusX - 4, topDeckY + 2.2, (firstPos.block_center_z_mm + bmsZ) / 2, 2.4, 1.4, Math.abs(bmsZ - firstPos.block_center_z_mm) + 12);
  geo.addBox('wire_black', (firstBusX - 4 + (-bmsW / 2 + 8)) / 2, topDeckY + 2.2, bmsZ, Math.abs(-bmsW / 2 + 8 - (firstBusX - 4)) + 2, 1.4, 2.4);

  // Balance harness trunk + branches (purple)
  var trunkX = inner.width / 2 - 5;
  var trunkY = packY0 + packH + 6.5;
  var trunkZ0 = bmsZ, trunkZ1 = rows > 1 ? (mech.group_positions[mech.group_positions.length - 1].block_center_z_mm) : 0;
  geo.addBox('wire_purple', trunkX, trunkY, (trunkZ0 + trunkZ1) / 2, 1.1, 1.1, Math.abs(trunkZ1 - trunkZ0) + 6);
  for (var t = 0; t <= S; t++) {
    var tapX, tapZ, tapY;
    if (t === 0) {
      tapX = firstPos.block_center_x_mm - busLenX / 2 + 2;
      tapZ = firstPos.block_center_z_mm;
      tapY = packY0 + bottomBusY0 + busT + 0.6;
    } else if (t === S) {
      tapX = lastPos.block_center_x_mm + busLenX / 2 - 2;
      tapZ = lastPos.block_center_z_mm;
      tapY = packY0 + ((S % 2 === 1) ? (topBusY0 + busT + 0.6) : (bottomBusY0 + busT + 0.6));
    } else {
      var a = mech.group_positions[t - 1], b = mech.group_positions[t];
      if (a.layout_row === b.layout_row) { tapX = (a.block_center_x_mm + b.block_center_x_mm) / 2; tapZ = a.block_center_z_mm; }
      else { tapX = a.block_center_x_mm; tapZ = (a.block_center_z_mm + b.block_center_z_mm) / 2; }
      tapY = packY0 + ((t % 2 === 1) ? (topBusY0 + busT + 0.6) : (bottomBusY0 + busT + 0.6));
    }
    // vertical riser to trunk height (only above the top deck for clarity)
    geo.addBox('wire_purple', tapX, trunkY, tapZ, 1.0, 1.0, 1.0);
    // horizontal branch to trunk
    geo.addBox('wire_purple', (tapX + trunkX) / 2, trunkY, tapZ, Math.abs(trunkX - tapX) + 1, 0.9, 0.9);
  }

  return geo;
}

function generateGlb(plan) {
  var geo = build3dGeometry(plan);
  var scale = 0.001; // mm -> meters
  var json = {
    asset: { version: '2.0', generator: 'Battery Pack Builder plugin v' + plan.plugin_version + ' (engine ' + plan.engine_version + ')' },
    scene: 0,
    scenes: [{ name: plan.project.name + ' Rev ' + plan.project.revision, nodes: [] }],
    nodes: [],
    meshes: [],
    materials: [],
    accessors: [],
    bufferViews: [],
    buffers: [{ byteLength: 0 }]
  };
  var bin = [];
  function align4() { while (bin.length % 4 !== 0) bin.push(0); }
  function addFloat32ArrayAccessor(values, type, componentType, target) {
    align4();
    var offset = bin.length;
    var b = new ArrayBuffer(4);
    var dv = new DataView(b);
    for (var i = 0; i < values.length; i++) {
      dv.setFloat32(0, values[i], true);
      bin.push(dv.getUint8(0), dv.getUint8(1), dv.getUint8(2), dv.getUint8(3));
    }
    var bv = { buffer: 0, byteOffset: offset, byteLength: values.length * 4, target: target || 34962 };
    json.bufferViews.push(bv);
    return json.bufferViews.length - 1;
  }
  var matIndexByKey = {};
  var matDefs = {};
  for (var mi = 0; mi < GLB_MATERIALS.length; mi++) matDefs[GLB_MATERIALS[mi].key] = GLB_MATERIALS[mi];

  var matKeys = Object.keys(geo.mats).filter(function (k) { return geo.mats[k].indices.length > 0; });
  for (var ki = 0; ki < matKeys.length; ki++) {
    var key = matKeys[ki];
    var mdata = geo.mats[key];
    var def = matDefs[key] || { name: key, color: [0.7, 0.7, 0.7, 1], metallic: 0, rough: 0.6 };
    // positions (scaled) & normals
    var posScaled = new Array(mdata.positions.length);
    for (var p = 0; p < mdata.positions.length; p++) posScaled[p] = mdata.positions[p] * scale;
    // accessors
    var posIdx = json.accessors.length;
    var minMax = [posScaled[0], posScaled[1], posScaled[2], posScaled[0], posScaled[1], posScaled[2]];
    for (p = 3; p < posScaled.length; p += 3) {
      for (var a = 0; a < 3; a++) {
        if (posScaled[p + a] < minMax[a]) minMax[a] = posScaled[p + a];
        if (posScaled[p + a] > minMax[3 + a]) minMax[3 + a] = posScaled[p + a];
      }
    }
    var posBV = addFloat32ArrayAccessor(posScaled, 'VEC3', 5126, 34962);
    json.accessors.push({ bufferView: posBV, componentType: 5126, count: posScaled.length / 3, type: 'VEC3', min: [minMax[0], minMax[1], minMax[2]], max: [minMax[3], minMax[4], minMax[5]] });
    var normBV = addFloat32ArrayAccessor(mdata.normals, 'VEC3', 5126, 34962);
    var normIdx = json.accessors.length;
    json.accessors.push({ bufferView: normBV, componentType: 5126, count: mdata.normals.length / 3, type: 'VEC3' });
    // indices uint16
    align4();
    var idxOffset = bin.length;
    for (var ii = 0; ii < mdata.indices.length; ii++) {
      var val = mdata.indices[ii];
      bin.push(val & 0xFF, (val >>> 8) & 0xFF);
    }
    json.bufferViews.push({ buffer: 0, byteOffset: idxOffset, byteLength: mdata.indices.length * 2, target: 34963 });
    var idxBV = json.bufferViews.length - 1;
    var idxAcc = json.accessors.length;
    json.accessors.push({ bufferView: idxBV, componentType: 5123, count: mdata.indices.length, type: 'SCALAR' });
    // material
    var mat = {
      name: def.name,
      pbrMetallicRoughness: { baseColorFactor: def.color, metallicFactor: def.metallic, roughnessFactor: def.rough },
      doubleSided: true
    };
    if (def.alphaMode) mat.alphaMode = def.alphaMode;
    json.materials.push(mat);
    var matIdx = json.materials.length - 1;
    json.meshes.push({
      name: def.name,
      primitives: [{ attributes: { POSITION: posIdx, NORMAL: normIdx }, indices: idxAcc, material: matIdx }]
    });
    var meshIdx = json.meshes.length - 1;
    json.nodes.push({ name: def.name, mesh: meshIdx });
    json.scenes[0].nodes.push(json.nodes.length - 1);
  }
  align4();
  json.buffers[0].byteLength = bin.length;

  // JSON chunk bytes
  var jsonStr = JSON.stringify(json);
  var jsonBytes = utf8Bytes(jsonStr);
  while (jsonBytes.length % 4 !== 0) jsonBytes.push(0x20);
  var total = 12 + 8 + jsonBytes.length + 8 + bin.length;
  var out = [];
  // header: magic glTF, version 2, length
  out.push(0x67, 0x6C, 0x54, 0x46);
  out.push(2, 0, 0, 0);
  out = out.concat(u32le(total));
  // JSON chunk
  out = out.concat(u32le(jsonBytes.length));
  out.push(0x4A, 0x53, 0x4F, 0x4E); // 'JSON'
  for (var jb = 0; jb < jsonBytes.length; jb++) out.push(jsonBytes[jb]);
  // BIN chunk
  out = out.concat(u32le(bin.length));
  out.push(0x42, 0x49, 0x4E, 0x00); // 'BIN\0'
  for (var bi = 0; bi < bin.length; bi++) out.push(bin[bi]);
  return out;
}

function generateStl(plan) {
  var geo = build3dGeometry(plan);
  var lines = ['solid battery_pack_' + plan.configuration.series + 'S' + plan.configuration.parallel + 'P'];
  var keys = Object.keys(geo.mats);
  for (var ki = 0; ki < keys.length; ki++) {
    var key = keys[ki];
    if (key === 'case') continue; // transparent enclosure walls are not printable geometry
    var mdata = geo.mats[key];
    var P = mdata.positions;
    var I = mdata.indices;
    for (var t = 0; t < I.length; t += 3) {
      var i0 = I[t] * 3, i1 = I[t + 1] * 3, i2 = I[t + 2] * 3;
      var ax = P[i0], ay = P[i0 + 1], az = P[i0 + 2];
      var bx = P[i1], by = P[i1 + 1], bz = P[i1 + 2];
      var cx = P[i2], cy = P[i2 + 1], cz = P[i2 + 2];
      var ux = bx - ax, uy = by - ay, uz = bz - az;
      var vx = cx - ax, vy = cy - ay, vz = cz - az;
      var nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      var len = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
      nx /= len; ny /= len; nz /= len;
      lines.push('  facet normal ' + nx.toFixed(5) + ' ' + ny.toFixed(5) + ' ' + nz.toFixed(5));
      lines.push('    outer loop');
      lines.push('      vertex ' + ax.toFixed(3) + ' ' + ay.toFixed(3) + ' ' + az.toFixed(3));
      lines.push('      vertex ' + bx.toFixed(3) + ' ' + by.toFixed(3) + ' ' + bz.toFixed(3));
      lines.push('      vertex ' + cx.toFixed(3) + ' ' + cy.toFixed(3) + ' ' + cz.toFixed(3));
      lines.push('    endloop');
      lines.push('  endfacet');
    }
  }
  lines.push('endsolid battery_pack');
  return lines.join('\n') + '\n';
}

/* --------------------------------------------------------------------------
 * Printable part meshes + integrity check
 *   Only explicitly constructed closed solids are exported as printable
 *   parts. The assembly visualisation is NOT a printable enclosure.
 * ------------------------------------------------------------------------ */
function emptyMesh() { return { positions: [], indices: [] }; }

function addQuad(mesh, p0, p1, p2, p3, outward) {
  // Orient the quad so its normal points along the requested outward vector.
  var ux = p1[0] - p0[0], uy = p1[1] - p0[1], uz = p1[2] - p0[2];
  var vx = p2[0] - p0[0], vy = p2[1] - p0[1], vz = p2[2] - p0[2];
  var nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
  var pts = [p0, p1, p2, p3];
  if (nx * outward[0] + ny * outward[1] + nz * outward[2] < 0) pts = [p0, p3, p2, p1];
  var base = mesh.positions.length / 3;
  for (var i = 0; i < 4; i++) mesh.positions.push(pts[i][0], pts[i][1], pts[i][2]);
  mesh.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
}

function boxMesh(cx, cy, cz, sx, sy, sz) {
  var m = emptyMesh();
  var hx = sx / 2, hy = sy / 2, hz = sz / 2;
  var x0 = cx - hx, x1 = cx + hx, y0 = cy - hy, y1 = cy + hy, z0 = cz - hz, z1 = cz + hz;
  addQuad(m, [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0]);
  addQuad(m, [x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1], [0, 1, 0]);
  addQuad(m, [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0]);
  addQuad(m, [x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0], [1, 0, 0]);
  addQuad(m, [x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [0, 0, -1]);
  addQuad(m, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1]);
  return m;
}

function trayMesh(outerW, outerD, outerH, wall, floorT) {
  // Closed hollow tray (open top) with outward-facing normals.
  var m = emptyMesh();
  var xo = outerW / 2, zo = outerD / 2, xi = xo - wall, zi = zo - wall;
  addQuad(m, [-xo, 0, -zo], [xo, 0, -zo], [xo, 0, zo], [-xo, 0, zo], [0, -1, 0]);
  addQuad(m, [-xo, 0, -zo], [xo, 0, -zo], [xo, outerH, -zo], [-xo, outerH, -zo], [0, 0, -1]);
  addQuad(m, [-xo, 0, zo], [xo, 0, zo], [xo, outerH, zo], [-xo, outerH, zo], [0, 0, 1]);
  addQuad(m, [-xo, 0, -zo], [-xo, 0, zo], [-xo, outerH, zo], [-xo, outerH, -zo], [-1, 0, 0]);
  addQuad(m, [xo, 0, -zo], [xo, 0, zo], [xo, outerH, zo], [xo, outerH, -zo], [1, 0, 0]);
  // top rim (annulus) at y = outerH, outward +Y: four trapezoids sharing corners
  var O = [[-xo, -zo], [xo, -zo], [xo, zo], [-xo, zo]];
  var Inn = [[-xi, -zi], [xi, -zi], [xi, zi], [-xi, zi]];
  for (var rq = 0; rq < 4; rq++) {
    var q1 = (rq + 1) % 4;
    addQuad(m, [O[rq][0], outerH, O[rq][1]], [O[q1][0], outerH, O[q1][1]], [Inn[q1][0], outerH, Inn[q1][1]], [Inn[rq][0], outerH, Inn[rq][1]], [0, 1, 0]);
  }
  // inner walls (normals point into the cavity)
  addQuad(m, [-xi, floorT, -zi], [xi, floorT, -zi], [xi, outerH, -zi], [-xi, outerH, -zi], [0, 0, 1]);
  addQuad(m, [-xi, floorT, zi], [xi, floorT, zi], [xi, outerH, zi], [-xi, outerH, zi], [0, 0, -1]);
  addQuad(m, [-xi, floorT, -zi], [-xi, floorT, zi], [-xi, outerH, zi], [-xi, outerH, -zi], [1, 0, 0]);
  addQuad(m, [xi, floorT, -zi], [xi, floorT, zi], [xi, outerH, zi], [xi, outerH, -zi], [-1, 0, 0]);
  // cavity floor
  addQuad(m, [-xi, floorT, -zi], [xi, floorT, -zi], [xi, floorT, zi], [-xi, floorT, zi], [0, 1, 0]);
  return m;
}

function meshKey(x, y, z) { return Math.round(x * 1e4) + ',' + Math.round(y * 1e4) + ',' + Math.round(z * 1e4); }

function checkMesh(mesh) {
  var P = mesh.positions, I = mesh.indices;
  var ids = [];
  var map = Object.create(null);
  for (var v = 0; v < P.length / 3; v++) {
    var k = meshKey(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]);
    if (map[k] === undefined) { map[k] = Object.keys(map).length; }
    ids[v] = map[k];
  }
  var edges = Object.create(null);
  var degenerate = 0;
  for (var t = 0; t < I.length; t += 3) {
    var a = ids[I[t]], b = ids[I[t + 1]], c = ids[I[t + 2]];
    if (a === b || b === c || a === c) { degenerate++; continue; }
    var tri = [[a, b], [b, c], [c, a]];
    for (var e = 0; e < 3; e++) {
      var u = tri[e][0], w = tri[e][1];
      var key = u < w ? u + '_' + w : w + '_' + u;
      if (!edges[key]) edges[key] = { fwd: 0, rev: 0 };
      if (u < w) edges[key].fwd++; else edges[key].rev++;
    }
  }
  var boundary = 0, nonManifold = 0, inconsistent = 0;
  for (var ek in edges) {
    var ed = edges[ek];
    var total = ed.fwd + ed.rev;
    if (total === 1) boundary++;
    else if (total > 2) nonManifold++;
    else if (ed.fwd !== 1 || ed.rev !== 1) inconsistent++;
  }
  var vol = 0;
  for (t = 0; t < I.length; t += 3) {
    var i0 = I[t] * 3, i1 = I[t + 1] * 3, i2 = I[t + 2] * 3;
    var ax = P[i0], ay = P[i0 + 1], az = P[i0 + 2];
    var bx = P[i1], by = P[i1 + 1], bz = P[i1 + 2];
    var cx = P[i2], cy = P[i2 + 1], cz = P[i2 + 2];
    vol += (ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx)) / 6;
  }
  return {
    triangles: I.length / 3,
    boundary_edges: boundary,
    non_manifold_edges: nonManifold,
    inconsistent_edges: inconsistent,
    degenerate_triangles: degenerate,
    signed_volume_mm3: Math.round(vol * 100) / 100,
    watertight: boundary === 0 && nonManifold === 0 && inconsistent === 0 && degenerate === 0 && vol > 0
  };
}

function buildPrintableParts(plan) {
  var casing = plan.mechanical.casing;
  var outer = casing.outer_mm;
  var wall = casing.wall_mm;
  var lidT = casing.lid_thickness_mm;
  var bodyH = outer.height - lidT;
  var parts = [];
  var body = trayMesh(outer.width, outer.depth, bodyH, wall, wall);
  parts.push({ name: 'printable-casing-body', label: 'Casing body (hollow tray, open top)', mesh: body, check: checkMesh(body), note: 'Closed solid with ' + wall + ' mm walls/floor; screw bosses, gasket groove and tolerances are NOT modelled.' });
  var lid = boxMesh(0, 0, 0, outer.width, lidT, outer.depth);
  parts.push({ name: 'printable-casing-lid', label: 'Casing lid plate', mesh: lid, check: checkMesh(lid), note: 'Plain plate ' + outer.width + ' x ' + outer.depth + ' x ' + lidT + ' mm; no screw holes, gasket groove or bosses.' });
  return parts;
}

function generatePartStl(part) {
  var lines = ['solid ' + part.name];
  var P = part.mesh.positions, I = part.mesh.indices;
  for (var t = 0; t < I.length; t += 3) {
    var i0 = I[t] * 3, i1 = I[t + 1] * 3, i2 = I[t + 2] * 3;
    var ax = P[i0], ay = P[i0 + 1], az = P[i0 + 2];
    var bx = P[i1], by = P[i1 + 1], bz = P[i1 + 2];
    var cx = P[i2], cy = P[i2 + 1], cz = P[i2 + 2];
    var ux = bx - ax, uy = by - ay, uz = bz - az;
    var vx = cx - ax, vy = cy - ay, vz = cz - az;
    var nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    var len = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
    nx /= len; ny /= len; nz /= len;
    lines.push('  facet normal ' + nx.toFixed(5) + ' ' + ny.toFixed(5) + ' ' + nz.toFixed(5));
    lines.push('    outer loop');
    lines.push('      vertex ' + ax.toFixed(3) + ' ' + ay.toFixed(3) + ' ' + az.toFixed(3));
    lines.push('      vertex ' + bx.toFixed(3) + ' ' + by.toFixed(3) + ' ' + bz.toFixed(3));
    lines.push('      vertex ' + cx.toFixed(3) + ' ' + cy.toFixed(3) + ' ' + cz.toFixed(3));
    lines.push('    endloop');
    lines.push('  endfacet');
  }
  lines.push('endsolid ' + part.name);
  return lines.join('\n') + '\n';
}

module.exports = { GLB_MATERIALS, GeoBuilder, build3dGeometry, generateGlb, generateStl, checkMesh, buildPrintableParts, generatePartStl }; /* @bundle-strip */
