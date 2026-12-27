"""DUSIB night shelter structures (near + far LODs).

Origin at ground centre. The entrance faces -Y (three.js +Z). Parts:
- paint: main walls or tent roof, fixed: trim (vertex colours),
- cloth: tent walls, lights: warm windows.
LOOK: recognisable DUSIB forms: blue-striped porta cabins, a two-storey block and a frame tent.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from common import PartBuilder, reset_scene, rgb

BLUE = rgb("#2f6596")
GREY = rgb("#8f9493")
DARK = rgb("#30383b")
DOOR = rgb("#5a7f9c")
STEP = rgb("#9b9587")
CREAM = rgb("#d9cdb6")


def build_porta_cabin(far: bool):
    reset_scene()
    b = PartBuilder()
    for k in (-1, 0, 1):
        cx = k * 6.5
        b.box("paint", (cx, 0, 1.55), (6.0, 2.5, 2.5))
        b.box("fixed", (cx, 0, 0.62), (6.04, 2.54, 0.5), colour=BLUE)
        b.box("fixed", (cx, 0, 2.88), (6.25, 2.75, 0.14), colour=GREY)
        for x in (-1.9, -0.4, 2.35):
            b.box("fixed", (cx + x, -1.262, 1.85), (1.02, 0.03, 0.84), colour=DARK)
            b.box("lights", (cx + x, -1.282, 1.85), (0.88, 0.03, 0.7))
            if not far:
                for g in (-0.22, 0, 0.22):
                    b.box("fixed", (cx + x + g, -1.302, 1.85), (0.025, 0.02, 0.7), colour=DARK)
        b.box("fixed", (cx + 1.0, -1.27, 1.32), (0.9, 0.05, 1.98), colour=DOOR)
        b.box("fixed", (cx + 1.0, -1.65, 0.2), (1.3, 0.75, 0.3), colour=STEP)
        if not far:
            for i in range(24):
                b.box("paint", (cx - 2.88 + i * 0.25, 1.26, 1.62), (0.09, 0.05, 2.36), colour=(0.86, 0.86, 0.86))
            b.box("fixed", (cx + 1.0, -1.72, 2.56), (1.5, 0.95, 0.06), colour=BLUE)
            for x in (-2.7, 0, 2.7):
                for y in (-1, 1):
                    b.box("fixed", (cx + x, y, 0.16), (0.35, 0.35, 0.32), colour=STEP)
            b.box("fixed", (cx + 2.4, -1.42, 0.9), (0.8, 0.3, 0.55), colour=CREAM)
    b.finalize_and_export(f"shelter-porta-cabin-{'far' if far else 'near'}.glb")


def build_building(far: bool):
    reset_scene()
    b = PartBuilder()
    b.box("paint", (0, 0, 3.3), (15, 9, 6.6))
    b.box("fixed", (0, 0, 0.35), (15.12, 9.12, 0.7), colour=rgb("#8d5f49"))
    b.box("fixed", (0, 0, 3.4), (15.3, 9.3, 0.18), colour=CREAM)
    for x, y, sx, sy in ((0, -4.55, 15.3, 0.2), (0, 4.55, 15.3, 0.2), (-7.55, 0, 0.2, 9.3), (7.55, 0, 0.2, 9.3)):
        b.box("fixed", (x, y, 7.0), (sx, sy, 0.85), colour=CREAM)
    for floor, z in enumerate((1.95, 5.05)):
        for i in range(6):
            x = -6.1 + i * 2.44
            if floor == 0 and i in (2, 3):
                continue
            b.box("fixed", (x, -4.53, z), (1.5, 0.08, 1.35), colour=DARK)
            b.box("lights", (x, -4.58, z), (1.34, 0.04, 1.18))
            b.box("fixed", (x, -4.8, z + 0.82), (1.8, 0.62, 0.08), colour=CREAM)
            if not far:
                for g in (-0.4, 0, 0.4):
                    b.box("fixed", (x + g, -4.62, z), (0.04, 0.03, 1.18), colour=DARK)
    # Entrance porch
    b.box("lights", (0, -4.56, 1.3), (1.9, 0.05, 2.3))
    b.box("fixed", (0, -5.4, 2.85), (4.4, 1.9, 0.2), colour=BLUE)
    for s in (-1, 1):
        b.bar("fixed", (s * 1.95, -6.1, 0), (s * 1.95, -6.1, 2.8), 0.1, segments=8, colour=CREAM)
    b.box("fixed", (0, -5.3, 0.1), (4.4, 1.7, 0.2), colour=STEP)
    b.cylinder("fixed", (5, 2, 7.6), 0.7, 0.7, 1.4, segments=8 if far else 14, colour=rgb("#1f2124"))
    b.box("fixed", (-4.6, 1.6, 7.7), (3, 2.8, 2.1), colour=CREAM)
    b.finalize_and_export(f"shelter-building-{'far' if far else 'near'}.glb")


def build_tent(far: bool):
    reset_scene()
    b = PartBuilder(smooth_angle=20)
    soft = lambda co: (0.8, 0.8, 0.8) if co.z < 0.3 else (1, 1, 1)
    b.box("cloth", (0, 0, 1.2), (13, 9, 2.4), colour=soft)
    # Sagging gable roof over a long frame
    bays = 2 if far else 6
    rings = []
    for i in range(bays * 2 + 1):
        x = -6.8 + 13.6 * i / (bays * 2)
        sag = 0.0 if i % 2 == 0 else -0.14
        rings.append([(x, -4.85, 2.22), (x, 0, 2.36), (x, 4.85, 2.22), (x, 4.9, 2.42 + sag), (x, 2.4, 3.55 + sag), (x, 0, 4.7 + sag), (x, -2.4, 3.55 + sag), (x, -4.9, 2.42 + sag)])
    b._skin("paint", rings, WHITE_SOFT)
    b.box("lights", (0, -4.53, 1.05), (2.6, 0.06, 2.0))
    for s in (-1, 1):
        b.box("cloth", (s * 1.75, -4.7, 1.15), (0.8, 0.12, 2.2), rot_z=s * 0.35, colour=(0.7, 0.7, 0.7))
    if not far:
        for x in (-6.6, -3.3, 0, 3.3, 6.6):
            for s in (-1, 1):
                if s < 0 and x == 0:
                    continue
                b.bar("fixed", (x, s * 4.56, 0), (x, s * 4.6, 2.35), 0.05, segments=6, colour=GREY)
                b.bar("fixed", (x, s * 4.8, 2.3), (x, s * 6.1, 0.02), 0.014, segments=3, colour=CREAM)
        b.bar("fixed", (-6.9, 0, 4.72), (6.9, 0, 4.72), 0.045, segments=6, colour=GREY)
    b.finalize_and_export(f"shelter-tent-{'far' if far else 'near'}.glb")


WHITE_SOFT = (0.96, 0.96, 0.96)


def run():
    for far in (False, True):
        build_porta_cabin(far)
        build_building(far)
        build_tent(far)


if __name__ == "__main__":
    run()
