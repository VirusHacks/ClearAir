"""Procedural Delhi vehicles and street cart (near + far LODs).

LOOK: base vehicle proportions and part layout; visual finish refines curves & details.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from common import PartBuilder, reset_scene


def build_car(far: bool):
    reset_scene()
    b = PartBuilder()
    wseg = 8 if far else 14
    bev = 0.0 if far else 0.06
    # Lower body + sloped hood + trunk
    b.box("paint", (0.0, 0.0, 0.62), (4.15, 1.78, 0.64), bevel=bev)
    b.wedge("paint", 0.65, 2.02, 0.84, 0.88, 0.72, 1.0)
    # Greenhouse & roof
    b.box("glass", (-0.18, 0.0, 1.18), (2.25, 1.56, 0.52))
    b.box("paint", (-0.22, 0.0, 1.48), (1.95, 1.52, 0.14), bevel=bev * 0.6)
    # Bumpers
    b.box("fixed", (2.06, 0.0, 0.42), (0.14, 1.74, 0.24))
    b.box("fixed", (-2.06, 0.0, 0.42), (0.14, 1.74, 0.24))
    # Wheels
    for x in (-1.32, 1.32):
        for y in (-0.82, 0.82):
            b.cylinder("fixed", (x, y, 0.34), 0.34, 0.34, 0.22, segments=wseg, axis="Y")
    # Headlights + taillights
    for y in (-0.62, 0.62):
        b.box("lights", (2.09, y, 0.68), (0.08, 0.34, 0.18))
        b.box("lights", (-2.09, y, 0.68), (0.08, 0.34, 0.16))
    b.finalize_and_export(f"car-{'far' if far else 'near'}.glb")


def build_bus(far: bool):
    reset_scene()
    b = PartBuilder()
    wseg = 8 if far else 14
    bev = 0.0 if far else 0.07
    # DTC low-floor bus body
    b.box("paint", (0.0, 0.0, 0.85), (9.5, 2.42, 0.92), bevel=bev)
    b.box("paint", (0.0, 0.0, 2.75), (9.45, 2.4, 0.32), bevel=bev)
    b.box("glass", (0.05, 0.0, 1.95), (9.15, 2.3, 1.28))
    if not far:
        for x in (-3.6, -2.1, -0.6, 0.9, 2.4, 3.8):
            b.box("paint", (x, 0.0, 1.95), (0.12, 2.41, 1.32))
        b.box("fixed", (0.0, 0.0, 3.0), (4.2, 1.5, 0.22))  # roof AC unit
    for x in (-3.0, 2.95):
        for y in (-1.12, 1.12):
            b.cylinder("fixed", (x, y, 0.45), 0.45, 0.45, 0.28, segments=wseg, axis="Y")
    for y in (-0.84, 0.84):
        b.box("lights", (4.76, y, 0.78), (0.08, 0.42, 0.22))
        b.box("lights", (-4.76, y, 0.82), (0.08, 0.36, 0.24))
    b.finalize_and_export(f"bus-{'far' if far else 'near'}.glb")


def build_auto_rickshaw(far: bool):
    reset_scene()
    b = PartBuilder()
    wseg = 8 if far else 12
    # Classic Delhi green lower body + sloped front cowl
    b.box("paint", (-0.1, 0.0, 0.56), (2.25, 1.34, 0.68), bevel=0.0 if far else 0.05)
    b.wedge("paint", 0.72, 1.35, 0.56, 0.35, 0.78, 1.12)
    # Windshield + open side pillars
    b.box("glass", (0.88, 0.0, 1.28), (0.08, 1.06, 0.46), rot_y=-0.22)
    # Yellow canvas canopy (cloth)
    b.box("cloth", (-0.18, 0.0, 1.66), (2.1, 1.36, 0.26), bevel=0.0 if far else 0.06)
    b.box("cloth", (-1.18, 0.0, 1.22), (0.14, 1.3, 0.72))
    # Rear pillars + 3 wheels
    if not far:
        for y in (-0.6, 0.6):
            b.box("fixed", (0.65, y, 1.25), (0.07, 0.07, 0.72))
            b.box("fixed", (-0.45, y, 1.25), (0.07, 0.07, 0.72))
    b.cylinder("fixed", (1.02, 0.0, 0.26), 0.26, 0.26, 0.16, segments=wseg, axis="Y")
    for y in (-0.62, 0.62):
        b.cylinder("fixed", (-0.78, y, 0.26), 0.26, 0.26, 0.18, segments=wseg, axis="Y")
    b.box("lights", (1.36, 0.0, 0.74), (0.08, 0.24, 0.2))
    b.finalize_and_export(f"auto-rickshaw-{'far' if far else 'near'}.glb")


def build_e_rickshaw(far: bool):
    reset_scene()
    b = PartBuilder()
    wseg = 8 if far else 12
    # Flat bed + painted side panels
    b.box("fixed", (0.0, 0.0, 0.48), (2.5, 1.16, 0.32))
    b.box("paint", (-0.12, 0.0, 0.85), (2.18, 1.18, 0.42))
    # Canopy roof + corner posts
    b.box("cloth", (0.0, 0.0, 1.82), (2.58, 1.24, 0.12))
    for x, y in ((1.15, -0.52), (1.15, 0.52), (-1.15, -0.54), (-1.15, 0.54)):
        b.cylinder("fixed", (x, y, 1.2), 0.035, 0.035, 1.24, segments=6)
    b.box("glass", (1.12, 0.0, 1.25), (0.06, 0.96, 0.56))
    # 3 wheels
    b.cylinder("fixed", (0.98, 0.0, 0.26), 0.26, 0.26, 0.14, segments=wseg, axis="Y")
    for y in (-0.55, 0.55):
        b.cylinder("fixed", (-0.82, y, 0.26), 0.26, 0.26, 0.14, segments=wseg, axis="Y")
    b.box("lights", (1.26, 0.0, 0.72), (0.07, 0.22, 0.16))
    b.finalize_and_export(f"e-rickshaw-{'far' if far else 'near'}.glb")


def build_two_wheeler(far: bool):
    reset_scene()
    b = PartBuilder()
    wseg = 8 if far else 12
    # Scooter/motorbike body + apron
    b.box("paint", (0.05, 0.0, 0.56), (1.28, 0.38, 0.38), bevel=0.0 if far else 0.04)
    b.box("paint", (0.68, 0.0, 0.86), (0.22, 0.36, 0.58), rot_y=-0.18)
    # Seat, handlebars, wheels
    b.box("fixed", (-0.22, 0.0, 0.84), (0.76, 0.32, 0.14))
    b.cylinder("fixed", (0.82, 0.0, 1.14), 0.03, 0.03, 0.62, segments=6, axis="Y")
    for x in (-0.62, 0.72):
        b.cylinder("fixed", (x, 0.0, 0.28), 0.28, 0.28, 0.12, segments=wseg, axis="Y")
    # Rider torso + helmet (cloth tinted per instance)
    b.cylinder("cloth", (-0.16, 0.0, 1.26), 0.18, 0.22, 0.58, segments=8)
    b.sphere("cloth", (-0.1, 0.0, 1.72), 0.17, subdivisions=1 if far else 2)
    b.box("lights", (0.84, 0.0, 0.96), (0.07, 0.16, 0.14))
    b.finalize_and_export(f"two-wheeler-{'far' if far else 'near'}.glb")


def build_cart(far: bool):
    reset_scene()
    b = PartBuilder()
    wseg = 8 if far else 12
    # Handcart wooden deck + sides
    b.box("fixed", (0.0, 0.0, 0.86), (1.9, 1.0, 0.14))
    b.box("fixed", (0.0, 0.0, 0.62), (1.76, 0.9, 0.36))
    for y in (-0.52, 0.52):
        b.cylinder("fixed", (0.45, y, 0.32), 0.32, 0.32, 0.08, segments=wseg, axis="Y")
    for y in (-0.42, 0.42):
        b.box("fixed", (-0.72, y, 0.32), (0.08, 0.08, 0.64))
    # Umbrella pole + sloped umbrella canopy (paint tinted per instance)
    b.cylinder("fixed", (0.0, 0.0, 1.56), 0.035, 0.035, 1.52, segments=6)
    b.cylinder("paint", (0.0, 0.0, 2.38), 1.32, 0.12, 0.42, segments=6 if far else 8)
    # Chai pot + vendor figure beside cart
    b.cylinder("fixed", (0.42, 0.0, 1.12), 0.2, 0.22, 0.34, segments=8)
    b.cylinder("cloth", (0.0, 0.96, 1.1), 0.18, 0.21, 0.6, segments=8)
    b.sphere("fixed", (0.0, 0.96, 1.58), 0.14, subdivisions=1 if far else 2)
    b.cylinder("fixed", (0.0, 0.96, 0.42), 0.14, 0.16, 0.84, segments=8)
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
