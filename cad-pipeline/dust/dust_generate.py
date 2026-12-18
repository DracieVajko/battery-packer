"""Generate a Sand3D program with Dust 9B through any supported backend.

    python dust_generate.py "a 21700 battery holder, 3 cells" --backend ollama
    python dust_generate.py "..." --backend lmstudio
    python dust_generate.py "..." --backend vllm --endpoint http://127.0.0.1:8000/v1/chat/completions
    python dust_generate.py "..." --settings settings.json --out holder.sand3d.py
    python dust_generate.py --list        # what can host Dust

Settings (JSON, see settings.example.json) hold the backend, endpoint, model name,
generation limits and the HF download link. A missing server produces a clear error,
never invented output.
"""
from __future__ import annotations

import argparse
import json
import sys

import dust_backends
from dust_prompt import build_prompt


def strip_fences(text):
    """Dust replies with the program only, but tolerate a fenced block."""
    t = text.strip()
    if t.startswith("```"):
        lines = t.splitlines()
        if lines and lines[0].startswith("```"):
            lines = lines[1:]
        if lines and lines[-1].strip() == "```":
            lines = lines[:-1]
        t = "\n".join(lines).strip()
    return t


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("description", nargs="?")
    ap.add_argument("--backend", help="ollama | lmstudio | llamacpp | vllm | sglang | hf-endpoint | openai-compatible | transformers | unsloth | auto")
    ap.add_argument("--endpoint", help="override the backend URL")
    ap.add_argument("--model", help="override the model name")
    ap.add_argument("--settings", default="settings.json", help="settings JSON (default settings.json next to this script)")
    ap.add_argument("--form", choices=["parts", "flat"], default="parts")
    ap.add_argument("--joints", action="store_true")
    ap.add_argument("--largest-dimension", type=float, default=None)
    ap.add_argument("--out", help="write the Sand3D program here")
    ap.add_argument("--list", action="store_true", help="list the backends and exit")
    a = ap.parse_args()

    if a.list:
        dust_backends.print_backends()
        return 0
    if not a.description:
        ap.error("a description is required (or use --list)")

    settings = dust_backends.load_settings(a.settings)
    if a.backend:
        settings["backend"] = a.backend
    if a.endpoint:
        settings["endpoint"] = a.endpoint
    if a.model:
        settings["model"] = a.model

    messages = build_prompt(a.description, form=a.form, joints=a.joints, largest_dimension=a.largest_dimension)
    program = strip_fences(dust_backends.chat(messages, settings))
    if a.out:
        with open(a.out, "w", encoding="utf-8") as fh:
            fh.write(program + "\n")
        print("wrote " + a.out)
    else:
        print(program)
    return 0


if __name__ == "__main__":
    sys.exit(main())
