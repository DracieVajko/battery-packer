"""Example of the Sand3D shape Dust is asked to produce (hand-written stand-in).

It is NOT a Dust output. It only shows the structure check_sand3d.py expects:
a sand3d import and one function per part. Run it only where sand3d is installed.
"""
import sand3d


def holder_plate(width=77.5, depth=32.5, thickness=6.0):
    plate = sand3d.box(width, depth, thickness)
    for x in (-22.5, 0.0, 22.5):
        plate = plate - sand3d.cylinder(radius=10.6, height=thickness + 2, at=(x, 0, -1))
    return plate


HOLDER = holder_plate()
