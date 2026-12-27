"""Run all ClearAir procedural Blender builders and write public/models/*.glb.

Usage:
  blender --background --python scripts/blender/build_all.py
"""
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
import build_people
import build_shelters
import build_trees
import build_vehicles
from common import OUT_DIR


def main():
    build_vehicles.run()
    build_people.run()
    build_trees.run()
    build_shelters.run()
    total = sum(os.path.getsize(os.path.join(OUT_DIR, f)) for f in os.listdir(OUT_DIR) if f.endswith(".glb"))
    print(f"\nTotal GLB size: {total} bytes ({total / 1024:.1f} KB)")


if __name__ == "__main__":
    main()
