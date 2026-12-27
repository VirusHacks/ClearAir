"""Three DUSIB shelter archetypes (near + far LODs): porta-cabin, building, pagoda tent.

Origin at ground centre (Z=0). Street frontage faces +Y in Blender (-Z in Three.js)
or symmetric along X/Y to match shelterStructure() in winter.ts.
Parts: paint, fixed, glass, lights, cloth.
LOOK: base shelter proportions; finish pass refines corrugated panels, canvas folds, signage.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from common import PartBuilder, reset_scene


def build_porta_cabin(far: bool):
    reset_scene()
    b = PartBuilder()
    # Three side-by-side DUSIB porta cabins along X
    for k in (-1, 0, 1):
        cx = k * 6.5
        b.box("paint", (cx, 0.0, 1.48), (6.0, 2.5, 2.56))
        b.box("fixed", (cx, 0.0, 0.42), (6.06, 2.56, 0.44))  # lower blue skirting
        b.box("fixed", (cx, 0.0, 2.86), (6.2, 2.7, 0.18))   # overhanging roof slab
        b.box("lights", (cx, -1.27, 1.72), (3.5, 0.06, 0.72))  # warm lit window strip
        if not far:
            b.box("fixed", (cx + 2.2, -1.27, 1.05), (0.9, 0.08, 2.0))  # door frame
    b.finalize_and_export(f"shelter-porta-cabin-{'far' if far else 'near'}.glb")


def build_building(far: bool):
    reset_scene()
    b = PartBuilder()
    # Two-storey DUSIB masonry shelter building
    b.box("paint", (0.0, 0.0, 3.3), (15.0, 9.0, 6.6))
    b.box("fixed", (0.0, 0.0, 6.82), (15.5, 9.5, 0.44))  # parapet cornice
    for z in (1.9, 4.95):
        b.box("lights", (0.0, -4.53, z), (12.2, 0.08, 0.95))
    if not far:
        b.box("fixed", (0.0, -4.65, 3.15), (14.4, 0.45, 0.22))  # chajja ledge
        b.box("fixed", (0.0, -4.54, 1.15), (2.4, 0.1, 2.3))     # entry doorway
    b.finalize_and_export(f"shelter-building-{'far' if far else 'near'}.glb")


def build_tent(far: bool):
    reset_scene()
    b = PartBuilder()
    # DUSIB winter pagoda tent: blue canvas walls + white four-sided pitched roof
    b.box("cloth", (0.0, 0.0, 1.2), (13.0, 9.0, 2.4))
    b.cylinder("paint", (0.0, 0.0, 4.05), 7.8, 0.35, 3.35, segments=4, rot_z=0.785398)
    b.box("lights", (0.0, -4.53, 1.0), (3.0, 0.08, 1.9))  # lit tent entry flap
    if not far:
        for x in (-6.4, 0.0, 6.4):
            for y in (-4.4, 4.4):
                b.cylinder("fixed", (x, y, 1.25), 0.07, 0.07, 2.5, segments=6)
    b.finalize_and_export(f"shelter-tent-{'far' if far else 'near'}.glb")


def run():
    for far in (False, True):
        build_porta_cabin(far)
        build_building(far)
        build_tent(far)


if __name__ == "__main__":
    run()
