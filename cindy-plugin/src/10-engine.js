/* ============================================================================
 * 10-engine.js — battery pack design engine (pure, deterministic)
 * ========================================================================== */
const { padNum, round1, round2, round3, clampInt, nowIsoDate, nowIsoStamp } = require('./00-utils.js'); /* @bundle-strip */
const { computeMechanical, buildCellConnectionRows, computeBom, selectWireAwg } = require('./05-schedule.js'); /* @bundle-strip */

var ENGINE_VERSION = '2.3.3';
var PLUGIN_VERSION = '2.3.3';

var CELL_SPECS = {
  '21700': {
    label: '21700 Li-ion',
    diameter_mm: 21.2,
    length_mm: 70.5,
    pitch_mm: 22.5,
    holder_wall_mm: 1.0,
    holder_height_mm: 74.0,
    nominal_v: 3.6,
    max_v: 4.2,
    min_v: 2.5,
    recommended_cutoff_v: 3.0,
    weight_g: 70,
    typical_current_a: 8,
    max_continuous_a: 8
  }
};

function getCellSpec(model) {
  var key = String(model || '21700');
  if (!CELL_SPECS[key]) throw new Error('Unsupported cell model "' + key + '". Supported: 21700, or "custom" with a complete cell_profile');
  return CELL_SPECS[key];
}

var PROFILE_FIELDS = ['nominal_v', 'max_v', 'min_v', 'recommended_cutoff_v', 'typical_current_a', 'max_continuous_a', 'diameter_mm', 'length_mm', 'pitch_mm', 'holder_wall_mm', 'holder_height_mm', 'weight_g'];
// Without these a cell cannot be sized or protected, so another cell's values must never stand in for them.
var REQUIRED_CUSTOM_FIELDS = ['diameter_mm', 'length_mm', 'nominal_v', 'max_v', 'min_v', 'max_continuous_a'];

/**
 * Resolve the cell used by the plan from the size preset and the caller's cell_profile.
 * Values the caller did not supply are listed in `assumed_fields`.
 */
function resolveCellSpec(model, profile) {
  var generic = CELL_SPECS['21700'];
  var hasProfile = !!profile && typeof profile === 'object';
  var isPreset = !!CELL_SPECS[String(model || '21700')];
  if (!isPreset && !hasProfile) getCellSpec(model); // throws the "Unsupported cell model" error
  var spec = JSON.parse(JSON.stringify(isPreset ? getCellSpec(model) : generic));
  spec.assumed_fields = [];
  if (!hasProfile) {
    spec.profile_source = 'generic 21700 size profile (NOT a manufacturer datasheet)';
    spec.is_generic_profile = true;
    return spec;
  }

  var given = Object.create(null);
  PROFILE_FIELDS.forEach(function (name) {
    if (profile[name] === undefined || profile[name] === null) return;
    var value = Number(profile[name]);
    if (!isFinite(value) || value <= 0) throw new Error('cell_profile.' + name + ' must be a positive number');
    spec[name] = value;
    given[name] = true;
  });
  if (!isPreset) {
    var missing = REQUIRED_CUSTOM_FIELDS.filter(function (name) { return !given[name]; });
    if (missing.length > 0) {
      throw new Error('Missing required cell_profile values for cell model "' + String(model).slice(0, 40) + '": ' + missing.join(', ') + '. Take them from the exact cell datasheet.');
    }
  }

  // Optional values follow the actual cell instead of the 21700 preset.
  if (given.diameter_mm && !given.pitch_mm) spec.pitch_mm = round1(spec.diameter_mm + generic.pitch_mm - generic.diameter_mm);
  if (given.length_mm && !given.holder_height_mm) spec.holder_height_mm = round1(spec.length_mm + generic.holder_height_mm - generic.length_mm);
  if ((given.diameter_mm || given.length_mm) && !given.weight_g) {
    spec.weight_g = round1(generic.weight_g * (spec.diameter_mm * spec.diameter_mm * spec.length_mm) / (generic.diameter_mm * generic.diameter_mm * generic.length_mm));
  }
  if (given.max_continuous_a && !given.typical_current_a) spec.typical_current_a = spec.max_continuous_a;
  if (!given.recommended_cutoff_v) spec.recommended_cutoff_v = Math.min(spec.nominal_v, Math.max(spec.min_v, spec.recommended_cutoff_v));

  if (spec.max_v <= spec.min_v) throw new Error('cell_profile max_v must be greater than min_v');
  if (spec.nominal_v < spec.min_v || spec.nominal_v > spec.max_v) throw new Error('cell_profile.nominal_v must be between min_v and max_v');
  if (spec.pitch_mm < spec.diameter_mm) throw new Error('cell_profile.pitch_mm must be at least diameter_mm (cells would overlap)');
  if (spec.holder_height_mm < spec.length_mm) throw new Error('cell_profile.holder_height_mm must be at least length_mm');

  spec.assumed_fields = PROFILE_FIELDS.filter(function (name) { return !given[name]; });
  var label = profile.label ? String(profile.label).trim().slice(0, 80) : '';
  spec.label = label || (isPreset ? spec.label : 'Custom cell (profile supplied)');
  spec.profile_source = 'user-provided cell_profile (verify against exact datasheet)'
    + (spec.assumed_fields.length > 0 ? '; assumed, not supplied: ' + spec.assumed_fields.join(', ') : '');
  spec.is_generic_profile = false;
  spec.is_custom_size = !isPreset || !!(given.diameter_mm || given.length_mm);
  return spec;
}

function normalizeCellsInput(args) {
  var out = [];
  var i;
  if (args.cells && Array.isArray(args.cells) && args.cells.length > 0) {
    for (i = 0; i < args.cells.length; i++) {
      var c = args.cells[i];
      var cap = typeof c === 'number' ? c : Number(c && (c.capacity_mah !== undefined ? c.capacity_mah : c.capacity));
      var irRaw = (typeof c === 'object' && c) ? (c.internal_resistance_mohm !== undefined ? c.internal_resistance_mohm : (c.ir !== undefined ? c.ir : c.internal_resistance)) : undefined;
      var ir = (irRaw === undefined || irRaw === null) ? undefined : Number(irRaw);
      var id = (typeof c === 'object' && c && c.id) ? String(c.id).replace(/[\x00-\x1f\x7f]/g, '').trim().slice(0, 64) : 'C' + padNum(i + 1, 3);
      if (!id) id = 'C' + padNum(i + 1, 3);
      if (!isFinite(cap) || cap <= 0 || Math.floor(cap) !== cap) throw new Error('Cell ' + id + ': capacity_mah must be a positive integer (mAh)');
      if (ir !== undefined && (!isFinite(ir) || ir <= 0)) throw new Error('Cell ' + id + ': internal_resistance_mohm must be positive');
      out.push({
        id: id,
        capacity_mah: cap,
        internal_resistance_mohm: isFinite(ir) && ir > 0 ? ir : 12,
        original_index: i
      });
    }
  } else if (args.capacities && Array.isArray(args.capacities) && args.capacities.length > 0) {
    for (i = 0; i < args.capacities.length; i++) {
      var v = Number(args.capacities[i]);
      if (!isFinite(v) || v <= 0 || Math.floor(v) !== v) throw new Error('capacities[' + i + '] must be a positive integer (mAh)');
      out.push({ id: 'C' + padNum(i + 1, 3), capacity_mah: v, internal_resistance_mohm: 12, original_index: i });
    }
  } else if (args.cell_count && Number(args.cell_count) > 0) {
    var n = clampInt(args.cell_count, 1, 5000, 1);
    var capAll = args.cell_capacity_mah ? Number(args.cell_capacity_mah) : 5000;
    var irAll = args.cell_internal_resistance_mohm ? Number(args.cell_internal_resistance_mohm) : 12;
    if (!isFinite(capAll) || capAll <= 0) throw new Error('cell_capacity_mah must be positive');
    if (!isFinite(irAll) || irAll <= 0) throw new Error('cell_internal_resistance_mohm must be positive');
    for (i = 0; i < n; i++) {
      out.push({ id: 'C' + padNum(i + 1, 3), capacity_mah: Math.round(capAll), internal_resistance_mohm: irAll, original_index: i });
    }
  } else {
    throw new Error('Provide cells[], capacities[] or cell_count');
  }
  if (out.length > 5000) throw new Error('Too many cells (max 5000)');
  // Ensure unique ids
  var seen = Object.create(null);
  for (i = 0; i < out.length; i++) {
    var base = out[i].id;
    var cand = base;
    var suffix = 1;
    while (seen[cand]) { cand = base + '-' + (++suffix); }
    seen[cand] = true;
    out[i].id = cand;
  }
  return out;
}

function evaluateAlternatives(cells, targetV) {
  var N = cells.length;
  var caps = cells.map(function (c) { return c.capacity_mah; }).sort(function (a, b) { return b - a; });
  var minCap = caps[caps.length - 1];
  var out = [];
  for (var S = 1; S <= N; S++) {
    var P = Math.floor(N / S);
    if (P < 1) continue;
    var nominal = S * 3.6;
    if (targetV && (nominal < targetV * 0.85 || nominal > targetV * 1.15)) continue;
    var used = S * P;
    var capAh = round2((P * minCap) / 1000);
    var wh = round1(nominal * capAh);
    out.push({ series: S, parallel: P, cells_used: used, cells_spare: N - used, nominal_v: round1(nominal), full_charge_v: round1(S * 4.2), above_60v_dc: S * 4.2 > 60, capacity_ah: capAh, energy_wh: wh });
  }
  out.sort(function (a, b) {
    if (targetV) {
      var da = Math.abs(a.nominal_v - targetV), db = Math.abs(b.nominal_v - targetV);
      if (Math.abs(da - db) > 0.05) return da - db;
      if (a.cells_used !== b.cells_used) return b.cells_used - a.cells_used;
    } else if (a.cells_used !== b.cells_used) {
      return b.cells_used - a.cells_used;
    }
    return a.series - b.series;
  });
  return out;
}

