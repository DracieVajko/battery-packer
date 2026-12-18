# 3D modeling pipeline — Forma/Sculta + Dust 9B + text-to-cad

Three different 3D stacks, each used for what it actually is. This folder holds working
examples, generated artifacts and the integration glue.

| Stack | What it is | State here |
| --- | --- | --- |
| **Forma (Sculta)** | Headless CAD engine (MCP plugin `forma-mcp`), declarative `Sculta-Pipe`, watertight solids, exports GLB/STEP/STL/3MF/OBJ/SVG/PNG | **Working** — models built and exported |
| **text-to-cad** | `cad` Python package + skills (build123d kernel), models as Python, exports STEP/GLB/STL/3MF/DXF | **Working** — `cad` 0.11.30 installed, kernel built, model exported |
| **Dust 9B** | 9B LLM (Qwen3.5-9B fine-tune) that writes **Sand3D** Python from text/images | **Adapter only** — needs ~40 GB GPU; cannot run on this machine |

## Forma / Sculta

Script: `forma/casing.scula` (145 × 167.5 × 88.5 mm casing + lid, mm units).

Outputs (`out/`):

- `casing.glb` (5.8 KB), `casing.step` (39 KB), `casing.png` (iso preview)
- `holder-from-text-to-cad.step` / `.png` — the text-to-cad STL **imported into Forma** via `load()`

Verified invariants from `eval`: `WT=ok NM=0`, casing volume 192 710 mm³, bbox
145 × 167.5 × 88.5 mm.

## text-to-cad

Installed with uv: `uv tool install cad` → `cad 0.11.30` (`C:\Users\Randall\.local\bin\cad`).
The CAD kernel (`cad[build123d]`, ~240 MB) is built once on first need in
`C:\Users\Randall\.cache\cad\base\...`.

Model: `text-to-cad/model.py` (3× 21700 holder plate, 77.5 × 32.5 × 6 mm).

```bash
cd text-to-cad
cad server start
cad run model.py                                  # prints the document id
cad model export <id> holder.step holder.stl
```

Outputs: `holder.step` (27.5 KB), `holder.stl` (20.6 KB).

The upstream repository was cloned and kept in `upstream-text-to-cad/` (without `.git`).

## Dust 9B

Model: <https://huggingface.co/Sandflow/dust-research-v1-9b> (cc-by-nc-4.0, 9B, ~40 GB GPU at bf16).
Dust writes Sand3D programs (<https://github.com/Sandflow-ai/sand3d>), so it is a generation
step, not a CAD kernel.

**Every backend that can host it** (`dust/dust_backends.py --list`):

| Backend | URL | Start |
| --- | --- | --- |
| Ollama | `http://127.0.0.1:11434/v1` | `ollama serve` + GGUF Modelfile |
| LM Studio | `http://127.0.0.1:1234/v1` | Developer → Start Server |
| llama.cpp server | `http://127.0.0.1:8080/v1` | `llama-server -m dust.gguf --mmproj mmproj.gguf` |
| vLLM | `http://127.0.0.1:8000/v1` | `vllm serve Sandflow/dust-research-v1-9b` |
| SGLang | `http://127.0.0.1:30000/v1` | `python -m sglang.launch_server …` |
| HF Inference Endpoint | `https://…endpoints.huggingface.cloud/v1` | deploy on huggingface.co + HF token |
| OpenAI-compatible | any URL | LocalAI, Jan, KoboldCpp, text-generation-webui… |
| Transformers | local weights | `AutoProcessor` + `AutoModelForImageTextToText` |
| Unsloth | local weights, 4-bit | `FastModel.from_pretrained(load_in_4bit=True)` |

Files:

- `dust/dust_backends.py` — the backend table, settings loader, auto-detection (`--detect`)
  and one `chat()` client for HTTP and local backends.
- `dust/dust_generate.py` — CLI: `--backend`, `--endpoint`, `--model`, `--settings`, `--out`.
- `dust/dust_prompt.py` — the exact prompt from the model card.
- `dust/check_sand3d.py` — static check of the generated program.
- `dust/settings.html` / `settings.example.json` / `settings.json` — all settings, the HF
  download link and a generator for `settings.json`.
- `dust/test_dust_backends.py` — 6 tests against a local mock OpenAI server (no model needed):
  `python -m unittest -q test_dust_backends`.

On this computer the download runs through Unsloth Desktop into the Hugging Face cache at
`D:/AI/Models/hub` (`models--Sandflow--dust-research-v1-9b` and a GGUF mirror
`models--mradermacher--dust-research-v1-9b-GGUF`). `python dust/dust_backends.py --detect`
lists what is already there and how many megabytes are still `.incomplete`.

This machine: AMD Ryzen 7 PRO 8845HS, Radeon 780M iGPU (no CUDA), 15.3 GB RAM. The bf16 weights
(~18 GB) do not fit, so use a Q4 GGUF through llama.cpp / Ollama / LM Studio; the Unsloth 4-bit
path needs a CUDA GPU.

Honest limit: the Cindy plugin sandbox can only call **HTTPS** through `cindy.fetch`; Ollama,
LM Studio, llama.cpp and vLLM are plain HTTP on localhost, so generation runs from this CLI on
the desktop, while `settings.html`/`settings.json` hold the configuration. No Dust generation was
run here: the 9B weights need ~40 GB of GPU memory.

Model: <https://huggingface.co/Sandflow/dust-research-v1-9b> (cc-by-nc-4.0, 9B, needs ~40 GB GPU).
It writes Sand3D programs, so it is a *generation* step, not a CAD kernel.

- `dust/dust_prompt.py` — builds the exact prompt from the model card
  (`system: You are a Sandflow 3D model.` + one-line JSON header + description).
- `dust/dust_generate.py` — calls a served model over an OpenAI-compatible endpoint
  (`vllm serve Sandflow/dust-research-v1-9b --port 8000`) and writes the Sand3D program.
  Without an endpoint it stops with a clear message instead of inventing output.
- `dust/check_sand3d.py` — static check of the generated program (plain Python, imports
  sand3d, no markdown fence, lists declared parts).
- `dust/holder.sand3d.example.py` — hand-written example of the expected structure
  (not a Dust output).

It cannot be executed on this computer: no GPU with 40 GB and the weights are not present.
Nothing here claims a Dust generation happened.

## How the pieces fit

```
text prompt ──► Dust 9B (GPU) ──► Sand3D program ──► sand3d runtime ──► GLB/STL
                                                                    │
text prompt ──► text-to-cad (cad/build123d) ──► STEP/STL ────────────┼──► Forma (load) ──► STEP/3MF/PNG
text prompt ──► Sculta-Pipe (Forma) ──────────────────────────────────┘
```

Verified bridge: `text-to-cad` STL → Forma `load()` → STEP + PNG (`out/holder-from-text-to-cad.*`).
