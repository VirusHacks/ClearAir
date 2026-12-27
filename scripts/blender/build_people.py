"""Four winter pedestrians (near + far LODs), about 1.65-1.75 m tall.

Origin at ground between the feet (Z=0), facing +X. Legs are drawn and swung by winter.ts.
Parts:
- paint: jacket, shawl or sweater (tinted per instance)
- cloth: cap, muffler or backpack (second tint per instance)
- fixed: skin, hair, trousers (vertex colours)
LOOK: natural proportions with bent arms; the head is about 1/7.5 of the height.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from common import PartBuilder, reset_scene, rgb

SKIN = rgb("#93674c")
HAIR = rgb("#1d1916")
TROUSERS = rgb("#33363d")
SHADE = (0.62, 0.62, 0.62)


def folds(z):
    """Cloth is a little darker towards the hem."""
    k = 0.72 + 0.28 * min(1.0, max(0.0, (z - 0.8) / 0.5))
    return (k, k, k)


def head(b, sub, z=1.58, hair=True):
    b.loft("fixed", [(z - 0.2, 0.05, 0.05), (z - 0.08, 0.048, 0.048)], segments=6, colour=SKIN)
    b.sphere("fixed", (0.012, 0, z), 0.108, scale=(0.95, 0.8, 1.12), subdivisions=sub, colour=SKIN)
    b.sphere("fixed", (0.112, 0, z - 0.012), 0.018, subdivisions=1, colour=SKIN)
    if hair:
        b.sphere("fixed", (-0.018, 0, z + 0.03), 0.114, scale=(0.95, 0.86, 1.0), subdivisions=sub, colour=HAIR)


def arms(b, part, seg, shoulder=0.2, z=1.36, r=0.052, bend=0.12):
    for side, lead in ((-1, bend), (1, -bend * 0.4)):
        elbow = (lead - 0.05, side * (shoulder + 0.055), z - 0.27)
        hand = (lead + 0.11, side * (shoulder + 0.03), z - 0.47)
        b.bar(part, (0, side * shoulder, z), elbow, r * 1.12, r * 0.92, seg, colour=(0.9, 0.9, 0.9))
        b.bar(part, elbow, hand, r * 0.95, r * 0.74, seg, colour=(0.82, 0.82, 0.82))
        b.sphere("fixed", hand, 0.042, subdivisions=1, colour=SKIN)


def build_person(variant: int, far: bool):
    reset_scene()
    b = PartBuilder(smooth_angle=60)
    seg = 7 if far else 12
    limb = 5 if far else 7
    sub = 1 if far else 2
    shade = lambda co: folds(co.z)

    # Hips, hidden under most coats
    b.loft("fixed", [(0.74, 0.1, 0.15), (0.84, 0.115, 0.165), (0.95, 0.11, 0.155)], segments=seg, colour=TROUSERS)

    if variant == 1:
        # Zipped jacket, wool cap
        b.loft("paint", [(0.82, 0.125, 0.18), (0.9, 0.14, 0.192), (1.1, 0.13, 0.182), (1.3, 0.128, 0.212), (1.4, 0.1, 0.18), (1.46, 0.06, 0.08)], seg, shade)
        arms(b, "paint", limb)
        head(b, sub, hair=False)
        b.loft("cloth", [(1.585, 0.112, 0.097, -0.004), (1.63, 0.114, 0.099, -0.004), (1.69, 0.085, 0.075, -0.008), (1.72, 0.03, 0.03, -0.01)], seg)
        b.loft("cloth", [(1.4, 0.088, 0.1), (1.44, 0.095, 0.105), (1.48, 0.07, 0.075)], seg, SHADE)
    elif variant == 2:
        # Long kurta with a shawl drawn over the head
        b.loft("paint", [(0.3, 0.17, 0.2), (0.6, 0.155, 0.19), (0.9, 0.14, 0.18), (1.15, 0.115, 0.16), (1.36, 0.09, 0.15)], seg, shade)
        b.loft("cloth", [(0.86, 0.17, 0.235, 0.01), (1.08, 0.165, 0.24, 0.015), (1.28, 0.15, 0.215, 0.01), (1.4, 0.115, 0.15), (1.5, 0.1, 0.105, -0.02), (1.6, 0.112, 0.106, -0.034), (1.67, 0.085, 0.08, -0.035), (1.7, 0.03, 0.03, -0.03)], seg, lambda co: (0.92, 0.92, 0.92) if co.z > 1.3 else (0.74, 0.74, 0.74))
        head(b, sub, z=1.55, hair=False)
        b.sphere("fixed", (0.17, -0.05, 1.1), 0.042, subdivisions=1, colour=SKIN)
    elif variant == 3:
        # Puffer jacket and backpack
        rows = [(0.8, 0.13, 0.19)]
        for i in range(2 if far else 4):
            step = 0.3 if far else 0.15
            z = 0.86 + i * step
            rows += [(z, 0.162, 0.225), (z + step * 0.6, 0.162, 0.228), (z + step * 0.86, 0.145, 0.208)]
        rows += [(1.46, 0.08, 0.1)]
        b.loft("paint", rows, seg, shade)
        arms(b, "paint", limb, shoulder=0.215, r=0.066, bend=0.08)
        b.box("cloth", (-0.225, 0, 1.17), (0.17, 0.29, 0.44), bevel=0.0 if far else 0.05, colour=(0.8, 0.8, 0.8))
        b.box("cloth", (-0.32, 0, 1.08), (0.05, 0.2, 0.2), bevel=0.0 if far else 0.02, colour=(0.62, 0.62, 0.62))
        head(b, sub, z=1.6)
    else:
        # Sweater, muffler, bare head
        b.loft("paint", [(0.84, 0.112, 0.165), (0.95, 0.118, 0.17), (1.12, 0.11, 0.165), (1.3, 0.112, 0.195), (1.39, 0.09, 0.165), (1.45, 0.055, 0.07)], seg, shade)
        arms(b, "paint", limb, shoulder=0.185, z=1.34, r=0.046, bend=0.16)
        head(b, sub, z=1.56)
        b.loft("cloth", [(1.37, 0.098, 0.115), (1.42, 0.108, 0.122), (1.47, 0.08, 0.085)], seg)
        b.box("cloth", (0.115, 0.05, 1.22), (0.03, 0.09, 0.34), rot_y=0.05, colour=(0.85, 0.85, 0.85))

    b.finalize_and_export(f"person-{variant}-{'far' if far else 'near'}.glb")


def run():
    for v in (1, 2, 3, 4):
        for far in (False, True):
            build_person(v, far)


if __name__ == "__main__":
    run()
