"""text-to-cad (cad) sample: 3-cell 21700 holder plate.

Run:    cad run model.py            # prints the document id
Export: cad model export <id> holder.step holder.stl
"""
from __future__ import annotations

from cad import model
import build123d as bd

PITCH = 22.5          # 21700 holder pitch (mm)
CELL_DIA = 21.2       # 21700 cell diameter (mm)
PLATE_T = 6.0
COLS = 3
MARGIN = 5.0


@model
def cell_holder_plate():
    """Three 21700 cell bores in a small plate, in millimetres."""
    width = COLS * PITCH + 2 * MARGIN
    depth = PITCH + 2 * MARGIN
    with bd.BuildPart() as part:
        bd.Box(width, depth, PLATE_T, align=(bd.Align.CENTER, bd.Align.CENTER, bd.Align.MIN))
        for i in range(COLS):
            x = (i - (COLS - 1) / 2.0) * PITCH
            with bd.Locations(bd.Location((x, 0, -1.0))):
                bd.Cylinder(
                    radius=CELL_DIA / 2.0,
                    height=PLATE_T + 2.0,
                    align=(bd.Align.CENTER, bd.Align.CENTER, bd.Align.MIN),
                    mode=bd.Mode.SUBTRACT,
                )
    p = part.part
    p.label = "cell_holder_plate_3x21700"
    return p


if __name__ == "__main__":
    cell_holder_plate()