function chooseSeriesCount(cells, args) {
  var N = cells.length;
  if (args.series_count !== undefined && args.series_count !== null) {
    var Sraw = Number(args.series_count);
    if (!isFinite(Sraw) || Math.floor(Sraw) !== Sraw || Sraw < 1 || Sraw > N) {
      throw new Error('series_count must be an integer between 1 and number of cells (' + N + ')');
    }
    return { series: Sraw, auto: false };
  }
  var tv = args.target_voltage !== undefined && args.target_voltage !== null ? Number(args.target_voltage) : null;
  if (!tv || !isFinite(tv) || tv <= 0) throw new Error('Provide series_count or target_voltage');
  var alts = evaluateAlternatives(cells, tv);
  if (!alts.length) throw new Error('No series configuration fits target_voltage ' + tv + 'V with ' + N + ' cells');
  return { series: alts[0].series, auto: true, chosen_nominal_v: alts[0].nominal_v };
}

function groupDesignCapacity(pack) {
  if (!pack || pack.length === 0) return 0;
  var m = pack[0].capacity_mah;
  for (var i = 1; i < pack.length; i++) if (pack[i].capacity_mah < m) m = pack[i].capacity_mah;
  return pack.length * m;
}

function groupSumCapacity(pack) {
  var s = 0;
  for (var i = 0; i < pack.length; i++) s += pack[i].capacity_mah;
  return s;
}

function groupDelta(pack) {
  var mn = pack[0].capacity_mah, mx = pack[0].capacity_mah;
  for (var i = 1; i < pack.length; i++) {
    if (pack[i].capacity_mah < mn) mn = pack[i].capacity_mah;
    if (pack[i].capacity_mah > mx) mx = pack[i].capacity_mah;
  }
  return { min: mn, max: mx, delta: mx - mn };
}

function groupEquivalentIr(pack) {
  var inv = 0;
  for (var i = 0; i < pack.length; i++) {
    var ir = pack[i].internal_resistance_mohm || 12;
    inv += 1 / ir;
  }
  return inv > 0 ? round2(1 / inv) : 0;
}

function groupAvgIr(pack) {
  var s = 0;
  for (var i = 0; i < pack.length; i++) s += (pack[i].internal_resistance_mohm || 12);
  return round2(s / Math.max(1, pack.length));
}

/* Sliding window over capacity-desc sorted cells (same principle as packer.py) */
function findWindow(sorted, start, end, maxCellDiff, target) {
  if (start >= end) return { capacity: 0, startIndex: end, endIndex: end };
  var startIndex = start;
  var capacity = 0;
  var bestCap = 0, bestStart = start, bestEnd = start;
  for (var i = start; i < end; i++) {
    capacity += sorted[i].capacity_mah;
    while (sorted[startIndex].capacity_mah - sorted[i].capacity_mah > maxCellDiff) {
      capacity -= sorted[startIndex].capacity_mah;
      startIndex++;
    }
    if (capacity > target) {
      if (bestEnd > bestStart) {
        return { capacity: bestCap, startIndex: bestStart, endIndex: bestEnd };
      }
      return { capacity: capacity, startIndex: startIndex, endIndex: i + 1 };
    }
    if (capacity > bestCap) {
      bestCap = capacity;
      bestStart = startIndex;
      bestEnd = i + 1;
    }
  }
  return { capacity: bestCap, startIndex: bestStart, endIndex: bestEnd };
}

function validateGroupList(groups, maxCellDiff, maxPackDiff, seriesCount, expectedParallel) {
  if (!groups || groups.length < seriesCount) return { valid: false, reason: 'Not enough parallel groups to reach ' + seriesCount + 'S' };
  var minCap = Infinity, maxCap = 0;
  for (var k = 0; k < seriesCount; k++) {
    var g = groups[k];
    if (!g || g.length === 0) return { valid: false, reason: 'Group ' + (k + 1) + ' is empty' };
    if (expectedParallel !== undefined && expectedParallel !== null && g.length !== expectedParallel) {
      return { valid: false, reason: 'Group ' + (k + 1) + ' has ' + g.length + ' cells; uniform ' + seriesCount + 'S topology requires exactly ' + expectedParallel + ' cells per group' };
    }
    var d = groupDelta(g);
    if (d.delta > maxCellDiff) return { valid: false, reason: 'Group ' + (k + 1) + ' cell delta ' + d.delta + ' mAh exceeds ' + maxCellDiff };
    var cap = groupDesignCapacity(g);
    if (cap < minCap) minCap = cap;
    if (cap > maxCap) maxCap = cap;
  }
  if (maxCap - minCap > maxPackDiff) return { valid: false, reason: 'Pack capacity spread ' + (maxCap - minCap) + ' mAh exceeds ' + maxPackDiff };
  return { valid: true, minCap: minCap, maxCap: maxCap };
}

function packSeriesGroups(cells, seriesCount, maxCellDiff, maxPackDiff, capacityTarget) {
  if (!seriesCount || seriesCount <= 0) throw new Error('series_count must be positive');
  if (seriesCount > cells.length) throw new Error('Not enough cells (' + cells.length + ') for ' + seriesCount + 'S');
  if (!maxCellDiff || maxCellDiff <= 0) throw new Error('max_cell_difference_mah must be positive');
  if (!maxPackDiff || maxPackDiff <= 0) throw new Error('max_pack_difference_mah must be positive');

  var sorted = cells.slice().sort(function (a, b) {
    if (b.capacity_mah !== a.capacity_mah) return b.capacity_mah - a.capacity_mah;
    return String(a.id).localeCompare(String(b.id));
  });
  var P = Math.floor(sorted.length / seriesCount);
  if (P < 1) return null;
  var target0;
  if (capacityTarget !== undefined && capacityTarget !== null && Number(capacityTarget) > 0) {
    target0 = Math.floor(Number(capacityTarget));
  } else {
    target0 = 0;
    for (var t = 0; t < P; t++) target0 += sorted[t].capacity_mah;
    if (target0 <= 0) target0 = sorted[0].capacity_mah;
  }
  var step = Math.max(1, Math.round(sorted[sorted.length - 1].capacity_mah * 0.02));
  var target = target0;
  var maxIters = Math.min(6000, Math.ceil(target / step) + 2);
  for (var iter = 0; iter < maxIters && target > 0; iter++) {
    var groups = [];
    var discarded = [];
    var i = 0;
    while (i + P <= sorted.length && groups.length < seriesCount) {
      var candidate = sorted.slice(i, i + P);
      var d = groupDelta(candidate);
      var cap = groupDesignCapacity(candidate);
      if (d.delta > maxCellDiff || cap > target) {
        discarded.push(sorted[i]);
        i++;
        continue;
      }
      groups.push(candidate);
      i += P;
    }
    if (groups.length === seriesCount) {
      var val = validateGroupList(groups, maxCellDiff, maxPackDiff, seriesCount, P);
      if (val.valid) {
        while (i < sorted.length) { discarded.push(sorted[i]); i++; }
        return { used: groups, discarded: discarded, targetUsed: target, parallel: P };
      }
    }
    target -= step;
  }
  return null;
}

/**
 * Improve IR balance inside the capacity-feasible solution.
 * Deterministic best-first swaps: each swap must keep per-group capacity deltas
 * and the pack-level capacity spread within the configured limits.
 * @returns {number} number of swaps applied
 */
function balanceGroupsByIr(groups, maxCellDiff, maxPackDiff, maxSwaps) {
  if (groups.length < 2) return 0;
  var limit = maxSwaps || 200;
  var caps = groups.map(groupDesignCapacity);
  var swaps = 0;
  for (var s = 0; s < limit; s++) {
    var best = null;
    for (var a = 0; a < groups.length; a++) {
      for (var b = a + 1; b < groups.length; b++) {
        for (var i = 0; i < groups[a].length; i++) {
          for (var j = 0; j < groups[b].length; j++) {
            var ca = groups[a][i], cb = groups[b][j];
            if (ca.internal_resistance_mohm === cb.internal_resistance_mohm) continue;
            var ga = groups[a].slice(); ga[i] = cb;
            var gb = groups[b].slice(); gb[j] = ca;
            if (groupDelta(ga).delta > maxCellDiff || groupDelta(gb).delta > maxCellDiff) continue;
            var capA = groupDesignCapacity(ga), capB = groupDesignCapacity(gb);
            var lo = Math.min(capA, capB), hi = Math.max(capA, capB);
            for (var k = 0; k < caps.length; k++) {
              if (k === a || k === b) continue;
              if (caps[k] < lo) lo = caps[k];
              if (caps[k] > hi) hi = caps[k];
            }
            if (hi - lo > maxPackDiff) continue;
            var before = Math.max(groupEquivalentIr(groups[a]), groupEquivalentIr(groups[b]));
            var after = Math.max(groupEquivalentIr(ga), groupEquivalentIr(gb));
            var gain = before - after;
            if (gain > 1e-9 && (!best || gain > best.gain + 1e-12)) best = { a: a, b: b, i: i, j: j, gain: gain, capA: capA, capB: capB };
          }
        }
      }
    }
    if (!best) break;
    var tmp = groups[best.a][best.i];
    groups[best.a][best.i] = groups[best.b][best.j];
    groups[best.b][best.j] = tmp;
    caps[best.a] = best.capA;
    caps[best.b] = best.capB;
    swaps++;
  }
  return swaps;
}

