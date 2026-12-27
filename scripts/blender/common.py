"""Shared helpers for deterministic ClearAir procedural Blender -> GLB builds.

Coordinate contract (Three.js Y-up after glTF export):
- Origin (0, 0, 0) is ground centre (base of tyres / feet / trunk sits at Blender Z = 0).
- Forward is +X (matches winter.ts traffic path tangent).
- Width is along Y in Blender (-Z/+Z in Three.js).
- Named mesh parts match the build spec: paint, fixed, glass, lights, cloth.
"""
import math
import os
import bpy
import bmesh
from mathutils import Matrix, Vector

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT_DIR = os.path.join(REPO_ROOT, "public", "models")

# LOOK: placeholder base colours for Blender material preview only (runtime colours come from palette.ts)
PART_COLORS = {
    "paint": (0.85, 0.85, 0.85, 1.0),
    "fixed": (0.22, 0.24, 0.28, 1.0),
    "glass": (0.16, 0.26, 0.34, 1.0),
    "lights": (1.0, 0.92, 0.72, 1.0),
    "cloth": (0.82, 0.82, 0.82, 1.0),
}


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def get_material(name: str):
    mat = bpy.data.materials.get(name)
    if mat is None:
        mat = bpy.data.materials.new(name=name)
        mat.use_nodes = True
        bsdf = mat.node_tree.nodes.get("Principled BSDF")
        if bsdf:
            bsdf.inputs["Base Color"].default_value = PART_COLORS.get(name, (0.7, 0.7, 0.7, 1.0))
            bsdf.inputs["Roughness"].default_value = 0.25 if name == "glass" else 0.8
    return mat


class PartBuilder:
    """Accumulates simple primitives into named BMesh parts (paint, fixed, glass, lights, cloth)."""

    def __init__(self):
        self.parts = {}

    def bm(self, part: str):
        if part not in self.parts:
            self.parts[part] = bmesh.new()
        return self.parts[part]

    def box(self, part: str, center, size, rot_z=0.0, rot_y=0.0, bevel=0.0):
        bm = self.bm(part)
        sx, sy, sz = size
        cx, cy, cz = center
        mat = (
            Matrix.Translation((cx, cy, cz))
            @ Matrix.Rotation(rot_z, 4, "Z")
            @ Matrix.Rotation(rot_y, 4, "Y")
            @ Matrix.Diagonal((sx, sy, sz, 1.0))
        )
        ret = bmesh.ops.create_cube(bm, size=1.0, matrix=mat)
        if bevel > 0.0:
            verts = ret["verts"]
            edges = list({e for v in verts for e in v.link_edges})
            bmesh.ops.bevel(bm, geom=edges, offset=bevel, segments=1, affect="EDGES", clamp_overlap=True)

    def cylinder(self, part: str, center, radius_bottom, radius_top, depth, segments=12, axis="Z", rot_z=0.0):
        bm = self.bm(part)
        cx, cy, cz = center
        rot = Matrix.Identity(4)
        if axis == "X":
            rot = Matrix.Rotation(math.pi / 2, 4, "Y")
        elif axis == "Y":
            rot = Matrix.Rotation(math.pi / 2, 4, "X")
        mat = Matrix.Translation((cx, cy, cz)) @ Matrix.Rotation(rot_z, 4, "Z") @ rot
        bmesh.ops.create_cone(
            bm,
            cap_ends=True,
            cap_tris=False,
            segments=segments,
            radius1=radius_bottom,
            radius2=radius_top,
            depth=depth,
            matrix=mat,
        )

    def sphere(self, part: str, center, radius, scale=(1.0, 1.0, 1.0), subdivisions=2):
        bm = self.bm(part)
        cx, cy, cz = center
        mat = Matrix.Translation((cx, cy, cz)) @ Matrix.Diagonal((scale[0], scale[1], scale[2], 1.0))
        bmesh.ops.create_icosphere(bm, subdivisions=subdivisions, radius=radius, matrix=mat)

    def wedge(self, part: str, x0, x1, y_half, z_bottom, z_front, z_back):
        """Sloped hood / windshield / auto-rickshaw nose wedge."""
        bm = self.bm(part)
        verts = [
            bm.verts.new((x0, -y_half, z_bottom)),
            bm.verts.new((x1, -y_half, z_bottom)),
            bm.verts.new((x1, y_half, z_bottom)),
            bm.verts.new((x0, y_half, z_bottom)),
            bm.verts.new((x0, -y_half, z_back)),
            bm.verts.new((x1, -y_half, z_front)),
            bm.verts.new((x1, y_half, z_front)),
            bm.verts.new((x0, y_half, z_back)),
        ]
        faces = [
            (0, 3, 2, 1),
            (4, 5, 6, 7),
            (0, 1, 5, 4),
            (2, 3, 7, 6),
            (1, 2, 6, 5),
            (3, 0, 4, 7),
        ]
        for f in faces:
            bm.faces.new([verts[i] for i in f])

    def finalize_and_export(self, filename: str):
        os.makedirs(OUT_DIR, exist_ok=True)
        objs = []
        for part_name in sorted(self.parts.keys()):
            bm = self.parts[part_name]
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
            mesh = bpy.data.meshes.new(part_name)
            bm.to_mesh(mesh)
            bm.free()
            obj = bpy.data.objects.new(part_name, mesh)
            obj.data.materials.append(get_material(part_name))
            bpy.context.scene.collection.objects.link(obj)
            objs.append(obj)

        out_path = os.path.join(OUT_DIR, filename)
        bpy.ops.export_scene.gltf(
            filepath=out_path,
            export_format="GLB",
            export_yup=True,
            export_apply=True,
            export_normals=True,
            export_texcoords=False,
            export_materials="EXPORT",
            export_draco_mesh_compression_enable=False,
        )
        size = os.path.getsize(out_path)
        tris = sum(len(o.data.polygons) for o in objs)
        print(f"wrote {filename:32s} {size:6d} bytes  parts={len(objs)}  polys={tris}")
        return out_path
