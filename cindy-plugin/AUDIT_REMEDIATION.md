# Audit remediation — Battery Pack Builder

Source audit: Desktop `BATTERY_PACKER_AUDIT.md` + `BATTERY_PACKER_ENGINEERING_SPEC.md`
(review of the earlier v2.1/v2.2 handoff). Status: **preliminary estimate only — not
construction-approved**; the remaining physics/component/CAD work is listed explicitly.

## P0 / P1 / P2 findings addressed

| ID | Audit finding | Change made | Residual / still required |
| --- | --- | --- | --- |
| A-01 | Uneven parallel groups presented as S×P | `packSeriesGroups()` now only builds fixed-size windows of `floor(N/S)` cells; `buildPlan()` throws if topology is not uniform; extras are spares; legacy `pack_cells`/`validate_pack` also enforce uniform groups. Tests reproduce both 2S and 3S failures plus a randomized invariant sweep. | Mixed-P topology intentionally unsupported (separate future topology mode). |
| A-02 | Current/BMS not derived from weakest actual group | `configuration.max_continuous_a` and `bms.cell_current_budget_a` = weakest actual group cell count × `cellSpec.max_continuous_a`; `bms.current_basis` records the derivation. BMS rounded to next standard is explicitly labelled placeholder. Added `protection_coordination`: supplied `bms_profile`/`fuse_profile`/`wire_profile`/`connector_profile` values are checked; missing data is `unverifiable`, never assumed to pass. | Component *selection* and fault study are still the user's/engineer's job; the plugin only checks supplied datasheet values. |
| A-03 | Generic 21700-only cell data, 18650 advertised | Added `cell_profile` overrides (label, voltages, continuous current, geometry, weight); generic profile is flagged `profile_source`/`is_generic_profile` with warnings; removed 18650 from manifest marketing; schema supports sources via provenance. | No built-in manufacturer profile library or OCV/DCIR measurement metadata (temperature/SOC/method) yet; supplied profile values still require datasheet verification. |
| A-04 | Generic OCV limits and BMS plug-in order in instructions | Assembly steps replaced with verification gates; removed 3.0–3.6 V acceptance rule and B0→N0 plug-in sequence; BMS pinout is labelled generic topology reference; deterministic notes and note prompt rewritten; exports/PDF/HTML carry blocking status/warnings. | Exact cell/BMS-specific procedures require the engineering spec's component profiles and qualified review. |
| A-05 | Nickel rating heuristic presented as ampacity | Renamed to preliminary screening; `rating_status` says not verified; notes describe assumptions and required conductor/weld/thermal validation; BOM wording corrected. | No conductor electrothermal model, contact/weld resistance or measured validation. |
| A-06 | Fuse/BMS/cable/connector placeholders and terminal naming mismatch | BMS/fuse/charger/connector/wire/BMS-compartment BOM rows are explicitly placeholder or heuristic with verification notes; fuse terminal topology warning added. Protection coordination now evaluates supplied component values (rating vs load, voltage vs pack, fuse vs conductor, interrupt vs prospective fault). | Reconciled BMS terminal mapping still requires the exact BMS schematic. |
| A-07 | No electrical/thermal/SOC/ageing model | Plan includes `model_fidelity` and warnings; added `thermal_estimate` (first-order lumped 0-D steady state with explicit assumptions) and `current_sharing` (ideal-DC per-cell current split by DCIR, worst cell, cells over limit, pack sag). | Full coupled electrothermal/SOC/ageing models and dynamic current sharing not implemented. |
| A-08 | GLB height mismatch vs casing spec | Rebuilt GLB coordinate chain with y=0 outer bottom; casing floor/walls/lid derive from `casing.outer_mm`; test asserts GLB bbox equals casing outer width/depth/height. | Internal visualisation geometry remains simplified. |
| A-09 | STL not a watertight printable part | All warnings/README/HTML/PDF/labels state the assembly STL is a multi-part visualisation mesh. Added separately exported closed solids (`printable-casing-body.stl`, `printable-casing-lid.stl`) with a per-part integrity report (boundary/non-manifold edges, winding, degenerate triangles, signed volume, watertight flag) in the spec JSON. | Only the casing body/lid are exported; bosses, gasket groove, screw holes, tolerances, self-intersection and wall-thickness validation are not implemented. |
| A-10 | Side section drew S markers instead of P | Side section now draws P cells per group and labels `P = N parallel cells shown across one series group`; test added. | Non-dimensional schematic only. |
| A-11 | 3D link geometry differed from schedule | GLB links use the canonical pitch/busbar values from the mechanical/plan data; package regenerated and tests updated. | No independent cross-export link-dimension assertion beyond current bbox/topology tests. |
| A-12 | BMS compartment was conceptual overlay | Added explicit warning + BOM note that BMS compartment/fuse/connector/wire routes are conceptual overlays requiring real envelopes, mounting, clearance, isolation and heat path checks. | No verified component CAD/envelope library. |
| A-13 | Sample outputs lacked traceable source/status | All exports (PDF/XLSX/HTML/README/spec/CSV labels) show estimate status, warnings, `provenance.cell_profile`, `model_fidelity`; workspace example/demo outputs regenerated with new deterministic notes. | External datasheet source URLs/revisions and measurement provenance fields remain future work. |
| A-14 | PDF missing symbols and step pagination | Added ASCII mappings for `≤ ≥ ± Ø ∅ ✓ ✗`; PDF conclusion/status text uses ASCII; assembly steps keep the final pair together and page count remains valid. | Visual PDF review at more pack sizes still recommended. |
| A-15 | Stale README/manifest claims | `ghost.json` description/whenToUse/tool descriptions and `README.md` updated to preliminary-estimate wording, uniform topology, `cell_profile`, 14 JS test files and explicit limitations; manifest no longer advertises 18650. | Version bumped to 2.3.0; historical `dist/` bundles retained. |
| A-16 | IR reported but not used for grouping | Explicitly documented capacity-only grouping; IR spread warning added when large; `current_sharing` now shows the per-cell consequence of IR spread. | DCIR-based grouping/matching optimisation not implemented. |