/**
 * @typedef {Object} BatteryPackPlan
 * @property {Object} project - name/revision/date/history/assumptions
 * @property {Object} configuration - series/parallel/voltages/capacity/energy/charger
 * @property {Object} cellSpec - 21700 physical and electrical constants
 * @property {Object} mechanical - dimensions, grid positions, casing and weights
 * @property {Object} bms - type, current ratings, fuse and pinout
 * @property {Object} nickel - strip sizing, layer count and total length
 * @property {Array<Object>} groups - per-series-group cells with capacity and IR
 * @property {Array<Object>} usedCells - placed cells with label and coordinates
 * @property {Array<Object>} cell_connections - per-cell parallel/series connection map
 * @property {Array<Object>} nets - electrical nets N0..NS with BMS pins
 * @property {Array<Object>} interconnects - nickel strip cut/weld schedule
 * @property {Array<Object>} bom - bill of materials rows
 * @property {Array<Object>} labels - print-ready cell labels
 * @property {Array<Object>} assembly_steps - ordered build instructions
 */
/**
 * Build a complete deterministic battery pack plan from tool arguments.
 * @param {Object} args - cells/capacities/cell_count, series_count or target_voltage, limits
 * @returns {BatteryPackPlan}
 */
function buildPlan(args) {
  var spec = resolveCellSpec(args.cell_model, args.cell_profile);
  var cellProfileSource = spec.profile_source;
  var cellProfileIsGeneric = spec.is_generic_profile;
  var cells = normalizeCellsInput(args);
  var N = cells.length;
  var ch = chooseSeriesCount(cells, args);
  var S = ch.series;
  var P = Math.floor(N / S);
  if (P < 1) throw new Error('Not enough cells for ' + S + 'S (' + N + ' cells)');
  var minCapCell = cells[0].capacity_mah;
  var maxCapCell = cells[0].capacity_mah;
  var c;
  for (c = 1; c < cells.length; c++) {
    if (cells[c].capacity_mah < minCapCell) minCapCell = cells[c].capacity_mah;
    if (cells[c].capacity_mah > maxCapCell) maxCapCell = cells[c].capacity_mah;
  }
  var maxCellDiff = args.max_cell_difference_mah !== undefined && args.max_cell_difference_mah !== null
    ? Number(args.max_cell_difference_mah)
    : Math.max(50, Math.round((minCapCell + maxCapCell) / 2 * 0.03));
  var maxPackDiff = args.max_pack_difference_mah !== undefined && args.max_pack_difference_mah !== null
    ? Number(args.max_pack_difference_mah)
    : Math.max(200, Math.round((minCapCell + maxCapCell) / 2 * P * 0.05));
  var packed = packSeriesGroups(cells, S, maxCellDiff, maxPackDiff, args.capacity_target);
  if (!packed) throw new Error('No valid UNIFORM ' + S + 'S' + P + 'P pack configuration found with given cell capacities and limits. Standard SxP topology requires exactly ' + P + ' cells in every group; adjust limits/cell profile or choose another configuration.');
  var irBefore = Math.max.apply(null, packed.used.map(groupEquivalentIr));
  var irSwaps = balanceGroupsByIr(packed.used, maxCellDiff, maxPackDiff, 200);
  var irAfter = Math.max.apply(null, packed.used.map(groupEquivalentIr));
  if (packed.used.length !== S || packed.used.some(function (g) { return g.length !== P; })) {
    throw new Error('Topology invariant violated: standard ' + S + 'S' + P + 'P mode requires all series groups to contain exactly ' + P + ' cells');
  }

  var mech = computeMechanical(S, P, spec, packed.used.map(function (x) { return x.length; }), args.layout_cols);
  var posByGroup = Object.create(null);
  for (var gp = 0; gp < mech.group_positions.length; gp++) posByGroup[mech.group_positions[gp].group_index] = mech.group_positions[gp];

  var usedCells = [];
  var groups = [];
  var seq = 1;
  for (var gi = 0; gi < S; gi++) {
    var pack = packed.used[gi];
    var pos = posByGroup[gi + 1];
    var topPol = (gi + 1) % 2 === 1 ? '+' : '-';
    var bottomPol = topPol === '+' ? '-' : '+';
    var groupCells = [];
    for (var pi = 0; pi < pack.length; pi++) {
      var cell = pack[pi];
      var slotX = pos.block_center_x_mm + (pi - (pack.length - 1) / 2) * spec.pitch_mm;
      var cellRec = {
        id: cell.id,
        label: 'S' + (gi + 1) + '-P' + (pi + 1),
        position: seq,
        group_index: gi + 1,
        group_label: 'S' + (gi + 1),
        parallel_position: pi + 1,
        capacity_mah: cell.capacity_mah,
        internal_resistance_mohm: cell.internal_resistance_mohm,
        layout_row: pos.layout_row,
        layout_col: pos.layout_col,
        block_x_mm: pos.block_center_x_mm,
        block_z_mm: pos.block_center_z_mm,
        cell_x_mm: round1(slotX),
        cell_z_mm: round1(pos.block_center_z_mm),
        positive_plane: topPol === '+' ? 'top' : 'bottom',
        negative_plane: bottomPol === '+' ? 'top' : 'bottom',
        placement: 'Block S' + (gi + 1) + ' (grid row ' + pos.layout_row + ', col ' + pos.layout_col + '), slot P' + (pi + 1)
      };
      groupCells.push(cellRec);
      usedCells.push(cellRec);
      seq++;
    }
    groups.push({
      index: gi + 1,
      label: 'S' + (gi + 1),
      capacity_mah: groupDesignCapacity(pack),
      sum_capacity_mah: groupSumCapacity(pack),
      delta_mah: groupDelta(pack).delta,
      min_capacity_mah: groupDelta(pack).min,
      max_capacity_mah: groupDelta(pack).max,
      equivalent_ir_mohm: groupEquivalentIr(pack),
      average_ir_mohm: groupAvgIr(pack),
      positive_plane: topPol === '+' ? 'top' : 'bottom',
      negative_plane: bottomPol === '+' ? 'top' : 'bottom',
      layout_row: pos.layout_row,
      layout_col: pos.layout_col,
      cells: groupCells
    });
  }

  var usedIds = Object.create(null);
  usedCells.forEach(function (x) { usedIds[x.id] = true; });
  var discardedCells = [];
  for (var ci = 0; ci < cells.length; ci++) {
    if (!usedIds[cells[ci].id]) {
      discardedCells.push({ id: cells[ci].id, capacity_mah: cells[ci].capacity_mah, internal_resistance_mohm: cells[ci].internal_resistance_mohm, status: 'unused spare / not placed' });
    }
  }

  var packDesignCap = groups[0].capacity_mah;
  var totalPackCap = groups[0].sum_capacity_mah;
  for (var gg = 1; gg < groups.length; gg++) {
    if (groups[gg].capacity_mah < packDesignCap) packDesignCap = groups[gg].capacity_mah;
    if (groups[gg].sum_capacity_mah < totalPackCap) totalPackCap = groups[gg].sum_capacity_mah;
  }
  var nominalV = round1(S * spec.nominal_v);
  var fullV = round1(S * spec.max_v);
  var cutoffV = round1(S * spec.min_v);
  var recCutoffV = round1(S * spec.recommended_cutoff_v);
  var capacityAh = round2(packDesignCap / 1000);
  var energyWh = round1(nominalV * capacityAh);
  var packIr = 0;
  for (gg = 0; gg < groups.length; gg++) packIr += groups[gg].equivalent_ir_mohm;
  packIr = round1(packIr);

  // Configuration evaluation
  var tv = args.target_voltage !== undefined && args.target_voltage !== null ? Number(args.target_voltage) : null;
  var alternatives = evaluateAlternatives(cells, tv || nominalV);

  // BMS / current budget: derive from the weakest actual group and cell profile limit
  var cellMaxCont = Number(spec.max_continuous_a || spec.typical_current_a || 8);
  var weakestGroupCells = Math.min.apply(null, packed.used.map(function (g) { return g.length; }));
  var maxCont = round1(Math.max(0.1, weakestGroupCells * cellMaxCont));
  var contStandards = [20, 30, 40, 50, 60, 80, 100, 120, 150, 200];
  var contA = contStandards[contStandards.length - 1];
  for (var cs = 0; cs < contStandards.length; cs++) if (contStandards[cs] >= maxCont) { contA = contStandards[cs]; break; }
  var peakA = contA * 2;
  var chargeC = Number(spec.max_charge_c || 0.5);
  var chargeA = round1(Math.min(10, Math.max(0.5, capacityAh * chargeC)));
  var fuseStandards = [10, 15, 20, 25, 30, 40, 50, 60, 80, 100, 125];
  var fuseA = fuseStandards[fuseStandards.length - 1];
  for (var fs = 0; fs < fuseStandards.length; fs++) if (fuseStandards[fs] >= contA * 1.25) { fuseA = fuseStandards[fs]; break; }
  var pinout = [];
  for (var pk = 0; pk <= S; pk++) {
    var pinSignal = 'B' + pk;
    var pinConnect, pinNet;
    if (pk === 0) { pinConnect = 'S1 NEG busbar (PACK- main negative)'; pinNet = 'N0'; }
    else if (pk === S) { pinConnect = 'S' + S + ' POS busbar (PACK+ main positive)'; pinNet = 'N' + S; }
    else { pinConnect = 'Junction: S' + pk + ' POS busbar / S' + (pk + 1) + ' NEG busbar'; pinNet = 'N' + pk; }
    pinout.push({ pin: pk + 1, signal: pinSignal, connects_to: pinConnect, net: pinNet });
  }
  var bms = {
    type: S + 'S ' + contA + 'A BMS, Li-ion, common port',
    selection_status: 'PLACEHOLDER / heuristic — exact manufacturer model and datasheet required; not a selected component',
    current_basis: 'Weakest actual group: ' + weakestGroupCells + ' cell(s) x ' + cellMaxCont + ' A cell_profile limit = ' + maxCont + ' A; BMS rounded to next nominal standard ' + contA + ' A (heuristic, not a component rating)',
    fuse_selection_status: 'PLACEHOLDER / heuristic — DC voltage rating must be >= ' + round1(fullV * 1.25) + ' V (1.25 x ' + fullV + ' V full charge); verify DC interrupt rating, time-current curve, holder and conductor protection. 32 V automotive ATO blade fuses and AC glass fuses are NOT acceptable.',
    peak_discharge_note: 'Assumed 2x continuous (heuristic; verify exact BMS datasheet pulse duration/derating)',
    charge_current_note: 'Derived from ' + chargeC + ' C assumed cell charge rate x ' + capacityAh + ' Ah pack capacity (cap 10 A); verify exact cell/BMS charge limits and temperature range',
    pinout_generic: true,
    pinout_note: 'GENERIC balance topology reference only — DO NOT use as a plug-in harness order. Follow the exact selected BMS manufacturer wiring diagram and terminal labels; verify with qualified review before connection.',
    series: S,
    continuous_discharge_a: contA,
    peak_discharge_a: peakA,
    charge_a: chargeA,
    cell_current_budget_a: maxCont,
    balance_wires_count: S + 1,
    connector: (S + 1) + '-pin balance connector',
    fuse_rating_a: fuseA,
    main_connections: [
      { pad: 'B-', connects_to: 'PACK- (N0, S1 negative busbar)', note: 'Main negative — short thick wire directly from BMS B- pad to S1 NEG busbar' },
      { pad: 'P-', connects_to: 'LOAD- (external negative output)', note: 'Protected negative output to XT60 black lead' },
      { pad: 'PACK+ sense / B+', connects_to: 'S' + S + ' POS busbar (N' + S + ') via balance harness pin B' + S, note: 'BMS senses pack positive through the balance connector B' + S },
      { pad: 'LOAD+', connects_to: 'PACK+ busbar through fuse F1 (' + fuseA + ' A)', note: 'Fuse in series on main positive before XT60 red lead' }
    ],
    pinout: pinout,
    features: ['cell over-voltage protection', 'cell under-voltage protection', 'over-current / short-circuit protection', 'temperature sensing (NTC)', 'passive balancing']
  };


  // ---- Component intake (exact datasheet values are user-supplied; nothing is invented) ----
  function readProfile(key, fields) {
    var raw = args[key];
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    var out = { provided: true, source: 'user-provided ' + key + ' (verify against exact datasheet)' };
    for (var i = 0; i < fields.length; i++) {
      var f = fields[i];
      if (raw[f] !== undefined && raw[f] !== null && raw[f] !== '') {
        var n = Number(raw[f]);
        if (!isFinite(n) || n <= 0) throw new Error(key + '.' + f + ' must be a positive number');
        out[f] = n;
      }
    }
    if (raw.label) out.label = String(raw.label).trim().slice(0, 80);
    return out;
  }
  var compBms = readProfile('bms_profile', ['max_continuous_a', 'max_charge_a', 'min_voltage_v', 'max_voltage_v', 'series_supported', 'peak_a', 'balance_wires']);
  var compFuse = readProfile('fuse_profile', ['rating_a', 'voltage_rating_v', 'interrupt_rating_a', 'time_constant_ms']);
  var compWire = readProfile('wire_profile', ['ampacity_a', 'cross_section_mm2', 'insulation_temp_c']);
  var compConn = readProfile('connector_profile', ['rating_a', 'rating_v']);

  var coordination = [];
  function coord(id, check, status, detail) { coordination.push({ id: id, check: check, status: status, detail: detail }); }

  var requiredCont = maxCont;
  if (compBms) {
    coord('BMS-CONT', 'BMS continuous rating vs cell-limited load', compBms.max_continuous_a >= requiredCont ? 'pass' : 'fail',
      'BMS ' + compBms.max_continuous_a + ' A vs ' + requiredCont + ' A cell-limited estimate (weakest group ' + weakestGroupCells + ' x ' + cellMaxCont + ' A)');
    if (compBms.max_voltage_v !== undefined) coord('BMS-VMAX', 'BMS maximum voltage vs pack full charge', compBms.max_voltage_v >= fullV ? 'pass' : 'fail', 'BMS ' + compBms.max_voltage_v + ' V vs pack ' + fullV + ' V full charge');
    if (compBms.min_voltage_v !== undefined) coord('BMS-VMIN', 'BMS minimum voltage vs pack cutoff', compBms.min_voltage_v <= cutoffV ? 'pass' : 'fail', 'BMS ' + compBms.min_voltage_v + ' V vs pack ' + cutoffV + ' V cutoff');
    if (compBms.series_supported !== undefined) coord('BMS-SERIES', 'BMS series support', compBms.series_supported === S ? 'pass' : 'fail', 'BMS supports ' + compBms.series_supported + 'S; pack is ' + S + 'S');
    if (compBms.max_charge_a !== undefined) coord('BMS-CHARGE', 'Charge current vs BMS charge limit', chargeA <= compBms.max_charge_a ? 'pass' : 'fail', 'planned ' + chargeA + ' A (heuristic) vs BMS ' + compBms.max_charge_a + ' A');
  } else {
    coord('BMS-CONT', 'BMS continuous rating vs cell-limited load', 'unverifiable', 'No BMS selected (heuristic placeholder ' + contA + ' A)');
  }

  if (compFuse) {
    coord('FUSE-BMS', 'Fuse rating vs BMS continuous current', compFuse.rating_a >= contA * 1.25 ? 'pass' : 'fail', 'Fuse ' + compFuse.rating_a + ' A vs required >= ' + round1(contA * 1.25) + ' A (1.25 x placeholder BMS ' + contA + ' A)');
    if (compFuse.voltage_rating_v !== undefined) coord('FUSE-V', 'Fuse voltage rating vs pack full charge', compFuse.voltage_rating_v >= fullV ? 'pass' : 'fail', 'Fuse ' + compFuse.voltage_rating_v + ' V DC vs pack ' + fullV + ' V');
    if (compWire && compWire.ampacity_a !== undefined) coord('FUSE-WIRE', 'Fuse rating vs conductor ampacity', compFuse.rating_a <= compWire.ampacity_a ? 'pass' : 'fail', 'Fuse ' + compFuse.rating_a + ' A vs wire ampacity ' + compWire.ampacity_a + ' A');
    if (compFuse.interrupt_rating_a !== undefined && args.prospective_short_circuit_a !== undefined && args.prospective_short_circuit_a !== null) {
      coord('FUSE-INTERRUPT', 'Fuse interrupt rating vs prospective fault current', compFuse.interrupt_rating_a >= Number(args.prospective_short_circuit_a) ? 'pass' : 'fail', 'Fuse ' + compFuse.interrupt_rating_a + ' A vs prospective ' + Number(args.prospective_short_circuit_a) + ' A');
    } else {
      coord('FUSE-INTERRUPT', 'Fuse interrupt rating vs prospective fault current', 'unverifiable', 'Provide fuse_profile.interrupt_rating_a and prospective_short_circuit_a (fault study)');
    }
  } else {
    coord('FUSE-BMS', 'Fuse rating vs BMS continuous current', 'unverifiable', 'No fuse selected (heuristic placeholder ' + fuseA + ' A)');
  }

  if (compWire) {
    coord('WIRE-LOAD', 'Conductor ampacity vs cell-limited load', compWire.ampacity_a >= requiredCont ? 'pass' : 'fail', 'Wire ' + compWire.ampacity_a + ' A vs ' + requiredCont + ' A');
  } else {
    coord('WIRE-LOAD', 'Conductor ampacity vs cell-limited load', 'unverifiable', 'No wire selected');
  }
  if (compConn) {
    coord('CONN-LOAD', 'Connector rating vs cell-limited load', compConn.rating_a >= requiredCont ? 'pass' : 'fail', 'Connector ' + compConn.rating_a + ' A vs ' + requiredCont + ' A');
    if (compConn.rating_v !== undefined) coord('CONN-V', 'Connector voltage rating vs pack full charge', compConn.rating_v >= fullV ? 'pass' : 'fail', 'Connector ' + compConn.rating_v + ' V vs pack ' + fullV + ' V');
  } else {
    coord('CONN-LOAD', 'Connector rating vs cell-limited load', 'unverifiable', 'No connector selected');
  }
  coord('PROT-COORD', 'Overall protection coordination', 'unverifiable', 'Requires selected BMS + fuse + conductor + connector datasheets, fault-current study and qualified review');

  // ---- First-order thermal estimate (0-D lumped, steady state; NOT a thermal simulation) ----
  var th = (args.thermal && typeof args.thermal === 'object') ? args.thermal : {};
  var thAmbient = th.ambient_c !== undefined ? Number(th.ambient_c) : 25;
  var thH = th.cooling_coefficient_w_per_m2k !== undefined ? Number(th.cooling_coefficient_w_per_m2k) : 5;
  if (!isFinite(thAmbient)) throw new Error('thermal.ambient_c must be a number');
  if (!isFinite(thH) || thH <= 0) throw new Error('thermal.cooling_coefficient_w_per_m2k must be positive');
  var thCurrent = th.current_a !== undefined ? Number(th.current_a) : maxCont;
  if (!isFinite(thCurrent) || thCurrent <= 0) throw new Error('thermal.current_a must be positive');
  var thR = th.effective_resistance_mohm !== undefined ? Number(th.effective_resistance_mohm) : packIr;
  if (!isFinite(thR) || thR <= 0) throw new Error('thermal.effective_resistance_mohm must be positive');
  var thAreaM2 = 2 * ((mech.casing.outer_mm.width * mech.casing.outer_mm.depth) + (mech.casing.outer_mm.width * mech.casing.outer_mm.height) + (mech.casing.outer_mm.depth * mech.casing.outer_mm.height)) / 1e6;
  var thHeatW = thCurrent * thCurrent * (thR / 1000);
  var thDeltaK = thHeatW / (thH * thAreaM2);
  var thMassKg = (usedCells.length * spec.weight_g + weightPreCells()) / 1000;
  var thCp = th.cell_cp_j_per_kgk !== undefined ? Number(th.cell_cp_j_per_kgk) : 1000;
  if (!isFinite(thCp) || thCp <= 0) throw new Error('thermal.cell_cp_j_per_kgk must be positive');
  var thTauS = (thMassKg * thCp) / (thH * thAreaM2);
  var thermal = {
    status: 'FIRST-ORDER LUMPED ESTIMATE ONLY — not a thermal simulation, no cell-level gradient, no runaway or ageing model',
    current_a: round1(thCurrent),
    effective_resistance_mohm: round1(thR),
    resistance_basis: th.effective_resistance_mohm !== undefined ? 'user-provided effective resistance' : 'cell-side pack IR only (excludes interconnects, welds, fuse, BMS, wiring and contact resistance -> under-estimates heating)',
    heat_generation_w: round2(thHeatW),
    surface_area_m2: round3(thAreaM2),
    cooling_coefficient_w_per_m2k: thH,
    ambient_c: thAmbient,
    steady_state_delta_k: round1(thDeltaK),
    steady_state_cell_c: round1(thAmbient + thDeltaK),
    thermal_mass_kg: round2(thMassKg),
    thermal_time_constant_s: Math.round(thTauS),
    assumptions: [
      'Uniform cell temperature (single lumped node); no hot spots, no cell-to-cell gradient',
      'Steady state: heat generated equals heat removed by convection only (h = ' + thH + ' W/m2K, assumed)',
      'Convection from casing outer surface ' + round3(thAreaM2) + ' m2; no conduction to mounts, no forced air',
      'Heat source I^2 R with R = ' + round1(thR) + ' mOhm (' + (th.effective_resistance_mohm !== undefined ? 'user value' : 'cell-side IR only') + ')',
      'No temperature dependence of resistance, no SOC dependence, no ageing, no thermal runaway or propagation',
      'Thermal mass ' + round2(thMassKg) + ' kg with cp ' + thCp + ' J/kgK (assumed)'
    ],
    note: 'Use only as a rough sanity check. Validate with measured temperature rise under the exact duty cycle, cooling and cell datasheet limits.'
  };

  // Helper used by the thermal mass above (cells + holders + casing + BMS/wiring, excluding nickel).
  function weightPreCells() {
    return Math.round((mech.pack_dimensions_mm.width * mech.pack_dimensions_mm.depth * 5 / 1000) * 1.05) + mech.casing.estimated_mass_g + 70 + 95;
  }


  // ---- First-order current sharing inside each parallel group (ideal DC, equal OCV) ----
  var shareCurrent = (args.discharge_current_a !== undefined && args.discharge_current_a !== null) ? Number(args.discharge_current_a) : maxCont;
  if (!isFinite(shareCurrent) || shareCurrent <= 0) throw new Error('discharge_current_a must be positive');
  var groupConductance = 0;
  var groupShare = [];
  for (var gsi = 0; gsi < groups.length; gsi++) {
    var gcond = 0;
    for (var gc = 0; gc < groups[gsi].cells.length; gc++) gcond += 1 / groups[gsi].cells[gc].internal_resistance_mohm;
    groupConductance += gcond;
    groupShare.push({ index: groups[gsi].index, conductance: gcond, equivalent_ir_mohm: round2(1 / gcond) });
  }
  // Series string: group resistances add. (1/sum G would be the parallel value and is wrong here.)
  var shareReq = packIr;
  var shareCells = [];
  var worstCell = null;
  for (var sg = 0; sg < groups.length; sg++) {
    var sgCond = groupShare[sg].conductance;
    for (var sc = 0; sc < groups[sg].cells.length; sc++) {
      var sCell = groups[sg].cells[sc];
      var cellI = shareCurrent * (1 / sCell.internal_resistance_mohm) / sgCond;
      var rec = {
        cell_id: sCell.id,
        group: groups[sg].index,
        internal_resistance_mohm: sCell.internal_resistance_mohm,
        current_a: round2(cellI),
        share_of_pack_pct: round1((cellI / shareCurrent) * 100),
        power_w: round2(cellI * cellI * sCell.internal_resistance_mohm / 1000)
      };
      shareCells.push(rec);
      if (!worstCell || cellI > worstCell.current_a_raw) { rec.current_a_raw = cellI; worstCell = rec; }
    }
  }
  var shareCurrents = shareCells.map(function (x) { return x.current_a; });
  var shareMax = Math.max.apply(null, shareCurrents);
  var shareMin = Math.min.apply(null, shareCurrents);
  var shareMean = round2(shareCurrents.reduce(function (a, b) { return a + b; }, 0) / shareCurrents.length);
  var cellsOverLimit = shareCells.filter(function (x) { return x.current_a > cellMaxCont + 1e-9; }).length;
  for (var swc = 0; swc < shareCells.length; swc++) delete shareCells[swc].current_a_raw;
  var currentSharing = {
    status: 'FIRST-ORDER IDEAL DC ESTIMATE ONLY — equal OCV/SOC/temperature assumed; excludes interconnect, weld, fuse, BMS, wiring and contact resistance',
    discharge_current_a: round1(shareCurrent),
    pack_equivalent_ir_mohm: round2(shareReq),
    pack_voltage_sag_v: round2(shareCurrent * shareReq / 1000),
    cell_limit_a: cellMaxCont,
    per_cell_current: { min_a: shareMin, mean_a: shareMean, max_a: shareMax, max_over_mean_ratio: round2(shareMax / Math.max(0.01, shareMean)), spread_a: round2(shareMax - shareMin) },
    cells_over_limit: cellsOverLimit,
    worst_cell: worstCell ? { cell_id: worstCell.cell_id, group: worstCell.group, current_a: worstCell.current_a, internal_resistance_mohm: worstCell.internal_resistance_mohm } : null,
    group_equivalent_ir_mohm: groupShare.map(function (g) { return { group: g.index, equivalent_ir_mohm: g.equivalent_ir_mohm }; }),
    cells: shareCells,
    assumptions: [
      'All cells share the same open-circuit voltage, SOC and temperature; only ohmic IR differences split current',
      'Parallel group cells split current in inverse proportion to their DCIR (conductance model)',
      'Resistance is constant (no temperature or SOC dependence); no interconnect/weld/BMS/fuse/wire losses',
      'No transients, no BMS current limiting, no cell protection dynamics'
    ],
    note: 'Use to spot severe IR imbalance before paralleling. With equal IR every cell carries I_total / P. Validate against measured DCIR at a defined SOC/temperature.'
  };
  coord('CELL-SHARING', 'Per-cell current vs cell continuous limit', cellsOverLimit > 0 ? 'fail' : 'pass',
    'At ' + round1(shareCurrent) + ' A: max cell ' + shareMax + ' A (' + (worstCell ? worstCell.cell_id : '-') + ') vs limit ' + cellMaxCont + ' A; ' + cellsOverLimit + ' cell(s) over');

  var coordinationPass = coordination.filter(function (x) { return x.status === 'pass'; }).length;
  var coordinationFail = coordination.filter(function (x) { return x.status === 'fail'; }).length;
  var coordinationUnverified = coordination.filter(function (x) { return x.status === 'unverifiable'; }).length;

  // Nickel strip current rating / layers (conservative: 8 A/mm2 continuous in free air)
  var nickelStripWidth = 8, nickelStripThickness = 0.15, nickelCurrentDensity = 8;
  var singleStripRating = round1(nickelStripWidth * nickelStripThickness * nickelCurrentDensity);
  var nickelLayers = Math.max(1, Math.ceil(contA / singleStripRating));
  var copperEquivalentArea = round2((contA / nickelCurrentDensity) * 1.0);

  // Netlist
  var nets = [];
  for (var nk = 0; nk <= S; nk++) {
    var netName, netConnects = [], netPlane;
    if (nk === 0) {
      netName = 'N0 — PACK- / B0';
      netPlane = 'bottom';
      netConnects = ['S1 NEG busbar (all S1 cell negative terminals)', 'BMS main B- pad', 'BMS balance connector pin 1 (B0)', 'Main negative lead (through BMS P- to LOAD-)'];
    } else if (nk === S) {
      netName = 'N' + S + ' — PACK+ / B' + S;
      netPlane = (S % 2 === 1) ? 'top' : 'bottom';
      netConnects = ['S' + S + ' POS busbar (all S' + S + ' cell positive terminals)', 'BMS balance connector pin ' + (S + 1) + ' (B' + S + ')', 'Fuse F1 (' + fuseA + ' A) input; fuse output = LOAD+ (XT60 red lead)'];
    } else {
      netName = 'N' + nk + ' — junction S' + nk + '+' + ' / S' + (nk + 1) + '-' + ' / B' + nk;
      netPlane = (nk % 2 === 1) ? 'top' : 'bottom';
      netConnects = ['S' + nk + ' POS busbar (drain)', 'S' + (nk + 1) + ' NEG busbar (source)', 'BMS balance connector pin ' + (nk + 1) + ' (B' + nk + ')'];
    }
    nets.push({ index: nk, net: 'N' + nk, name: netName, plane: netPlane, connections: netConnects, bms_pin: nk + 1, bms_signal: 'B' + nk });
  }

  // Interconnect schedule (nickel strips)
  var interconnects = [];
  for (gi = 0; gi < S; gi++) {
    var gnum = gi + 1;
    var gCells = groups[gi].cells;
    interconnects.push({
      id: 'BB-S' + gnum + '-TOP',
      type: 'parallel busbar',
      plane: 'top',
      net: 'N' + (groups[gi].positive_plane === 'top' ? gnum : gnum - 1),
      polarity: groups[gi].positive_plane === 'top' ? '+' : '-',
      groups: ['S' + gnum],
      cells: gCells.map(function (x) { return x.id; }),
      length_mm: round1((P - 1) * spec.pitch_mm + 12),
      width_mm: 8,
      thickness_mm: 0.15,
      note: 'Joins all top terminals of S' + gnum + ' cells in parallel'
    });
    interconnects.push({
      id: 'BB-S' + gnum + '-BOTTOM',
      type: 'parallel busbar',
      plane: 'bottom',
      net: 'N' + (groups[gi].positive_plane === 'bottom' ? gnum : gnum - 1),
      polarity: groups[gi].positive_plane === 'bottom' ? '+' : '-',
      groups: ['S' + gnum],
      cells: gCells.map(function (x) { return x.id; }),
      length_mm: round1((P - 1) * spec.pitch_mm + 12),
      width_mm: 8,
      thickness_mm: 0.15,
      note: 'Joins all bottom terminals of S' + gnum + ' cells in parallel'
    });
  }
  var LINK_OVERLAP_MM = 4;
  for (var lk = 1; lk < S; lk++) {
    var plane = (lk % 2 === 1) ? 'top' : 'bottom';
    var lpA = posByGroup[lk], lpB = posByGroup[lk + 1];
    var sameRowLink = lpA.layout_row === lpB.layout_row;
    var centerDist = sameRowLink ? mech.block_width_mm : mech.block_length_mm;
    // Along a row the busbar is long in the link direction; across rows the busbar is only
    // 8 mm deep, so the link is extended to overlap each busbar edge by LINK_OVERLAP_MM.
    var linkLenMm = round1(centerDist + (sameRowLink ? 0 : 2 * LINK_OVERLAP_MM));
    interconnects.push({
      id: 'LINK-N' + lk,
      type: 'series link',
      plane: plane,
      net: 'N' + lk,
      groups: ['S' + lk, 'S' + (lk + 1)],
      cells: [],
      orientation: sameRowLink ? 'horizontal (same row)' : 'vertical (row wrap)',
      center_distance_mm: centerDist,
      length_mm: linkLenMm,
      width_mm: 8,
      thickness_mm: 0.15,
      note: 'Connects S' + lk + ' POS busbar to S' + (lk + 1) + ' NEG busbar on the ' + plane + ' plane (' + (sameRowLink ? 'horizontal' : 'vertical') + ', ' + linkLenMm + ' mm); BMS balance tap B' + lk + ' attaches here'
    });
  }
  // End tags
  interconnects.push({ id: 'MAIN-NEG', type: 'main tap', plane: 'bottom', net: 'N0', groups: ['S1'], cells: [], length_mm: 0, width_mm: 0, thickness_mm: 0, note: 'Main negative lead (' + selectWireAwg(contA).awg + ' AWG black, 160 mm) from S1 NEG busbar to BMS B-' });
  interconnects.push({ id: 'MAIN-POS', type: 'main tap', plane: (S % 2 === 1) ? 'top' : 'bottom', net: 'N' + S, groups: ['S' + S], cells: [], length_mm: 0, width_mm: 0, thickness_mm: 0, note: 'Main positive lead (' + selectWireAwg(contA).awg + ' AWG red, 160 mm) from S' + S + ' POS busbar to fuse F1 (' + fuseA + ' A) then LOAD+/XT60 red' });

  for (var ixc = 0; ixc < interconnects.length; ixc++) {
    var icx = interconnects[ixc];
    if (icx.type === 'main tap') { icx.layers = 0; icx.total_length_mm = 0; }
    else { icx.layers = nickelLayers; icx.total_length_mm = round1(icx.length_mm * nickelLayers); }
  }
  // labels
  var labelSheet = usedCells.map(function (x) {
    return {
      cell_id: x.id,
      placement_code: x.label,
      group: 'S' + x.group_index,
      group_index: x.group_index,
      positive_up: x.group_index % 2 === 1,
      layout_row: x.layout_row,
      layout_col: x.layout_col,
      parallel_position: x.parallel_position,
      capacity_mah: x.capacity_mah,
      internal_resistance_mohm: x.internal_resistance_mohm,
      placement: x.placement,
      line1: x.id + '  |  ' + x.label,
      line2: x.capacity_mah + ' mAh  |  IR ' + x.internal_resistance_mohm + ' mOhm',
      line3: 'S' + x.group_index + ' P' + x.parallel_position + '  |  row ' + x.layout_row + ' col ' + x.layout_col
    };
  });

  var projectName = String(args.project_name || 'Battery Pack').trim().slice(0, 80);
  var revision = String(args.revision || 'A').trim().slice(0, 12);
  var dateStr = nowIsoDate();

  var capRange = minCapCell === maxCapCell ? String(minCapCell) : (minCapCell + '-' + maxCapCell);
  var usedIrs = usedCells.map(function (x) { return x.internal_resistance_mohm; });
  var minIr = Math.min.apply(null, usedIrs), maxIr = Math.max.apply(null, usedIrs);

  // weight estimate
  var parallelStripW = round1((P - 1) * spec.pitch_mm + 12);
  var nickelBaseMmW = 0;
  for (var nbi = 0; nbi < interconnects.length; nbi++) {
    if (interconnects[nbi].type !== 'main tap') nickelBaseMmW += interconnects[nbi].length_mm;
  }
  var totalNickelMmWasteW = nickelBaseMmW * 1.15 * nickelLayers;
  var totalNickelM = Math.ceil(totalNickelMmWasteW / 100) / 10;
  var nickelSpec = {
    strip_width_mm: nickelStripWidth,
    strip_thickness_mm: nickelStripThickness,
    current_density_a_per_mm2: nickelCurrentDensity,
    single_strip_rating_a: singleStripRating,
    continuous_current_a: contA,
    recommended_layers: nickelLayers,
    total_length_m: totalNickelM,
    rating_status: 'PRELIMINARY arithmetic screening only — NOT verified ampacity or electrothermal rating',
    note: 'Preliminary current-density screening only (assumes 8 A/mm2 free-air for 8 x 0.15 mm pure nickel; not a conductor rating). Stacking ' + nickelLayers + ' layer(s) per busbar/link is an unverified placeholder; validate strip cross-section (' + copperEquivalentArea + ' mm2 copper-equivalent area), weld/contact resistance, temperature rise, cooling and duty cycle with a qualified engineer and measurements.'
  };
  var chargerSpec = {
    chemistry: 'Li-ion',
    cells_series: S,
    cc_cv_voltage_v: fullV,
    max_charge_current_a: chargeA,
    estimated_charge_time_h: round2(capacityAh / Math.max(0.1, chargeA)),
    selection_status: 'placeholder recommendation — verify exact charger and BMS charge limits',
    time_estimate_note: 'Simplified Ah / CC-current quotient only; CC-CV taper, temperature, balancing and BMS interruptions are not modelled.',
    note: 'Preliminary recommendation: verify charger chemistry, ' + S + 'S CC/CV voltage (' + fullV + ' V) and current limit <= ' + chargeA + ' A against exact cell and BMS datasheets. Estimated time is a lower-order estimate, not a runtime prediction.'
  };
  var weight = {
    cells_g: Math.round(usedCells.length * spec.weight_g),
    holders_g: Math.round((mech.pack_dimensions_mm.width * mech.pack_dimensions_mm.depth * 5 / 1000) * 1.05),
    casing_g: mech.casing.estimated_mass_g,
    nickel_g: Math.round(totalNickelMmWasteW * 8 * 0.15 * 8.9e-3),
    bms_g: 70,
    wires_connectors_g: 95,
    total_g: 0,
    note: 'Estimated mass; verify final assembly on scale'
  };
  weight.total_g = weight.cells_g + weight.holders_g + weight.casing_g + weight.nickel_g + weight.bms_g + weight.wires_connectors_g;
  weight.total_kg = round2(weight.total_g / 1000);

  // warnings/provenance
  var minIrUsed = Math.min.apply(null, usedIrs);
  var maxIrUsed = Math.max.apply(null, usedIrs);
  var warnings = [
    'DESIGN STATUS: ESTIMATE — preliminary concept/estimate only; NOT construction-approved. Do not build from this output without qualified engineering review and exact datasheets.',
    'Cell profile: ' + cellProfileSource + (cellProfileIsGeneric ? ' — values are generic assumptions, not a manufacturer datasheet; provide cell_profile for traceable limits.' : ''),
    'BMS, fuse, connector, cable and charge current are heuristic placeholders, not selected hardware; verify exact datasheets, protection coordination and terminal/pinout documentation.',
    'Nickel strip layer count is preliminary arithmetic screening only, not verified ampacity; weld/contact resistance, temperature rise, cooling and duty cycle are not modelled.',
    'No electrothermal (coupled), cell-level thermal-gradient or ageing model is implemented; only a first-order lumped steady-state thermal estimate is provided (not a thermal simulation) and no runtime, thermal-runaway or usable-energy prediction is provided.',
    'Pack capacity/energy are nominal estimates; usable energy under load, temperature and ageing is not calculated.',
    'IR is recorded and summarised only; grouping optimises capacity and does not match or constrain DCIR.',
    'STL export is a multi-part assembly visualisation mesh, not a single watertight printable enclosure; casing/BMS/fuse geometry is simplified placeholder.',
    'BMS compartment, fuse/connector footprints and wire routes are conceptual overlays, not a verified mechanical/thermal design; verify real component envelopes, mounting, clearances, isolation and heat path.',
    'Assembly steps are verification gates/checklists only; exact cell and BMS manufacturer procedures and qualified review are required.'
  ];
  if (minIrUsed !== maxIrUsed && (maxIrUsed - minIrUsed) > Math.max(2, 0.25 * minIrUsed)) {
    warnings.push('Cell IR spread ' + minIrUsed + '-' + maxIrUsed + ' mOhm detected; grouping does not optimise IR — review current sharing before paralleling.');
  }
  if (cellProfileIsGeneric) {
    warnings.push('Generic 21700 voltage/current/geometry values used (nominal 3.6 V, max 4.2 V, min 2.5 V, 8 A continuous assumption). Replace with exact datasheet-backed cell_profile.');
  }
  if (!cellProfileIsGeneric && spec.assumed_fields.length > 0) {
    warnings.push('CELL PROFILE: these values were not supplied and are assumed: ' + spec.assumed_fields.map(function (name) { return name + '=' + spec[name]; }).join(', ') + '. Replace them with exact datasheet values.');
  }
  if (contA < maxCont || fuseA < contA * 1.25) {
    warnings.push('PLACEHOLDER LIMIT: the cells allow ' + maxCont + ' A, but the placeholder list ends at BMS ' + contA + ' A / fuse ' + fuseA + ' A. These two values are not matched to each other or to the pack; select both from exact datasheets.');
  }
  if (cellsOverLimit > 0) {
    warnings.push('CURRENT SHARING: ' + cellsOverLimit + ' cell(s) exceed the ' + cellMaxCont + ' A cell profile limit at ' + round1(shareCurrent) + ' A pack current (max ' + shareMax + ' A on ' + (worstCell ? worstCell.cell_id : '-') + '). IR imbalance must be corrected before paralleling.');
  }
  if (contA > maxCont) {
    warnings.push('BMS placeholder ' + contA + ' A exceeds the ' + maxCont + ' A cell-limited estimate: at ' + contA + ' A each cell would carry ' + round1(contA / weakestGroupCells) + ' A vs the ' + cellMaxCont + ' A profile limit. Select a BMS rated for the real limit or lower the load.');
  }
  if (nickelLayers > 2) {
    warnings.push('NICKEL: ' + nickelLayers + ' stacked layers are arithmetic screening only; stacking more than 2 layers is difficult to weld reliably and shares current unevenly. Consider a Ni-Cu sandwich or copper busbar of at least ' + copperEquivalentArea + ' mm2.');
  }
  if (fullV > 60) {
    warnings.push('VOLTAGE: full charge ' + fullV + ' V exceeds the common 60 V DC boundary; confirm the target standard, insulation, clearance and connector ratings before use.');
  }
  var groupIrSpread = Math.max.apply(null, groups.map(function (g) { return g.equivalent_ir_mohm; })) / Math.max(0.001, Math.min.apply(null, groups.map(function (g) { return g.equivalent_ir_mohm; })));
  if (groupIrSpread > 1.2) {
    warnings.push('IR SPREAD: group equivalent IR varies by ' + round2(groupIrSpread) + 'x; current sharing is uneven. Match cells by measured DCIR before paralleling.');
  }
  if (coordinationFail > 0) {
    warnings.push('PROTECTION COORDINATION: ' + coordinationFail + ' check(s) FAILED against supplied component data (' + coordination.filter(function (x) { return x.status === 'fail'; }).map(function (x) { return x.id; }).join(', ') + '). Do not build until resolved by a qualified engineer.');
  }
  if (coordinationUnverified > 0) {
    warnings.push('PROTECTION COORDINATION: ' + coordinationUnverified + ' of ' + coordination.length + ' checks unverifiable (' + coordinationPass + ' pass, ' + coordinationFail + ' fail) because BMS/fuse/conductor/connector are placeholders or fault data is missing.');
  }
  warnings.push('THERMAL: first-order lumped estimate only (' + thermal.heat_generation_w + ' W at ' + thermal.current_a + ' A -> ~' + thermal.steady_state_delta_k + ' K rise, ~' + thermal.steady_state_cell_c + ' degC surface lumped) with assumed convection; NOT a thermal simulation, no cell gradient, no runaway/ageing. Validate by measurement.');
  if (thermal.steady_state_delta_k > 30) {
    warnings.push('THERMAL: estimated rise ' + thermal.steady_state_delta_k + ' K is high; verify cooling, duty cycle, current limit and cell temperature limits with a qualified engineer.');
  }

  // assembly steps — verification checklist only (no generic construction instructions)
  var steps = [];
  steps.push({ step: 1, title: 'STOP — obtain exact cell and BMS data before any build', detail: 'This is a preliminary estimate and verification checklist, not an approved build procedure. Obtain the exact cell datasheet/model and selected BMS datasheet. Record measured OCV and DCIR with temperature, SOC/rest conditions and test method. Do not use generic voltage ranges or assumed IR as acceptance criteria.' });
  steps.push({ step: 2, title: 'Verify uniform topology (' + S + 'S' + P + 'P)', detail: 'Confirm every series group contains exactly ' + P + ' cells from the cell assignment table. A non-uniform configuration is invalid and must not be assembled. Verify cell IDs, labels, group membership and polarity against the table.' });
  steps.push({ step: 3, title: 'Interconnect plan — qualified engineering review required', detail: 'Use the interconnect schedule and cell assignment table. The nickel layer count is preliminary screening only; a qualified engineer must validate conductor cross-section, weld/contact resistance, temperature rise, cooling, insulation and mechanical loads before fabrication.' });
  steps.push({ step: 4, title: 'Mechanical fit — verify against purchased parts and tolerances', detail: 'Pack/casing dimensions, holder and BMS compartment are simplified estimates without tolerances, collisions or tolerance stack-up validation. Verify enclosure, holder, BMS/fuse/connector footprints, clearances, venting and mounting against real parts/CAD before cutting or printing.' });
  steps.push({ step: 5, title: 'Series links and insulation — follow exact netlist and approved procedure', detail: 'Follow netlist N0..N' + S + ' and interconnect IDs; confirm polarity and plane for every link. Use qualified assembly and insulation procedures for the selected materials. Do not rely on generic voltage assumptions or unverified tool settings.' });
  steps.push({ step: 6, title: 'Electrical verification — record actual measurements', detail: 'Measure each series group/junction and record actual values at known SOC and temperature. Compare against the exact cell datasheet, BMS limits and a written acceptance plan prepared by a qualified engineer; stop if any measurement is outside plan limits.' });
  steps.push({ step: 7, title: 'BMS and balance harness — exact manufacturer wiring required', detail: 'Do NOT use a generic B0..BS plug-in order. Wire the balance/main harness exactly according to the selected BMS manufacturer wiring diagram and terminal names. Have a qualified engineer review and verify pinout/continuity before connecting anything to the BMS.' });
  steps.push({ step: 8, title: 'Final assembly, insulation and enclosure — qualified inspection', detail: 'Install the NTC and main fuse/connector per exact component datasheets and thermal/enclosure design. Inspect creepage/clearance, insulation, strain relief, fastener torque and venting; record as-built measurements, revision and unresolved deviations.' });
  steps.push({ step: 9, title: 'Validation and release gate — not construction-approved', detail: 'Perform planned electrical, thermal, insulation, BMS protection, charger and enclosure tests prepared by a qualified engineer. This estimate must not be used for construction or release until validation evidence and sign-off are complete.' });

  var plan = {
    schema: 'battery-packer-plan/2.3',
    engine_version: ENGINE_VERSION,
    plugin_version: PLUGIN_VERSION,
    design_status: 'estimate',
    design_status_label: 'PRELIMINARY ESTIMATE — NOT CONSTRUCTION-APPROVED',
    design_status_note: 'Preliminary concept/estimate only. Requires exact cell and BMS datasheets, component selection, electrical/protection/thermal validation, mechanical tolerance checks and qualified engineering review before any construction.',
    model_fidelity: {
      electrical: 'first-order ideal DC cell-side estimate with static DCIR current sharing; excludes interconnect, weld, fuse, BMS, wiring and contact resistance; no OCV/SOC dynamics',
      thermal: 'first-order lumped steady-state estimate only (assumed convection, uniform cell temperature); no cell-level gradient, no electrothermal coupling, no runaway model',
      ageing: 'not implemented',
      grouping: 'uniform SxP capacity grouping' + (irSwaps > 0 ? ' with deterministic IR-balancing swaps (' + irSwaps + ')' : ' (no IR-balancing swap improved the worst group)') + '; OCV not considered',
      mechanical: 'simplified visual estimate; no tolerance stack-up or collision validation',
      three_d: 'assembly visualisation only; not manufacturing CAD'
    },
    provenance: {
      cell_profile: cellProfileSource,
      component_library: 'none — BMS/fuse/connector/cable values are heuristic placeholders',
      input_cells: N
    },
    project: {
      name: projectName,
      revision: revision,
      revision_label: 'Rev ' + revision,
      date: dateStr,
      generated_at: nowIsoStamp(),
      revision_history: [{ revision: revision, date: dateStr, description: 'Initial design generated by Battery Pack Builder plugin v' + PLUGIN_VERSION }],
      assumptions: [
        cellProfileIsGeneric ? 'Generic 21700 profile defaults: nominal 3.6 V, full 4.2 V, cutoff 2.5 V, 8 A continuous assumption, 21.2 x 70.5 mm, pitch 22.5 mm, holder 74 mm — assumptions, not a datasheet; override via cell_profile' : 'Cell values: ' + cellProfileSource,
        'Uniform SxP topology: every series group contains exactly P cells; extra cells are unused spares',
        'Holder, casing, weight, BMS/fuse/connector and charge values are simplified estimates/placeholders; verify against exact datasheets and purchased parts',
        'Capacity matching uses conservative group capacity = cells in group x smallest cell capacity in that group; IR is recorded but not optimised',
        'No thermal/electrothermal/ageing model; no usable-energy or runtime prediction'
      ]
    },
    inputs: {
      total_cells_available: N,
      cell_model: args.cell_model || '21700',
      target_voltage_v: tv,
      requested_series: args.series_count !== undefined && args.series_count !== null ? args.series_count : null,
      max_cell_difference_mah: maxCellDiff,
      max_pack_difference_mah: maxPackDiff,
      capacity_target_mah: args.capacity_target !== undefined && args.capacity_target !== null ? args.capacity_target : null
    },
    cellSpec: spec,
    configuration: {
      series: S,
      parallel: P,
      cells_used: usedCells.length,
      cells_spare: discardedCells.length,
      nominal_v: nominalV,
      full_charge_v: fullV,
      cutoff_v: cutoffV,
      recommended_cutoff_v: recCutoffV,
      capacity_mah: packDesignCap,
      sum_capacity_mah: totalPackCap,
      capacity_ah: capacityAh,
      energy_wh: energyWh,
      pack_ir_mohm: packIr,
      max_continuous_a: round1(maxCont),
      bms_continuous_a: contA,
      cell_max_continuous_a: cellMaxCont,
      weakest_group_cells: weakestGroupCells,
      current_limit_basis: 'weakest actual group cell count x cell_profile.max_continuous_a (heuristic cell limit)',
      charge_current_a: chargeA,
      cell_capacity_range_mah: capRange,
      cell_ir_range_mohm: minIr === maxIr ? String(minIr) : (minIr + '-' + maxIr),
      charger_recommended: 'Li-ion ' + S + 'S CC/CV charger, ' + fullV + ' V max, <= ' + chargeA + ' A (approx ' + round2(capacityAh / Math.max(0.1, chargeA)) + ' h)',
      auto_selected_series: ch.auto
    },
    alternatives: alternatives,
    usedCells: usedCells,
    discardedCells: discardedCells,
    groups: groups,
    nets: nets,
    interconnects: interconnects,
    bms: bms,
    protection_coordination: {
      status: coordinationFail > 0 ? 'FAIL' : (coordinationPass > 0 ? 'PARTIAL' : 'UNVERIFIABLE'),
      summary: coordinationPass + ' pass / ' + coordinationFail + ' fail / ' + coordinationUnverified + ' unverifiable of ' + coordination.length,
      components_supplied: { bms: !!compBms, fuse: !!compFuse, wire: !!compWire, connector: !!compConn },
      note: 'Checks compare supplied datasheet values against this plan. Missing component data is reported as unverifiable, never assumed to pass.',
      checks: coordination
    },
    ir_balancing: {
      applied: irSwaps > 0,
      swaps: irSwaps,
      max_group_ir_before_mohm: round2(irBefore),
      max_group_ir_after_mohm: round2(irAfter),
      note: 'Cells are capacity-grouped first, then swapped between groups to reduce the worst group equivalent IR while keeping capacity delta and pack spread limits. DCIR is still not the primary objective and OCV is not considered.'
    },
    current_sharing: currentSharing,
    thermal_estimate: thermal,
    nickel: nickelSpec,
    charger: chargerSpec,
    mechanical: mech,
    weight_estimate: weight,
    labels: labelSheet,
    assembly_steps: steps,
    warnings: warnings,
    checks: {
      voltage_feasible: true,
      series_count: S,
      parallel_count: P,
      cells_accounted: usedCells.length + discardedCells.length === N
    }
  };
  plan.bom = computeBom(plan);
  plan.cell_connections = buildCellConnectionRows(plan);
  return plan;
}

