"""Four winter pedestrian silhouettes (near + far LODs).

Origin at ground between feet (Z=0), facing +X, height ~1.68-1.78m.
Parts:
- paint: winter jacket / shawl / coat (tinted per instance)
- cloth: winter cap / muffler / backpack accent (second tint per instance)
- fixed: head/skin, trousers, shoes
LOOK: simple tapered human forms; finish pass refines posture and folds.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from common import PartBuilder, reset_scene


def build_person(variant: int, far: bool):
    reset_scene()
    b = PartBuilder()
    seg = 6 if far else 10
    sub = 1 if far else 2

    if variant == 1:
        # Winter jacket + knit cap
        b.cylinder("paint", (0.0, 0.0, 1.12), 0.19, 0.23, 0.62, segments=seg)
        for y in (-0.25, 0.25):
            b.cylinder("paint", (0.0, y, 1.06), 0.065, 0.075, 0.54, segments=seg)
        b.sphere("fixed", (0.0, 0.0, 1.58), 0.135, subdivisions=sub)
        b.cylinder("cloth", (0.0, 0.0, 1.71), 0.14, 0.09, 0.14, segments=seg)
        b.cylinder("cloth", (0.0, 0.0, 1.43), 0.17, 0.17, 0.1, segments=seg)
    elif variant == 2:
        # Long winter shawl / kurta-coat silhouette
        b.cylinder("paint", (0.0, 0.0, 1.02), 0.26, 0.2, 0.84, segments=seg)
        b.cylinder("cloth", (0.02, 0.0, 1.32), 0.24, 0.18, 0.26, segments=seg)
        b.sphere("fixed", (0.0, 0.0, 1.56), 0.13, subdivisions=sub)
        b.cylinder("cloth", (-0.02, 0.0, 1.66), 0.145, 0.12, 0.12, segments=seg)
    elif variant == 3:
        # Puffer jacket + commuter backpack
        b.cylinder("paint", (0.0, 0.0, 1.14), 0.22, 0.25, 0.62, segments=seg)
        for y in (-0.27, 0.27):
            b.cylinder("paint", (0.0, y, 1.08), 0.07, 0.08, 0.54, segments=seg)
        b.box("cloth", (-0.24, 0.0, 1.16), (0.18, 0.3, 0.42), bevel=0.0 if far else 0.03)
        b.sphere("fixed", (0.0, 0.0, 1.61), 0.14, subdivisions=sub)
        b.cylinder("cloth", (0.0, 0.0, 1.74), 0.145, 0.1, 0.12, segments=seg)
    else:
        # Slim hoodie / sweater + muffler
        b.cylinder("paint", (0.0, 0.0, 1.1), 0.17, 0.21, 0.6, segments=seg)
        for y in (-0.23, 0.23):
            b.cylinder("paint", (0.0, y, 1.04), 0.06, 0.068, 0.52, segments=seg)
        b.sphere("fixed", (0.0, 0.0, 1.55), 0.13, subdivisions=sub)
        b.cylinder("cloth", (0.0, 0.0, 1.4), 0.16, 0.16, 0.12, segments=seg)

    b.finalize_and_export(f"person-{variant}-{'far' if far else 'near'}.glb")


def run():
    for v in (1, 2, 3, 4):
        for far in (False, True):
            build_person(v, far)


if __name__ == "__main__":
    run()
