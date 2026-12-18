"""Builds the exact prompt Dust 9B expects, following its model card.

Model: https://huggingface.co/Sandflow/dust-research-v1-9b  (Qwen3.5-9B fine-tune, cc-by-nc-4.0)
Dust writes Sand3D Python (https://github.com/Sandflow-ai/sand3d) - named parts,
real dimensions - instead of a mesh.

Usage:
    python dust_prompt.py "a 21700 battery holder, 3 cells" --form parts
"""
from __future__ import annotations

import argparse
import json

SYSTEM = "You are a Sandflow 3D model."


def header(form="parts", joints=False, version="1.x.x", bbox=None, largest_dimension=None):
    """The one-line JSON header (keys in this order, no spaces)."""
    data = {"task": "generate", "lang": "sand3d", "version": version, "form": form, "joints": joints}
    if bbox is not None:
        data["bbox"] = bbox
    elif largest_dimension is not None:
        data["largest_dimension"] = largest_dimension
    return json.dumps(data, separators=(",", ":"))


def build_prompt(description, form="parts", joints=False, bbox=None, largest_dimension=None, version="1.x.x"):
    """Return the system and user messages for a text-only Dust request.

    Images are sent as <|vision_start|><|image_pad|><|vision_end|> blocks, one per
    line (up to four). This helper is text-only on purpose: the local pipeline has
    no image encoder wiring.
    """
    user = header(form=form, joints=joints, version=version, bbox=bbox, largest_dimension=largest_dimension) + "\n\n" + description.strip()
    return [{"role": "system", "content": SYSTEM}, {"role": "user", "content": user}]


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("description")
    ap.add_argument("--form", choices=["parts", "flat"], default="parts")
    ap.add_argument("--joints", action="store_true")
    ap.add_argument("--largest-dimension", type=float, default=None)
    ap.add_argument("--json", action="store_true", help="print messages as JSON instead of text")
    a = ap.parse_args()
    msgs = build_prompt(a.description, form=a.form, joints=a.joints, largest_dimension=a.largest_dimension)
    if a.json:
        print(json.dumps(msgs, indent=2, ensure_ascii=False))
    else:
        for m in msgs:
            print("<|im_start|>" + m["role"])
            print(m["content"])
            print("<|im_end|>")


if __name__ == "__main__":
    main()