/* Legacy-compatible pack_cells implementation returning v1.1-shaped result */
function packCellsCompat(seriesCount, capacities, maxPackDifferential, maxDifferenceBetweenPacks, capacityTarget, verbose) {
  if (!seriesCount || seriesCount <= 0) throw new Error('series_count must be positive');
  if (!capacities || !Array.isArray(capacities) || capacities.length === 0) throw new Error('capacities must be a non-empty array');
  if (!maxPackDifferential || maxPackDifferential <= 0) throw new Error('max_cell_difference_mah must be positive');
  if (!maxDifferenceBetweenPacks || maxDifferenceBetweenPacks <= 0) throw new Error('max_pack_difference_mah must be positive');
  var N = capacities.length;
  var S = Number(seriesCount);
  if (!isFinite(S) || Math.floor(S) !== S || S < 1 || S > N) throw new Error('series_count must be an integer between 1 and number of cells (' + N + ')');
  var cells = capacities.map(function (v, i) {
    var n = Number(v);
    if (!isFinite(n) || n <= 0 || Math.floor(n) !== n) throw new Error('capacities[' + i + '] must be a positive integer');
    return { id: 'C' + padNum(i + 1, 3), capacity_mah: n, internal_resistance_mohm: 12 };
  });
  var packed = packSeriesGroups(cells, S, maxPackDifferential, maxDifferenceBetweenPacks, capacityTarget);
  if (!packed) return { valid: false, message: 'No valid pack configuration found.' };
  var used = packed.used;
  var discarded = packed.discarded;
  var expectedP = Math.floor(N / S);
  var groupCaps = used.map(function (g) { return groupDesignCapacity(g); });
  var delta = Math.max.apply(null, groupCaps) - Math.min.apply(null, groupCaps);
  var percentage = Math.max.apply(null, groupCaps) > 0 ? round1((delta / Math.max.apply(null, groupCaps)) * 100) : 0;
  var minCap = Math.min.apply(null, groupCaps);
  var ampHours = round2(minCap / 1000);
  var wattHours = Math.round(3.6 * S * ampHours);
  var totalCells = used.reduce(function (s, g) { return s + g.length; }, 0);
  var packs = used.map(function (g, i) {
    var caps = g.map(function (c) { return c.capacity_mah; }).sort(function (a, b) { return a - b; });
    return { index: i, capacity: groupDesignCapacity(g), delta: caps[caps.length - 1] - caps[0], cells: caps.slice().reverse() };
  });
  var verboseText = '';
  if (verbose) {
    verboseText = packs.map(function (p, i) {
      var capsAsc = used[i].map(function (c) { return c.capacity_mah; }).sort(function (a, b) { return a - b; });
      var d = capsAsc[capsAsc.length - 1] - capsAsc[0];
      var pct = round1((d / capsAsc[capsAsc.length - 1]) * 100);
      return 'Pack ' + i + ' (Capacity: ' + p.capacity + ' mAh: Delta: ' + d + ' mAh (' + pct + '%)): ' + JSON.stringify(capsAsc);
    }).join('\n') + '\n';
  }
  var discardedCaps = discarded.map(function (c) { return c.capacity_mah; }).sort(function (a, b) { return b - a; });
  var result = {
    valid: true,
    message: 'Pack is valid. Created ' + S + 'S ' + ampHours + ' Ah (' + wattHours + ' Wh) battery pack.',
    seriesCount: S,
    ampHours: ampHours,
    wattHours: wattHours,
    maxDelta: delta,
    deltaPercentage: percentage,
    totalCells: totalCells,
    totalAvailable: N,
    discardedCount: discarded.length,
    discardedCells: discardedCaps,
    packs: packs,
    verboseText: verboseText
  };
  if (verbose) {
    result.maxDeltaText = 'Maximum capacity delta between packs is ' + delta + ' (' + percentage + '%)';
    result.totalText = 'Total Cells: ' + totalCells + ' / ' + N;
    result.discardedText = 'Discarded Cells: ' + discarded.length + ' -> ' + JSON.stringify(discardedCaps);
  }
  return result;
}

