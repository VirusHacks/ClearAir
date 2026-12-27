"""Four Delhi winter trees (near + far LODs), normalised so `r` metres is about the crown radius.

Origin at the trunk base (Z=0). Parts:
- fixed: trunk and boughs
- paint: crown (tinted per instance from palette.ts)
LOOK: a crown is a few lumpy shaded masses covered in small leaf sprays, so the
outline is ragged. Shading normals point away from the crown centre, which lights
the crown as one soft volume.
"""
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(__file__))
from mathutils import Vector, noise

from common import PartBuilder, reset_scene, rgb

BARK = (1.0, 1.0, 1.0)


def crown(b, lobes, leaves, size, seed, sub):
    """lobes: [(centre, (rx, ry, rz))]"""
    rng = random.Random(seed)
    low = min(c[2] - s[2] for c, s in lobes)
    high = max(c[2] + s[2] for c, s in lobes)

    def shade(z, lift=0.0):
        k = 0.34 + 0.6 * max(0.0, min(1.0, (z - low) / (high - low))) + lift
        return (k, k, k * 0.92)

    bm = b.bm("paint")
    for c, s in lobes:
        start = len(bm.verts)
        b.sphere("paint", c, 1.0, scale=tuple(v * 0.86 for v in s), subdivisions=sub)
        bm.verts.ensure_lookup_table()
        fresh = set(bm.verts[start:])
        for v in fresh:
            d = v.co - Vector(c)
            v.co = Vector(c) + d * (1 + 0.42 * noise.noise(v.co * 2.6 + Vector((seed, 0, 0))))
        b._paint(bm, [f for f in bm.faces if f.verts[0] in fresh], lambda co: shade(co.z, -0.1))
    weights = [s[0] * s[1] + s[2] for _, s in lobes]
    for i in range(leaves):
        c, s = rng.choices(lobes, weights)[0]
        u = rng.uniform(-0.75, 1)
        a = rng.uniform(0, 2 * math.pi)
        k = math.sqrt(1 - u * u)
        d = Vector((k * math.cos(a), k * math.sin(a), u))
        p = Vector(c) + Vector((d.x * s[0], d.y * s[1], d.z * s[2])) * rng.uniform(0.84, 1.1)
        tilt = d + Vector((rng.uniform(-0.8, 0.8), rng.uniform(-0.8, 0.8), rng.uniform(-0.5, 0.8)))
        b.leaf("paint", p, tilt, size * rng.uniform(0.7, 1.3), rng.uniform(0, 6.28), shade(p.z, rng.uniform(-0.1, 0.16)))


def soft_normals(centre):
    c = Vector(centre)

    def normal(co):
        n = (co - c).normalized() + Vector((0, 0, 0.25))
        return tuple(n.normalized())

    return normal


def boughs(b, base, ends, r, seg):
    for e in ends:
        mid = Vector(base).lerp(Vector(e), 0.5) + Vector((0, 0, -0.08))
        b.bar("fixed", base, mid, r, r * 0.75, seg, BARK)
        b.bar("fixed", mid, e, r * 0.75, r * 0.4, seg, BARK)


def build_tree(variant: int, far: bool):
    reset_scene()
    b = PartBuilder(smooth_angle=70)
    seg = 4 if far else 6
    sub = 1
    if variant == 1:
        # Neem: rounded, uneven dome
        centre = (0, 0, 1.75)
        lobes = [((0.05, 0, 2.05), (0.82, 0.8, 0.66)), ((0.5, 0.34, 1.72), (0.54, 0.52, 0.44)), ((-0.5, -0.24, 1.78), (0.56, 0.54, 0.48))]
        if not far:
            b.bar("fixed", (0, 0, 0), (0.03, 0.02, 0.95), 0.085, 0.06, seg, BARK)
            boughs(b, (0.03, 0.02, 0.9), [(0.45, 0.3, 1.6), (-0.45, -0.2, 1.65), (0.05, 0, 1.9)], 0.045, 4)
        else:
            b.bar("fixed", (0, 0, 0), (0, 0, 1.6), 0.08, 0.05, seg, BARK)
        crown(b, lobes[: 1 if far else 3], 34 if far else 150, 0.3 if far else 0.17, 3, sub)
    elif variant == 2:
        # Peepal or jamun: broad spreading canopy
        centre = (0, 0, 1.6)
        lobes = [((0, 0, 1.95), (0.95, 0.9, 0.5)), ((0.66, -0.3, 1.72), (0.56, 0.58, 0.36)), ((-0.6, 0.38, 1.7), (0.6, 0.56, 0.38))]
        if not far:
            b.bar("fixed", (0, 0, 0), (-0.03, 0, 0.8), 0.11, 0.08, seg, BARK)
            boughs(b, (-0.03, 0, 0.76), [(0.6, -0.25, 1.6), (-0.55, 0.32, 1.55), (0, 0.1, 1.75)], 0.06, 4)
        else:
            b.bar("fixed", (0, 0, 0), (0, 0, 1.6), 0.1, 0.06, seg, BARK)
        crown(b, lobes[: 1 if far else 3], 36 if far else 160, 0.32 if far else 0.18, 8, sub)
    elif variant == 3:
        # Ashoka: tall drooping avenue column
        centre = (0, 0, 1.6)
        b.bar("fixed", (0, 0, 0), (0, 0, 0.9), 0.05, 0.04, seg, BARK)
        lobes = [((0, 0, 1.05), (0.36, 0.36, 0.55)), ((0.02, 0, 1.85), (0.32, 0.31, 0.62)), ((0, 0.01, 2.65), (0.2, 0.2, 0.6))]
        crown(b, lobes, 30 if far else 110, 0.2 if far else 0.15, 5, 1)
    else:
        # Shisham or semal in winter: open branches, thin leaf
        centre = (0, 0, 1.8)
        b.bar("fixed", (0, 0, 0), (0.02, 0, 1.0), 0.075, 0.055, seg, BARK)
        rng = random.Random(12)
        tips = []
        for i in range(3 if far else 6):
            a = i * 2.4
            fork = Vector((0.34 * math.cos(a), 0.34 * math.sin(a), 1.38 + 0.09 * i))
            b.bar("fixed", (0.02, 0, 0.92 + 0.05 * i), fork, 0.036, 0.024, 4, BARK)
            for k in (-0.6, 0.6):
                tip = fork + Vector((0.36 * math.cos(a + k), 0.36 * math.sin(a + k), 0.42 + 0.1 * rng.random()))
                b.bar("fixed", fork, tip, 0.022, 0.008, 3, BARK)
                tips.append(tip)
        for i in range(34 if far else 120):
            t = rng.choice(tips)
            p = t + Vector((rng.gauss(0, 0.17), rng.gauss(0, 0.17), rng.gauss(-0.04, 0.15)))
            k = 0.6 + 0.35 * rng.random()
            d = (rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(0.1, 1))
            b.leaf("paint", p, d, (0.24 if far else 0.13) * rng.uniform(0.7, 1.3), rng.uniform(0, 6.28), (k, k, k * 0.88))

    b.finalize_and_export(f"tree-{variant}-{'far' if far else 'near'}.glb", normals_from=soft_normals(centre))


def run():
    for v in (1, 2, 3, 4):
        for far in (False, True):
            build_tree(v, far)


if __name__ == "__main__":
    run()