## Follow-up audit findings (v2.1.0 audit reviewed against v2.3.0)

| ID | Finding | Status in v2.3.0 |
| --- | --- | --- |
| B1 | Parallel strips of neighbouring groups touching | Fixed by the compact layout; `tests/geometry.test.js` asserts >= 3 mm clearance between every pair of busbars |
| B2 | Series links too short to reach the busbars | Fixed: per-link length from real geometry (horizontal = block width, vertical = row pitch + 2 x 4 mm overlap), stored in `interconnects`, used by BOM, nickel total and GLB; geometry test asserts >= 4 mm overlap |
| B3 | BMS 30 A gives 10 A/cell vs 8 A budget | Cell-limited estimate (24 A) is reported separately and a warning is raised when the placeholder BMS standard value exceeds it |
| B4 | Charge current from P only | Charge current now from pack capacity x assumed C-rate (`cell_profile.max_charge_c`, default 0.5 C, capped at 10 A) with a CV-taper caveat |
| B5 | Fuse without DC voltage rating | Fuse row and plan state the required DC rating (>= 1.25 x full charge), forbid 32 V ATO blade / AC glass fuses; `FUSE-V` check when a fuse profile is supplied |
| B6 | XT60 chosen above 30 A | XT60 up to 30 A, XT90 to 40 A, above that "verify datasheet" |
| B7 | Fixed 12 AWG | AWG selected from an explicit (labelled assumed) ampacity table |
| B8 | Stacked nickel layers | Still arithmetic screening; warning added for > 2 layers with Ni-Cu / copper advice |
| B9 | `cells[]` without IR failed | Already fixed: IR defaults when undefined |
| B10 | No IR matching / warning | `ir_balancing` + IR-spread warning |
| B11 | Alternatives not flagged | Alternatives now include `full_charge_v` and `above_60v_dc`; warning when full charge > 60 V |
| B12 | No sag/loss block | `current_sharing` (per-cell current, sag) + `thermal_estimate` |
| B13 | `?` in PDF, pagination | `−` mapped to `-`; test asserts zero `?` in the PDF; assembly steps keep the last pair together |
| B14 | Rotated text horizontal, clipped drawing, meaningless side view | PDF now emits a real 90 deg text matrix; wiring header spacing fixed; side section draws P cell rectangles with the true length/diameter aspect |
| B16 | STL not printable | Assembly STL labelled; separate watertight casing body/lid exports with integrity report |
| B17 | Fixed link size in 3D | GLB links use the per-link lengths from `interconnects` |

Still open: exact component selection (BMS/fuse/connector/conductor), full electrothermal/SOC/ageing model, parametric CAD with tolerances, mixed parallel topology.

## Verification after changes

- JS plugin tests: 14 files (`tests/*.test.js`) all passing, including new
  `tests/audit-fixes.test.js` (uniform topology repros, randomized invariant sweep, profile/current
  propagation, assembly safety text, P-cell side view, GLB bbox, export status/warnings).
- UI suite (`tests/ui.test.js`): chromium/firefox/webkit pass; visual baselines refreshed for the
  warning banner; responsive/a11y/print checks pass.
- Workspace sample outputs (`battery-packer-example-output`, `battery-packer-demo-72v`)
  regenerated (11 files each) with the corrected engine and warnings.
- Python reference packer tests were not changed by this remediation.
