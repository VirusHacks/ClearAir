"""Four Delhi winter tree silhouettes (near + far LODs), unit-radius normalized.

Origin at trunk base (Z=0). Scaled by radius `r` when instanced in massing.ts.
Parts:
- fixed: trunk and primary boughs
- paint: layered organic foliage clusters (tinted per instance from palette.ts)
LOOK: base Delhi tree shapes (neem, peepal, ashoka, winter sparse); finish pass refines crowns.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from common import PartBuilder, reset_scene


def build_tree(variant: int, far: bool):
    reset_scene()
    b = PartBuilder()
    tseg = 4 if far else 8
    sub = 1 if far else 2

    if variant == 1:
        # Neem: rounded multi-lobe dome
        b.cylinder("fixed", (0.0, 0.0, 0.9), 0.14, 0.09, 1.8, segments=tseg)
        b.sphere("paint", (0.0, 0.0, 2.05), 0.92, scale=(1.05, 1.0, 0.88), subdivisions=sub)
        if not far:
            b.sphere("paint", (0.48, 0.32, 1.85), 0.62, scale=(1.0, 0.95, 0.82), subdivisions=1)
            b.sphere("paint", (-0.44, -0.26, 1.92), 0.58, scale=(0.95, 1.0, 0.84), subdivisions=1)
    elif variant == 2:
        # Peepal: wide spreading umbrella canopy
        b.cylinder("fixed", (0.0, 0.0, 0.85), 0.18, 0.11, 1.7, segments=tseg)
        b.sphere("paint", (0.0, 0.0, 1.95), 1.05, scale=(1.22, 1.15, 0.72), subdivisions=sub)
        if not far:
            b.sphere("paint", (-0.52, 0.35, 1.78), 0.64, scale=(1.1, 1.0, 0.68), subdivisions=1)
            b.sphere("paint", (0.5, -0.35, 1.82), 0.62, scale=(1.05, 1.05, 0.68), subdivisions=1)
    elif variant == 3:
        # Ashoka / cypress-like tall avenue column
        b.cylinder("fixed", (0.0, 0.0, 0.65), 0.11, 0.07, 1.3, segments=tseg)
        b.cylinder("paint", (0.0, 0.0, 2.15), 0.58, 0.12, 2.45, segments=5 if far else 8)
        if not far:
            b.sphere("paint", (0.0, 0.0, 1.35), 0.54, scale=(0.92, 0.92, 0.85), subdivisions=1)
    else:
        # Winter semi-deciduous / sparse boughs with light crown tufts
        b.cylinder("fixed", (0.0, 0.0, 0.95), 0.14, 0.08, 1.9, segments=tseg)
        if not far:
            b.cylinder("fixed", (0.28, 0.12, 1.72), 0.06, 0.03, 0.85, segments=5, rot_z=0.4)
            b.cylinder("fixed", (-0.24, -0.18, 1.68), 0.06, 0.03, 0.8, segments=5, rot_z=-0.5)
            b.sphere("paint", (0.35, 0.18, 2.2), 0.54, scale=(1.05, 0.95, 0.75), subdivisions=1)
            b.sphere("paint", (-0.34, -0.22, 2.12), 0.5, scale=(1.0, 1.0, 0.72), subdivisions=1)
        else:
            b.sphere("paint", (0.0, 0.0, 2.15), 0.72, scale=(1.05, 0.95, 0.72), subdivisions=1)

    b.finalize_and_export(f"tree-{variant}-{'far' if far else 'near'}.glb")


def run():
    for v in (1, 2, 3, 4):
        for far in (False, True):
            build_tree(v, far)


if __name__ == "__main__":
    run()
