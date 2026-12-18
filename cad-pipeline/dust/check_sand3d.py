"""Static sanity check of a Sand3D program produced by Dust (or written by hand).

Checks: it is plain Python (compiles), it imports sand3d, it has no markdown fence,
and it reports the functions / named parts it declares. It does NOT execute the
program (running Sand3D needs the sand3d package).

Usage: python check_sand3d.py holder.sand3d.py
"""
from __future__ import annotations

import ast
import sys

def check(path):
    src = open(path, encoding="utf-8").read()
    problems = []
    if "```" in src:
        problems.append("contains a markdown fence")
    try:
        tree = ast.parse(src, filename=path)
    except SyntaxError as exc:
        return [f"syntax error: {exc}"], {}
    imports = set()
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            for n in node.names:
                imports.add(n.name.split(".")[0])
        elif isinstance(node, ast.ImportFrom) and node.module:
            imports.add(node.module.split(".")[0])
    if "sand3d" not in imports:
        problems.append("does not import sand3d")
    funcs = [n.name for n in tree.body if isinstance(n, ast.FunctionDef)]
    assigns = [t.id for n in tree.body if isinstance(n, ast.Assign) for t in n.targets if isinstance(t, ast.Name)]
    return problems, {"functions": funcs, "top_level_parts": assigns, "imports": sorted(imports)}

def main():
    if len(sys.argv) != 2:
        print(__doc__)
        return 2
    problems, info = check(sys.argv[1])
    if info:
        print("functions:", ", ".join(info["functions"]) or "-")
        print("top-level parts:", ", ".join(info["top_level_parts"]) or "-")
        print("imports:", ", ".join(info["imports"]) or "-")
    for p in problems:
        print("PROBLEM:", p)
    print("OK" if not problems else "FAILED")
    return 0 if not problems else 1

if __name__ == "__main__":
    sys.exit(main())
