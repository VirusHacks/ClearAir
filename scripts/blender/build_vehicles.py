"""Delhi vehicles and street cart (near + far LODs).

Origin at ground centre, forward +X. Tinted parts (paint, cloth) stay near white;
fixed, glass and lights carry their own vertex colours.
LOOK: side silhouettes with narrowing cabins, wheel arches, trim, drivers and riders.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from common import PartBuilder, reset_scene, rgb

BLACK = rgb("#1d1e20")
TRIM = rgb("#3a3c3f")
CHROME = rgb("#a9abab")
SEAT = rgb("#4a3228")
SKIN = rgb("#93674c")
HAIR = rgb("#1d1916")
KHAKI = rgb("#8e8568")
TROUSERS = rgb("#34363c")
PLATE = rgb("#d9d7cd")
GLASS = rgb("#26343b")
HEAD = rgb("#ffe9bd")
TAIL = rgb("#c8261c")
AMBER = rgb("#ff9a2e")


def seated(b, x, y, z, shirt, part="fixed", reach=0.32, far=False, helmet=False, knees=True):
    """A seated figure with its hips at (x, y, z), hands forward."""
    seg = 6 if far else 9
    b.loft(part, [(z - 0.04, 0.12, 0.15, x, y), (z + 0.2, 0.11, 0.155, x + 0.01, y), (z + 0.42, 0.105, 0.19, x + 0.03, y), (z + 0.5, 0.06, 0.09, x + 0.03, y)], seg, shirt)
    if helmet:
        b.sphere(part, (x + 0.05, y, z + 0.66), 0.145, subdivisions=1 if far else 2, colour=shirt)
        b.box("fixed", (x + 0.16, y, z + 0.66), (0.06, 0.19, 0.1), colour=BLACK)
    else:
        b.sphere("fixed", (x + 0.05, y, z + 0.63), 0.105, scale=(0.95, 0.82, 1.12), subdivisions=1 if far else 2, colour=SKIN)
        b.sphere("fixed", (x + 0.025, y, z + 0.665), 0.108, scale=(0.95, 0.86, 0.98), subdivisions=1 if far else 2, colour=HAIR)
    if far:
        return
    for s in (-1, 1):
        elbow = (x + reach * 0.45, y + s * 0.24, z + 0.2)
        b.bar(part, (x + 0.02, y + s * 0.17, z + 0.41), elbow, 0.055, 0.045, 6, shirt)
        b.bar(part, elbow, (x + reach, y + s * 0.2, z + 0.26), 0.045, 0.036, 6, shirt)
        if knees:
            knee = (x + 0.36, y + s * 0.13, z + 0.06)
            b.bar("fixed", (x, y + s * 0.09, z), knee, 0.075, 0.06, 6, TROUSERS)
            b.bar("fixed", knee, (x + 0.38, y + s * 0.13, z - 0.36), 0.055, 0.045, 6, TROUSERS)


def build_car(far: bool):
    reset_scene()
    b = PartBuilder()
    edge = 0.0 if far else 0.09
    b.hull("paint", [(1.9, 0.27, 0.8), (2.0, 0.45, 0.8), (1.96, 0.7, 0.78), (1.72, 0.83, 0.76), (0.98, 0.95, 0.8), (-0.2, 0.98, 0.83), (-1.62, 1.0, 0.8), (-1.92, 0.92, 0.77), (-1.98, 0.6, 0.79), (-1.9, 0.27, 0.8)], edge=edge)
    # Cabin glass, roof and pillars
    b.hull("glass", [(1.02, 0.94, 0.73), (0.32, 1.42, 0.6), (-1.2, 1.44, 0.59), (-1.78, 0.98, 0.71)], colour=GLASS)
    b.hull("paint", [(0.42, 1.4, 0.61), (0.2, 1.475, 0.58), (-0.5, 1.5, 0.58), (-1.12, 1.475, 0.57), (-1.34, 1.4, 0.6)], edge=0.0 if far else 0.04)
    for s in (-1, 1):
        if not far:
            b.bar("paint", (1.03, s * 0.74, 0.93), (0.34, s * 0.605, 1.43), 0.035, 0.03, 4)
            b.bar("fixed", (-0.28, s * 0.765, 0.96), (-0.34, s * 0.605, 1.43), 0.035, 0.03, 4, BLACK)
            b.bar("paint", (-1.3, s * 0.745, 0.97), (-1.05, s * 0.6, 1.44), 0.075, 0.045, 4)
            b.box("paint", (0.72, s * 0.88, 0.99), (0.1, 0.16, 0.11), bevel=0.02)
            b.box("fixed", (-0.25, s * 0.832, 0.62), (1.9, 0.02, 0.05), colour=TRIM)
            for x in (0.05, -0.95):
                b.box("fixed", (x, s * 0.835, 0.82), (0.16, 0.02, 0.03), colour=CHROME)
            for x in (0.72, -0.27, -1.2):
                b.box("fixed", (x, s * 0.822, 0.68), (0.012, 0.02, 0.5), colour=BLACK)
        for x in (-1.24, 1.24):
            b.cylinder("fixed", (x, s * 0.785, 0.33), 0.37, 0.37, 0.05, segments=8 if far else 14, axis="Y", colour=BLACK)
            b.wheel(x, s * 0.75, 0.3, 0.18, 8 if far else 14)
        b.box("lights", (1.9, s * 0.58, 0.69), (0.16, 0.3, 0.12), colour=HEAD)
        b.box("lights", (-1.95, s * 0.63, 0.78), (0.1, 0.22, 0.2), colour=TAIL)
    b.box("fixed", (1.96, 0, 0.42), (0.1, 1.1, 0.2), colour=BLACK)
    b.box("fixed", (-1.95, 0, 0.36), (0.1, 1.3, 0.14), colour=TRIM)
    if not far:
        b.box("fixed", (2.02, 0, 0.44), (0.02, 0.42, 0.1), colour=PLATE)
        b.box("fixed", (-1.99, 0, 0.62), (0.02, 0.42, 0.1), colour=PLATE)
        b.box("fixed", (1.96, 0, 0.62), (0.05, 0.6, 0.06), colour=CHROME)
    b.finalize_and_export(f"car-{'far' if far else 'near'}.glb")


def build_bus(far: bool):
    reset_scene()
    b = PartBuilder()
    edge = 0.0 if far else 0.1
    b.hull("paint", [(4.72, 0.3, 1.2), (4.8, 0.7, 1.21), (4.76, 1.28, 1.21), (-4.72, 1.28, 1.21), (-4.76, 0.7, 1.21), (-4.7, 0.3, 1.2)], edge=edge)
    b.hull("paint", [(4.66, 2.5, 1.2), (4.55, 2.86, 1.12), (4.2, 2.96, 1.05), (-4.4, 2.96, 1.05), (-4.68, 2.8, 1.12), (-4.72, 2.5, 1.2)], edge=edge)
    b.hull("glass", [(4.72, 1.2, 1.17), (4.62, 2.55, 1.15), (-4.66, 2.55, 1.15), (-4.7, 1.2, 1.17)], colour=GLASS)
    for s in (-1, 1):
        if not far:
            for i in range(8):
                b.box("paint", (3.55 - i * 1.16, s * 1.175, 1.9), (0.11, 0.06, 1.3))
            b.box("fixed", (0, s * 1.212, 0.98), (9.2, 0.02, 0.1), colour=PLATE)
            b.box("fixed", (4.86, s * 1.28, 2.1), (0.1, 0.16, 0.34), colour=BLACK)
        for x in (-2.7, 3.05):
            b.cylinder("fixed", (x, s * 1.175, 0.5), 0.58, 0.58, 0.08, segments=8 if far else 16, axis="Y", colour=BLACK)
            b.wheel(x, s * 1.12, 0.47, 0.26, 8 if far else 16)
        b.box("lights", (4.78, s * 0.86, 0.72), (0.08, 0.36, 0.2), colour=HEAD)
        b.box("lights", (-4.75, s * 0.98, 0.9), (0.06, 0.18, 0.42), colour=TAIL)
    # Kerb side (left in India) doors
    for x in (3.95, 0.2):
        b.box("fixed", (x, 1.2, 1.38), (1.02, 0.05, 2.0), colour=BLACK)
        if not far:
            for k in (-0.25, 0.25):
                b.box("glass", (x + k, 1.225, 1.45), (0.4, 0.03, 1.55), colour=GLASS)
    b.box("lights", (4.62, 0, 2.62), (0.12, 1.6, 0.24), colour=AMBER)
    b.box("fixed", (4.8, 0, 0.42), (0.1, 2.3, 0.22), colour=TRIM)
    if not far:
        b.box("fixed", (4.77, 0, 1.0), (0.06, 1.3, 0.14), colour=TRIM)
        b.box("paint", (-0.6, 0, 3.05), (3.4, 1.5, 0.24), bevel=0.06, colour=(0.9, 0.9, 0.9))
        for y in (-0.32, 0.32):
            b.bar("fixed", (4.79, y - 0.3, 1.3), (4.75, y + 0.25, 1.75), 0.018, segments=4, colour=BLACK)
    b.finalize_and_export(f"bus-{'far' if far else 'near'}.glb")


def build_auto_rickshaw(far: bool):
    """Delhi CNG three-wheeler: green body, yellow hood, open sides, driver up front."""
    reset_scene()
    b = PartBuilder()
    edge = 0.0 if far else 0.07
    seg = 8 if far else 12
    # Rear tub, floor and rounded nose
    b.hull("paint", [(-0.42, 0.34, 0.62), (-0.36, 0.86, 0.63), (-1.18, 0.96, 0.62), (-1.3, 0.8, 0.6), (-1.3, 0.42, 0.58), (-1.16, 0.32, 0.58)], edge=edge)
    b.hull("paint", [(0.8, 0.3, 0.56), (0.74, 0.42, 0.58), (-0.5, 0.42, 0.62), (-0.5, 0.3, 0.6)])
    b.hull("paint", [(0.74, 0.32, 0.55), (0.78, 1.04, 0.54), (0.98, 1.05, 0.46), (1.18, 0.78, 0.36), (1.24, 0.5, 0.28), (1.12, 0.34, 0.3)], edge=edge)
    b.hull("paint", [(1.36, 0.42, 0.11), (1.24, 0.56, 0.13), (1.02, 0.54, 0.13), (0.92, 0.36, 0.11), (1.05, 0.46, 0.1), (1.24, 0.47, 0.1)])
    # Hood: roof, back and rear quarters
    b.hull("cloth", [(0.72, 1.56, 0.56), (0.76, 1.63, 0.55), (0.5, 1.72, 0.55), (-0.3, 1.76, 0.57), (-1.06, 1.72, 0.57), (-1.22, 1.6, 0.58), (-1.1, 1.58, 0.58), (-0.3, 1.64, 0.6), (0.4, 1.62, 0.59)], edge=0.0 if far else 0.03)
    b.hull("cloth", [(-1.02, 0.92, 0.6), (-1.0, 1.64, 0.585), (-1.2, 1.62, 0.56), (-1.3, 0.92, 0.58)], colour=(0.92, 0.92, 0.92), edge=0.0 if far else 0.05)
    for s in (-1, 1):
        b.box("cloth", (-0.82, s * 0.6, 1.32), (0.44, 0.03, 0.66), colour=(0.9, 0.9, 0.9))
        b.bar("fixed", (0.86, s * 0.5, 1.04), (0.66, s * 0.53, 1.62), 0.026, segments=5, colour=BLACK)
        if not far:
            b.bar("fixed", (-0.4, s * 0.6, 0.84), (-0.46, s * 0.58, 1.66), 0.022, segments=5, colour=BLACK)
            b.bar("fixed", (0.9, s * 0.52, 1.02), (0.98, s * 0.72, 1.16), 0.012, segments=4, colour=BLACK)
            b.box("fixed", (0.98, s * 0.73, 1.2), (0.03, 0.13, 0.1), colour=BLACK)
            b.box("fixed", (-0.84, s * 0.625, 0.68), (0.84, 0.012, 0.07), colour=rgb("#d9a62b"))
        b.box("lights", (-1.31, s * 0.48, 0.62), (0.05, 0.12, 0.14), colour=TAIL)
        b.wheel(-0.82, s * 0.56, 0.23, 0.13, seg)
        b.box("fixed", (-0.82, s * 0.6, 0.42), (0.6, 0.1, 0.1), colour=BLACK)
    b.hull("glass", [(0.885, 1.06, 0.48), (0.7, 1.58, 0.51), (0.68, 1.58, 0.51), (0.865, 1.06, 0.48)], colour=rgb("#6f8288"))
    b.bar("fixed", (0.89, -0.49, 1.05), (0.89, 0.49, 1.05), 0.025, segments=5, colour=BLACK)
    b.wheel(1.12, 0.0001, 0.23, 0.12, seg)
    # Passenger bench and driver
    b.box("fixed", (-0.72, 0, 0.72), (0.5, 1.1, 0.18), colour=SEAT)
    b.box("fixed", (-0.96, 0, 1.0), (0.12, 1.1, 0.5), colour=SEAT)
    b.box("fixed", (0.02, 0, 0.62), (0.34, 0.6, 0.3), colour=SEAT)
    seated(b, 0.06, 0.0, 0.8, KHAKI, reach=0.56, far=far, knees=False)
    if not far:
        b.bar("fixed", (0.66, -0.3, 1.05), (0.66, 0.3, 1.05), 0.02, segments=5, colour=BLACK)
        b.box("fixed", (1.245, 0, 0.62), (0.02, 0.34, 0.09), colour=PLATE)
    b.cylinder("lights", (1.15, 0, 0.86), 0.095, 0.095, 0.08, segments=seg, axis="X", colour=HEAD)
    b.finalize_and_export(f"auto-rickshaw-{'far' if far else 'near'}.glb")


def build_e_rickshaw(far: bool):
    """Battery rickshaw: tube frame, flat canopy, facing benches, riders."""
    reset_scene()
    b = PartBuilder()
    seg = 8 if far else 12
    edge = 0.0 if far else 0.05
    b.hull("paint", [(1.2, 0.36, 0.34), (1.26, 0.62, 0.38), (1.1, 1.0, 0.44), (0.96, 1.02, 0.45), (0.9, 0.36, 0.42)], edge=edge)
    b.box("fixed", (-0.1, 0, 0.42), (2.2, 1.0, 0.1), colour=TRIM)
    for s in (-1, 1):
        b.box("paint", (-0.62, s * 0.5, 0.64), (1.2, 0.05, 0.34))
        for x, top in ((0.98, 0.9), (0.18, 0.18), (-1.2, -1.2)):
            b.bar("fixed", (x, s * 0.47, 0.44), (top, s * 0.5, 1.76), 0.022, segments=5, colour=CHROME)
        if not far:
            b.bar("fixed", (0.18, s * 0.5, 0.98), (-1.2, s * 0.5, 0.98), 0.016, segments=5, colour=CHROME)
        b.wheel(-0.8, s * 0.48, 0.25, 0.1, seg)
        b.box("lights", (-1.24, s * 0.4, 0.56), (0.04, 0.1, 0.1), colour=TAIL)
    b.hull("cloth", [(1.14, 1.72, 0.55), (1.08, 1.8, 0.54), (-0.1, 1.86, 0.54), (-1.28, 1.8, 0.54), (-1.32, 1.7, 0.55)], colour=WHITE_SOFT, edge=edge)
    b.hull("glass", [(1.03, 1.04, 0.42), (0.95, 1.62, 0.46), (0.93, 1.62, 0.46), (1.01, 1.04, 0.42)], colour=rgb("#7d9096"))
    b.wheel(1.08, 0.0001, 0.25, 0.1, seg)
    b.box("fixed", (0.36, 0, 0.62), (0.32, 0.8, 0.28), colour=SEAT)
    b.box("fixed", (-0.92, 0, 0.66), (0.42, 0.92, 0.2), colour=SEAT)
    b.box("fixed", (-1.14, 0, 0.94), (0.08, 0.92, 0.36), colour=SEAT)
    seated(b, 0.38, 0, 0.78, rgb("#5f5a52"), reach=0.5, far=far)
    seated(b, -0.9, 0.24, 0.8, rgb("#7a3c38"), reach=0.24, far=far)
    seated(b, -0.9, -0.24, 0.8, rgb("#3e4e63"), reach=0.24, far=far)
    b.cylinder("lights", (1.25, 0, 0.8), 0.08, 0.08, 0.05, segments=seg, axis="X", colour=HEAD)
    b.finalize_and_export(f"e-rickshaw-{'far' if far else 'near'}.glb")


WHITE_SOFT = (0.95, 0.95, 0.95)


def build_two_wheeler(far: bool):
    """Gearless scooter with a helmeted rider."""
    reset_scene()
    b = PartBuilder()
    seg = 8 if far else 14
    edge = 0.0 if far else 0.05
    b.hull("paint", [(-0.08, 0.36, 0.13), (-0.06, 0.66, 0.15), (-0.5, 0.74, 0.15), (-0.86, 0.72, 0.09), (-0.78, 0.5, 0.13), (-0.4, 0.34, 0.14)], edge=edge)
    b.hull("paint", [(0.42, 0.34, 0.16), (0.5, 0.92, 0.17), (0.6, 0.96, 0.1), (0.68, 0.5, 0.1), (0.56, 0.34, 0.13)], edge=edge)
    b.hull("paint", [(0.86, 0.36, 0.07), (0.74, 0.54, 0.08), (0.56, 0.5, 0.08), (0.62, 0.42, 0.07), (0.74, 0.46, 0.07)])
    b.box("fixed", (0.18, 0, 0.34), (0.56, 0.3, 0.06), colour=TRIM)
    b.hull("fixed", [(0.0, 0.7, 0.13), (-0.04, 0.79, 0.14), (-0.76, 0.82, 0.12), (-0.8, 0.74, 0.1)], colour=BLACK, edge=edge * 0.5)
    b.bar("fixed", (0.52, 0, 0.92), (0.44, 0, 1.06), 0.05, 0.04, 6, TRIM)
    b.bar("fixed", (0.42, -0.31, 1.06), (0.42, 0.31, 1.06), 0.02, segments=5, colour=BLACK)
    b.wheel(0.66, 0.0001, 0.24, 0.1, seg)
    b.wheel(-0.56, 0.0001, 0.24, 0.11, seg)
    if not far:
        for s in (-1, 1):
            b.bar("fixed", (0.42, s * 0.26, 1.07), (0.44, s * 0.32, 1.26), 0.008, segments=4, colour=BLACK)
            b.box("fixed", (0.44, s * 0.33, 1.29), (0.02, 0.11, 0.07), colour=BLACK)
        b.box("fixed", (-0.88, 0, 0.56), (0.02, 0.2, 0.12), colour=PLATE)
    seated(b, -0.22, 0, 0.88, (1, 1, 1), part="cloth", reach=0.6, far=far, helmet=True)
    b.box("lights", (0.6, 0, 0.98), (0.07, 0.16, 0.12), colour=HEAD)
    b.box("lights", (-0.87, 0, 0.7), (0.04, 0.14, 0.07), colour=TAIL)
    b.finalize_and_export(f"two-wheeler-{'far' if far else 'near'}.glb")


def build_cart(far: bool):
    """Chai and snack cart with its vendor."""
    reset_scene()
    b = PartBuilder()
    seg = 8 if far else 14
    wood, dark = rgb("#8a6340"), rgb("#5f432c")
    b.box("fixed", (0, 0, 0.84), (1.9, 1.0, 0.08), colour=wood)
    b.box("fixed", (0, 0, 0.62), (1.7, 0.86, 0.34), colour=dark)
    if not far:
        for s in (-1, 1):
            b.box("fixed", (0, s * 0.49, 0.95), (1.9, 0.03, 0.14), colour=wood)
    for s in (-1, 1):
        for x in (-0.6, 0.6):
            b.cylinder("fixed", (x, s * 0.5, 0.3), 0.3, 0.3, 0.05, segments=seg, axis="Y", colour=BLACK)
            b.cylinder("fixed", (x, s * 0.53, 0.3), 0.22, 0.22, 0.02, segments=seg, axis="Y", colour=dark)
    b.bar("fixed", (0, 0, 0.8), (0.05, 0, 2.25), 0.025, segments=5, colour=CHROME)
    b.loft("paint", [(1.98, 1.25, 1.25, 0.05), (2.03, 1.24, 1.24, 0.05), (2.2, 0.75, 0.75, 0.05), (2.32, 0.06, 0.06, 0.05)], 8, lambda co: (1, 1, 1) if co.z > 2.0 else (0.6, 0.6, 0.6))
    b.cylinder("fixed", (0.5, 0.1, 1.06), 0.17, 0.2, 0.34, segments=seg, colour=CHROME)
    b.cylinder("fixed", (0.5, 0.1, 0.92), 0.2, 0.2, 0.08, segments=seg, colour=BLACK)
    for i, c in enumerate(("#c98a3a", "#d8c08a", "#a5482c")):
        b.loft("fixed", [(0.89, 0.15, 0.15, -0.66 + i * 0.34, -0.2), (0.98, 0.08, 0.08, -0.66 + i * 0.34, -0.2)], 7, rgb(c))
    if not far:
        for i in range(4):
            b.cylinder("fixed", (-0.7 + i * 0.13, 0.28, 0.93), 0.035, 0.045, 0.1, segments=6, colour=rgb("#b9764a"))
    # Vendor
    b.loft("cloth", [(0.82, 0.12, 0.17, 0, 0.95), (1.1, 0.12, 0.17, 0, 0.95), (1.32, 0.12, 0.205, 0, 0.95), (1.42, 0.06, 0.08, 0, 0.95)], 9)
    for s in (-1, 1):
        b.bar("fixed", (s * 0.08, 0.95, 0.86), (s * 0.09, 0.95, 0.04), 0.08, 0.055, 6, TROUSERS)
        b.bar("cloth", (s * 0.19, 0.95, 1.32), (s * 0.24, 0.72, 1.08), 0.055, 0.045, 6)
        b.bar("cloth", (s * 0.24, 0.72, 1.08), (s * 0.16, 0.5, 1.08), 0.045, 0.036, 6)
    b.sphere("fixed", (0, 0.94, 1.55), 0.108, scale=(0.85, 0.95, 1.12), subdivisions=1 if far else 2, colour=SKIN)
    b.sphere("cloth", (0, 0.965, 1.6), 0.115, scale=(0.9, 0.95, 0.9), subdivisions=1 if far else 2, colour=(0.6, 0.6, 0.6))
    b.finalize_and_export(f"cart-{'far' if far else 'near'}.glb")


def run():
    for far in (False, True):
        build_car(far)
        build_bus(far)
        build_auto_rickshaw(far)
        build_e_rickshaw(far)
        build_two_wheeler(far)
        build_cart(far)


if __name__ == "__main__":
    run()
