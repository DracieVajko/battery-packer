# Battery Pack Builder — status of every open item

Version 2.3.0 (engine 2.3.0, plan schema `battery-packer-plan/2.3`), installed in Cindy as
`battery-packer` (namespace `local`).

Legend: **DONE** = implemented and covered by tests · **SCOPE** = deliberate decision, documented
in the outputs · **HUMAN** = needs a person or hardware · **PERMISSION** = needs the user's go-ahead.

## Implemented (DONE)

| Area | What is implemented |
| --- | --- |
| Topology | Uniform S×P enforced (exactly `floor(N/S)` cells per group, extras are spares); non-uniform input is rejected, not silently mislabelled; legacy `pack_cells`/`validate_pack` enforce the same rule |
| Cell data | `cell_profile` overrides (label, voltages, continuous current, geometry, weight); generic 21700 profile flagged as "NOT a manufacturer datasheet" in the plan, exports and warnings |
| Capacity grouping | Fixed-size capacity groups, conservative group capacity (`cells × min`), deterministic ordering, pack/delta limits, spare accounting |
| IR balancing | Deterministic capacity-constrained swaps that reduce the worst group equivalent IR; before/after values reported in `ir_balancing` |
| Current budget | Derived from the weakest actual group × cell continuous limit; BMS standard value explicitly heuristic |
| Current sharing | Per-cell current split by DCIR (`I_cell = I_pack·(1/R_cell)/Σ(1/R_group)`), min/mean/max, worst cell, cells over limit, pack sag from series IR sum |
| Protection coordination | Checks supplied `bms_profile`/`fuse_profile`/`wire_profile`/`connector_profile` (rating vs load, voltage vs pack, series support, charge, fuse vs conductor, interrupt vs prospective fault); missing data is `unverifiable`, never `pass` |
| Thermal | First-order lumped steady state (I²R, assumed convection, time constant) with every assumption listed and a "not a simulation" status |
| 3D | GLB vertical datum fixed so the bounding box equals `casing.outer_mm` (tested); assembly STL labelled as visualisation only |
| Printable parts | Separate `printable-casing-body.stl` (hollow tray) and `printable-casing-lid.stl`, each checked for boundary/non-manifold edges, winding, degenerate triangles and signed volume; volume equals outer − cavity |
| Exports | PDF, XLSX, SVG wiring/mechanical, labels HTML/CSV, spec JSON, README, index HTML; every export carries design status, warnings and provenance |
| Tests | 15 JS test files (incl. Playwright UI: 3 engines, responsive, a11y, print, visual baselines), plus adversarial/audit regression tests |
| Packaging | `ghost.json` manifest, `.cindy` bundle, CI workflow template (`ci/github-actions-test.yml`) |

## Deliberate scope decisions (SCOPE)

- **Mixed parallel-count topology** is not supported. Standard S×P only; a mixed topology would
  need its own per-group electrical/thermal/mechanical model. The engine refuses instead of
  producing a misleading pack.
- **Ageing/SOH** is not modelled: no validated model or data set is available, so no numbers are
  invented.
- **Runtime / usable energy** is not predicted: without a discharge curve it would be a guess.
- The **generic 21700 profile** is a size/voltage assumption, not a datasheet. Real values must be
  supplied via `cell_profile`.

## Needs a person or hardware (HUMAN)

- Manual **NVDA / screen-reader** pass on the generated HTML (automated a11y checks pass, but a real
  assistive-technology review is a human step).
- **Printed label sheet** check on a real printer and paper stock.
- **Physical validation**: temperature rise, weld resistance, BMS protection trip, charger
  behaviour, enclosure fit, vibration/impact.
- Qualified engineering review of any real pack.

## Needs the user's permission (PERMISSION)

- `git commit` / `git push` of any changes (the workspace root is not a git repository; the
  `battery-packer/` Python repo has pre-existing uncommitted user changes that were left untouched).
- Publishing the plugin to a marketplace (`ghost_forge_pack` with `intent: publish` /
  contribution flow).

## Verification snapshot

- `node build.cjs` → main.js from 11 modules.
- `for t in tests/*.test.js; do node "$t"; done` → 15/15 pass.
- Handoff engine: `node engine/test-engine.cjs` → 23/23 pass.
- `ghost_forge_install` → updated, enabled, namespace `local`.
