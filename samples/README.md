# Battery Pack Builder — 3 test samples

Three **deliberately different** sample packs (different configuration, size and grid shape)
used to train/test the plugin and to catch regressions. Each sample is a folder with
`input.json` (tool arguments) and `expected.json` (checks).

```bash
node battery-packer-samples/run-samples.js              # run all samples + export packages
node battery-packer-samples/run-samples.js --no-export  # checks only
```

Per sample the runner always checks four invariants (uniform S×P groups, cell accounting and
unique IDs, series links reach both busbars, printable parts watertight), then the sample
expectations. Finally it asserts that the three samples are mutually different in
configuration, pack footprint and grid shape. Full export packages (13 files each) are written
to `out/<sample>/` (git-ignored).

## The three samples

| # | Sample | Configuration | Grid | Pack (W × D) | Shape |
| --- | --- | --- | --- | --- | --- |
| 1 | `sample-1-3s1p-stick` | 3S1P, 3 cells | 1 × 3 | 24,5 × 69,5 mm | thin vertical stick (P = 1 edge case) |
| 2 | `sample-2-8s4p-ebike-mixed` | 8S4P, 32 cells, IR 7–26 mΩ, `layout_cols: 2` | 2 × 4 | 182 × 92 mm | flat wide pack, mixed cells |
| 3 | `sample-3-20s6p-emoto-datasheet` | 20S6P, 120 cells, cell/BMS/fuse/wire/connector profiles | 2 × 10 | 272 × 227 mm | large block with datasheet-backed profiles |

## Recorded results (v2.3.0)

| # | V / Ah / Wh | Cells used + spare | Coordination | Max cell current | Thermal rise |
| --- | --- | --- | --- | --- | --- |
| 1 | 10,8 V / 5 Ah / 54 Wh | 3 + 0 | PARTIAL | 8 A (limit 8 A) | +18,5 K |
| 2 | 28,8 V / 19,2 Ah / 553 Wh | 32 + 0 | **FAIL** — max cell 11,45 A vs 8 A limit | 11,45 A | +60,2 K |
| 3 | 72 V / 30 Ah / 2 160 Wh | 120 + 0 | PARTIAL (12 pass, 1 unverifiable) | 10 A (limit 10 A) | +160,1 K |

Sample 2 is the "bad" case on purpose: mixing 7–26 mΩ cells in parallel pushes the lowest-IR
cell to 11,45 A, so `CELL-SHARING` fails and the plan warns. Sample 3 shows the opposite: with
datasheet profiles supplied, every evaluable protection check passes (only the overall
coordination check stays unverifiable until a fault study exists). The thermal numbers are the
first-order lumped estimate (assumed convection, cell-side IR only) and should be compared
across samples, not treated as absolute cell temperatures.

## Adding a sample

Create `sample-N-<name>/input.json` + `expected.json`:

```json
{ "name": "...", "checks": [ { "path": "configuration.series", "equals": 4 } ] }
```

Supported check keys: `equals`, `min`, `max`, `maxPath` (compare against another path),
`containsId` (array item with that `id`), `allPass` (array of check ids that must be `pass`).
The distinctness check requires the new sample to differ from the existing ones in
configuration, footprint and grid shape.
