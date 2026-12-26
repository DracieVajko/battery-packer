# battery-packer

Battery pack design toolkit: a Python capacity packer, a Cindy plugin that produces a full
preliminary design package (PDF, XLSX, SVG, GLB/STL, labels), test samples, and a 3D CAD
pipeline (Forma/Sculta, text-to-cad, Dust 9B).

> **Status:** the generated designs are **preliminary estimates** and are **NOT
> construction-approved**. Every export carries warnings and placeholder components.
> Exact cell/BMS datasheets, component selection, thermal/protection validation and
> qualified engineering review are required before building anything.

> **Highly experimental.** This plugin is a work in progress and is far from perfect: the
> numbers are estimates and the generated documents still have rough edges. If you have an
> idea, a bug report or a better approach (topology, wiring drawing, PDF layout, cell data,
> 3D output...), please open an issue or a pull request - help is very welcome.
> Download the Dust 9B model used by the CAD pipeline here:
> <https://huggingface.co/Sandflow/dust-research-v1-9b>.

## What is in the repository

| Path | What it is |
| --- | --- |
| `packer.py` | The original Python capacity packer (uniform S×P grouping, capacity limits, discarded cells) |
| `test_packer.py` | 11 unittest tests for the packer |
| `cindy-plugin/` | **Battery Pack Builder** Cindy plugin v2.3.3: engine, PDF/XLSX/SVG/GLB/STL renderers, manifest, 18 JS test files, UI/accessibility suite |
| `samples/` | Three deliberately different sample packs with expectations and a runner |
| `cad-pipeline/` | 3D modeling: Forma/Sculta scripts, text-to-cad (`cad`) model, Dust 9B backend adapter and settings |

## Requirements

| Part | Needs |
| --- | --- |
| Python packer | Python 3.12+ (no third-party packages) |
| Cindy plugin | Node.js 20+ (build and tests), Cindy app to install it |
| UI tests | Playwright (`npm i -D playwright && npx playwright install`) |
| 3D CAD | `uv` + `cad` (`uv tool install cad`), Cindy with the Forma (Sculta) plugin |
| Dust 9B | GPU with ~40 GB for bf16 (or a Q4 GGUF on CPU/iGPU), see `cad-pipeline/README.md` |

## Quick start

### 1. Python packer

```bash
python packer.py --csv_file_name=capacities.csv --series_count=13 \
  --max_cell_difference_mah=100 --max_pack_difference_mah=750
# short flags: -f capacities.txt -s 13 -c 100 -p 750 -v
```

Each line of the CSV is one integer cell capacity in mAh; blank lines and `#` comments are
ignored.

### 2. Cindy plugin

Marketplace: **Battery Pack Builder** (`battery-packer`) - see the marketplace page for the published version; this repository may be ahead of it.

Local development:

```bash
cd cindy-plugin
node build.cjs                    # rebuild main.js from src/
for t in tests/*.test.js; do node "$t"; done
node tests/ui.test.js             # Playwright UI/a11y/responsive/visual suite
```