function validatePackCompat(packs, maxPackDifferential, maxDifferenceBetweenPacks, seriesCount) {
  if (!packs || !Array.isArray(packs) || packs.length < seriesCount) return { valid: false, message: 'Not enough packs: need ' + seriesCount };
  var minCap = Infinity, maxCap = 0;
  var message = '';
  var expectedP = Array.isArray(packs[0]) ? packs[0].length : 0;
  if (expectedP < 1) return { valid: false, message: 'Pack 0 is empty' };
  for (var key = 0; key < seriesCount; key++) {
    var pack = packs[key];
    if (!pack || !Array.isArray(pack) || pack.length === 0) return { valid: false, message: 'Pack ' + key + ' is empty' };
    if (pack.length !== expectedP) return { valid: false, message: 'Non-uniform topology: pack 0 has ' + expectedP + ' cells, pack ' + key + ' has ' + pack.length + '; standard SxP requires every series group to have the same parallel count' };
    var sorted = pack.map(Number).sort(function (a, b) { return a - b; });
    for (var v = 0; v < sorted.length; v++) if (!isFinite(sorted[v]) || sorted[v] <= 0) return { valid: false, message: 'Invalid capacity in pack ' + key };
    var packDelta = sorted[sorted.length - 1] - sorted[0];
    var percentage = sorted[0] > 0 ? round3((packDelta / sorted[sorted.length - 1]) * 100) : 0;
    var mAh = sorted.length * sorted[0];
    if (packDelta > maxPackDifferential) {
      return { valid: false, message: 'Pack ' + key + ' cell capacity delta ' + packDelta + ' mAh exceeds max_pack_differential ' + maxPackDifferential + ' mAh' };
    }
    message += 'Pack ' + key + ' (Capacity: ' + mAh + ' mAh: Delta: ' + packDelta + ' mAh (' + percentage + '%)): ' + JSON.stringify(sorted) + '\n';
    if (mAh < minCap) minCap = mAh;
    if (mAh > maxCap) maxCap = mAh;
  }
  var spread = maxCap - minCap;
  if (spread > maxDifferenceBetweenPacks) {
    return { valid: false, message: 'Pack capacity spread ' + spread + ' mAh exceeds max_difference_between_packs ' + maxDifferenceBetweenPacks + ' mAh' };
  }
  return { valid: true, message: message };
}
module.exports = { ENGINE_VERSION, PLUGIN_VERSION, CELL_SPECS, getCellSpec, normalizeCellsInput, evaluateAlternatives, chooseSeriesCount, groupDesignCapacity, groupSumCapacity, groupDelta, groupEquivalentIr, groupAvgIr, findWindow, validateGroupList, packSeriesGroups, balanceGroupsByIr, computeMechanical, buildCellConnectionRows, computeBom, buildPlan, packCellsCompat, validatePackCompat }; /* @bundle-strip */
