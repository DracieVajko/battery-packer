# Battery Pack Builder — Cindy plugin

Cindy plugin (`battery-packer`, schema v3, command `$battery-packer`) that produces a
**preliminary estimate / concept plan** for a 21700 battery pack from a cell list and exports
a review package: PDF estimate report, Excel workbook, SVG wiring/mechanical drawings,
GLB/STL visualisation, print-ready cell labels, machine-readable JSON, README and HTML
overview.

> **Status:** estimate only — NOT construction-approved. Uniform S×P topology (exactly P cells
> per series group) is enforced; extra cells are spares. Cell values come from a generic 21700
> profile unless `cell_profile` overrides are supplied. BMS/fuse/charge/nickel values are
> heuristic placeholders; no thermal/electrothermal/ageing model is implemented; STL is a
> multi-part visualisation mesh, not a watertight printable part. See the warnings in every
> export and require exact cell/BMS datasheets plus qualified engineering review before any build.

## Layout

```text
battery-packer-plugin/
├── ghost.json            # manifest, tool schemas, icon, command
├── main.js               # generated flat bundle (do not edit directly)
├── build.cjs             # bundles src/*.js -> main.js
├── assets/icon.png       # plugin icon
├── src/                  # CommonJS modules (ES5 syntax for the sandbox bundle)
│   ├── 00-utils.js       # encoding, XML escaping, CRC32, base64, formatting
│   ├── 05-schedule.js    # mechanical sizing, per-cell connections, BOM
│   ├── 10-engine.js      # packing/config selection, plan + nets + BMS + labels
│   ├── 20-diagrams.js    # renderer-agnostic wiring/mechanical shape models
│   ├── 30-svg.js         # SVG renderer
│   ├── 35-html.js        # HTML overview + label sheet (escaped)
│   ├── 40-pdf.js         # dependency-free PDF 1.4 writer + report
│   ├── 50-xlsx.js        # dependency-free XLSX (ZIP store) writer
│   ├── 60-glb.js         # 3D geometry, GLB (glTF 2.0) + ASCII STL
│   ├── 70-export.js      # package file assembly, CSV labels, README
│   └── 80-plugin.js      # cindy host handler, tool dispatch, fs export
├── tests/                # Node regression/unit tests (one per module + security)
├── tools/                # authoring helpers (icon generator, sample CSV)
└── dist/                 # historical packaged .cindy bundles (generated)
```

## Tools

- `build_battery_package` (main): preliminary estimate plan + writes the 13-file package to the
  task workdir (fallback plugin data dir). Input modes: `cells[]` (`id`, `capacity_mah`,
  `internal_resistance_mohm`), `capacities[]`, or `cell_count` + `cell_capacity_mah` +
  `cell_internal_resistance_mohm`; `series_count` or `target_voltage`; optional limits,
  `cell_profile` (datasheet-backed voltage/current/geometry/weight overrides),
  `bms_profile` / `fuse_profile` / `wire_profile` / `connector_profile` (optional exact datasheet
  values), `prospective_short_circuit_a` (for the fuse interrupt check), `thermal` inputs,
  `project_name`, `revision`, `engineering_notes`, `output_subdir` (single safe path segment),
  `confirm_overwrite:false`. Rejects non-uniform S×P topology instead of silently creating
  uneven groups; derives current budget from the weakest actual group × cell profile limit.
- `protection_coordination`: compares supplied component datasheet values (BMS continuous /
  voltage / series support / charge, fuse rating / voltage / interrupt, conductor ampacity,
  connector rating). Missing data is reported as `unverifiable` and never assumed to pass.
- `current_sharing`: first-order ideal-DC split of pack current between parallel cells by DCIR
  (`I_cell = I_pack · (1/R_cell) / Σ(1/R_group)`), with per-cell min/mean/max current, worst
  cell, cells over the cell limit and pack voltage sag. Equal OCV/SOC/temperature assumed and
  interconnects/BMS/fuse/wiring excluded.
- `thermal_estimate`: first-order lumped 0-D steady state (`I²R`, assumed convection, thermal
  time constant) with all assumptions listed. Not a thermal simulation.
- `printable-casing-body.stl` / `printable-casing-lid.stl`: separately exported closed solids
  with an edge/winding/volume integrity report in the spec JSON (`printable_parts`). Bosses,
  gasket grooves, screw holes, tolerances, self-intersection and printability are not modelled.
- `generate_assembly_plan`: in-memory plan + SVG diagrams, no file writes.
- `pack_cells` / `validate_pack`: legacy compatibility tools (marked in manifest).
- `hello`: version check.

## Development

Requirements: Node.js (no npm dependencies). The plugin runs in Cindy's browser-like sandbox:
no `fs`/`require`/network there; source modules use ES5 `var`/`function` and `@bundle-strip`
lines (CommonJS imports/exports) are removed when bundling.

```bash
node build.cjs                    # rebuild main.js from src/
for t in tests/*.test.js; do node "$t"; done   # run all tests (16 files, includes UI suite + audit/geometry regression tests)
node tests/ui.test.js             # Playwright smoke/a11y/responsive/visual tests (skip if Playwright absent)
```

See `README-TESTING.md` for the UI testing strategy, VISTA selection, quality gates and CI template.

Packaging/install in Cindy uses the Forge tools (`ghost_forge_pack` / `ghost_forge_install`);
the manifest declares no extra host capabilities beyond writing files through the host.

## Security notes

- All generated HTML/SVG text is context-escaped; CSV fields neutralise formula prefixes
  (`= + - @ tab CR`); cell IDs are sanitised (control chars stripped, max 64 chars) and
  stored in null-prototype maps to avoid prototype-key collisions.
- `output_subdir` is sanitised to a single path segment; output filenames are fixed by the
  generator; existing files are listed/reported as `overwritten` by the export tool.
- No third-party runtime dependencies; PDF/XLSX/GLB/STL are produced by in-repo code.
- Generated HTML is intended for local use; do not serve it from an untrusted origin without
  adding a restrictive Content-Security-Policy.

## Known limitations (explicit in exports)

- Casing/weight/BMS compartment values are simplified estimates, not fabrication drawings with tolerances; BMS/fuse/connector/wire routes are placeholders, not verified CAD.
- Cell profile is generic 21700 unless `cell_profile` is supplied; grouping is capacity-only (IR is recorded, not optimised).
- BMS/fuse/charge/nickel layer values are heuristic placeholders; verify exact datasheets, pinout/wiring, protection coordination and conductor electrothermal behaviour.
- Thermal output is a first-order lumped steady-state estimate only (assumed convection, uniform cell temperature); current sharing is an ideal-DC ohmic estimate (equal OCV/SOC/temperature). No electrothermal, SOC-dynamic or ageing model and no usable-energy/runtime prediction.
- Protection coordination only checks values you supply; it cannot select components or perform a fault study.
- GLB is a visualisation with casing outer dimensions matching `mechanical.casing.outer_mm`; STL is a multi-part assembly mesh, not a single watertight printable enclosure.
- Assembly steps are verification gates/checklists only, not approved construction instructions.
- Triggering `ghost_forge_install` for a version that adds host capabilities requires user
  approval in Cindy; the current manifest avoids new permissions.