Without building anything: when a release is published, download `battery-packer-<version>.cindy` from
the [Releases page](https://github.com/DracieVajko/battery-packer/releases) and import it on Cindy's
plugin page. `python tools/package_plugin.py cindy-plugin` writes the same file to `dist/`.

Install into Cindy with the Forge tools (`ghost_forge_install` on `cindy-plugin/`);
`ghost_forge_pack` produces the `.cindy` bundle.

Tools: `build_battery_package` (main), `generate_assembly_plan`, `pack_cells`,
`validate_pack`, `hello`.

### 3. Samples

```bash
node samples/run-samples.js              # all samples + export packages to samples/out/
node samples/run-samples.js --no-export  # checks only
```

The runner needs the plugin source next door (`../battery-packer-plugin` or `../cindy-plugin`,
or set `BATTERY_PLUGIN_DIR`).

### 4. 3D CAD pipeline

```bash
cd cad-pipeline
# Forma/Sculta: run forma/casing.sculta through the Forma (Sculta) Cindy plugin
# text-to-cad:
uv tool install cad
cd text-to-cad && cad server start && cad run model.py
cad model export <document-id> holder.step holder.stl
# Dust 9B (needs a GPU or GGUF server):
python ../dust/dust_backends.py --detect
python ../dust/dust_generate.py "a 21700 battery holder, 3 cells" --backend ollama
```

## Testing

| Suite | Command | Result |
| --- | --- | --- |
| Python packer | `python -m unittest -q test_packer` | 11 tests pass |
| Plugin (JS) | `cd cindy-plugin && for t in tests/*.test.js; do node "$t"; done` | 16 files pass |
| Plugin UI | `cd cindy-plugin && node tests/ui.test.js` | Chromium/Firefox/WebKit, responsive + a11y + print + visual |
| Samples | `node samples/run-samples.js` | 3 samples + invariants + distinctness |
| Dust backends | `cd cad-pipeline/dust && python -m unittest -q test_dust_backends` | 6 tests pass (mock server, no model needed) |

## Project structure

```text
battery-packer/
├── packer.py, test_packer.py     # Python capacity packer + tests
├── cindy-plugin/                # Cindy plugin v2.3.3 (src/, main.js, ghost.json, tests/)
│   ├── src/                     # 11 modules: engine, schedule, diagrams, SVG, HTML, PDF, XLSX, GLB, export, plugin
│   ├── tests/                   # 16 test files (unit, security, geometry, audit regressions, UI)
│   └── README.md, README-TESTING.md, AUDIT_REMEDIATION.md, STATUS.md
├── samples/                     # 3 sample packs: input.json + expected.json + runner
└── cad-pipeline/                # Forma/Sculta, text-to-cad, Dust 9B adapters + settings
```

## Documentation

- Plugin: `cindy-plugin/README.md`
- UI testing strategy: `cindy-plugin/README-TESTING.md`
- Audit remediation and open items: `cindy-plugin/AUDIT_REMEDIATION.md`, `cindy-plugin/STATUS.md`
- Samples: `samples/README.md`
- 3D pipeline: `cad-pipeline/README.md`

## Status and limitations

- Uniform S×P topology is enforced; mixed parallel counts are not supported.
- The cell profile is generic 21700 unless `cell_profile` is supplied; grouping is
  capacity-based with deterministic IR-balancing swaps.
- BMS, fuse, connector, conductor and charge values are heuristic placeholders. Protection
  coordination only checks values you supply (`bms_profile`, `fuse_profile`, `wire_profile`,
  `connector_profile`) and reports missing data as `unverifiable`.
- Current sharing and the thermal estimate are first-order ideal-DC models; there is no
  coupled electrothermal, SOC-dynamic or ageing model and no runtime/usable-energy prediction.
- 3D output is a visualisation; only the casing body and lid are exported as separately
  checked watertight solids, without bosses, gasket grooves, screw holes or tolerances.
- Dust 9B requires a large GPU (or a quantised GGUF) and is not runnable on every machine.

## Upstream and licenses

This project started from [gilmorej/battery-packer](https://github.com/gilmorej/battery-packer)
by James Gilmore and keeps its history (`upstream` remote).

- Repository code: GPL-2.0 (see `LICENSE`), inherited from upstream.
- `cad-pipeline/upstream-text-to-cad`: text-to-cad is MIT.
- Dust 9B (`Sandflow/dust-research-v1-9b`): CC BY-NC 4.0 - research/non-commercial use.
- Generated artifacts are estimates, not certified engineering documents.

## Showcase

![Battery pack overview](docs/media/index-top.png)

A short walk through a generated package (recorded from the real `index.html`):

![Showcase walkthrough](docs/media/showcase.gif)

| Generated UI / output | Preview |
| --- | --- |
| Cell label sheet | ![Cell labels](docs/media/cell-labels.png) |
| Wiring diagram (SVG) | ![Wiring diagram](docs/media/wiring-diagram.png) |
| Mechanical layout (SVG) | ![Mechanical layout](docs/media/mechanical-layout.png) |
| 3D casing (Sculta render) | ![3D casing](docs/media/cad-casing.png) |

The media is generated from the real outputs: HTML pages rendered with Playwright,
SVG diagrams exported by the plugin, and the casing rendered by Forma/Sculta.
