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


def rgb(hex_colour: str):
    """sRGB hex -> linear RGB, the space glTF vertex colours use."""
    h = hex_colour.lstrip("#")
    out = []
    for i in (0, 2, 4):
        c = int(h[i : i + 2], 16) / 255
        out.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return tuple(out)


WHITE = (1.0, 1.0, 1.0)


class PartBuilder:
    """Accumulates coloured primitives into named mesh parts (paint, fixed, glass, lights, cloth).

    Every primitive takes `colour` (linear RGB from `rgb`). Tinted parts keep it
    near white, because palette.ts multiplies a per-instance colour on top.
    """

    def __init__(self, smooth_angle=38):
        self.parts = {}
        self.smooth_angle = smooth_angle

    def bm(self, part: str):
        if part not in self.parts:
            bm = bmesh.new()
            bm.loops.layers.float_color.new("Color")
            self.parts[part] = bm
        return self.parts[part]

    def _paint(self, bm, faces, colour):
        layer = bm.loops.layers.float_color["Color"]
        for f in faces:
            for loop in f.loops:
                c = colour(loop.vert.co) if callable(colour) else colour
                loop[layer] = (c[0], c[1], c[2], 1.0)

    def _colour_new(self, bm, before, colour):
        self._paint(bm, [f for f in bm.faces if f not in before], colour)

    def box(self, part, center, size, rot_z=0.0, rot_y=0.0, bevel=0.0, colour=WHITE):
        bm = self.bm(part)
        before = set(bm.faces)
        mat = (
            Matrix.Translation(center)
            @ Matrix.Rotation(rot_z, 4, "Z")
            @ Matrix.Rotation(rot_y, 4, "Y")
            @ Matrix.Diagonal((*size, 1.0))
        )
        ret = bmesh.ops.create_cube(bm, size=1.0, matrix=mat)
        if bevel > 0.0:
            edges = list({e for v in ret["verts"] for e in v.link_edges})
            bmesh.ops.bevel(bm, geom=edges, offset=bevel, segments=1, affect="EDGES", clamp_overlap=True)
        self._colour_new(bm, before, colour)

    def cylinder(self, part, center, radius_bottom, radius_top, depth, segments=12, axis="Z", rot_z=0.0, colour=WHITE):
        bm = self.bm(part)
        before = set(bm.faces)
        rot = Matrix.Identity(4)
        if axis == "X":
            rot = Matrix.Rotation(math.pi / 2, 4, "Y")
        elif axis == "Y":
            rot = Matrix.Rotation(math.pi / 2, 4, "X")
        mat = Matrix.Translation(center) @ Matrix.Rotation(rot_z, 4, "Z") @ rot
        bmesh.ops.create_cone(
            bm, cap_ends=True, segments=segments, radius1=radius_bottom, radius2=radius_top, depth=depth, matrix=mat
        )
        self._colour_new(bm, before, colour)

    def sphere(self, part, center, radius, scale=(1.0, 1.0, 1.0), subdivisions=2, colour=WHITE):
        bm = self.bm(part)
        before = set(bm.faces)
        mat = Matrix.Translation(center) @ Matrix.Diagonal((*scale, 1.0))
        bmesh.ops.create_icosphere(bm, subdivisions=subdivisions, radius=radius, matrix=mat)
        self._colour_new(bm, before, colour)

    def bar(self, part, a, b, ra, rb=None, segments=6, colour=WHITE):
        """Tapered rod between two points: limbs, pillars, frames, branches."""
        a, b = Vector(a), Vector(b)
        d = b - a
        bm = self.bm(part)
        before = set(bm.faces)
        mat = Matrix.Translation((a + b) / 2) @ d.to_track_quat("Z", "Y").to_matrix().to_4x4()
        bmesh.ops.create_cone(
            bm, cap_ends=True, segments=segments, radius1=ra, radius2=ra if rb is None else rb, depth=d.length, matrix=mat
        )
        self._colour_new(bm, before, colour)

    def _skin(self, part, rings, colour, caps=True):
        bm = self.bm(part)
        rows = [[bm.verts.new(p) for p in ring] for ring in rings]
        n = len(rows[0])
        faces = []
        for r0, r1 in zip(rows, rows[1:]):
            for i in range(n):
                faces.append(bm.faces.new((r0[i], r0[(i + 1) % n], r1[(i + 1) % n], r1[i])))
        if caps:
            faces += [bm.faces.new(rows[0][::-1]), bm.faces.new(rows[-1])]
        self._paint(bm, faces, colour)

    def loft(self, part, sections, segments=10, colour=WHITE, square=1.0):
        """Skin rounded sections stacked in Z. Section: (z, half_x, half_y, x, y). `square` < 1 squares the corners."""
        rings = []
        for sec in sections:
            z, rx, ry = sec[:3]
            ox, oy = (list(sec[3:]) + [0, 0])[:2]
            ring = []
            for i in range(segments):
                a = 2 * math.pi * i / segments
                ca, sa = math.cos(a), math.sin(a)
                ring.append((ox + rx * math.copysign(abs(ca) ** square, ca), oy + ry * math.copysign(abs(sa) ** square, sa), z))
            rings.append(ring)
        self._skin(part, rings, colour)

    def hull(self, part, profile, colour=WHITE, edge=0.0):
        """Side silhouette [(x, z, half_width)] stretched across Y. `edge` rounds the outer corners."""
        cx = sum(p[0] for p in profile) / len(profile)
        cz = sum(p[1] for p in profile) / len(profile)

        def ring(side, inset):
            out = []
            for x, z, w in profile:
                d = math.hypot(cx - x, cz - z) or 1
                k = inset / d
                out.append((x + (cx - x) * k, side * (w if inset else w - edge), z + (cz - z) * k))
            return out

        rings = [ring(-1, edge), ring(-1, 0), ring(1, 0), ring(1, edge)] if edge else [ring(-1, 0), ring(1, 0)]
        self._skin(part, rings, colour)

    def leaf(self, part, center, normal, size, spin, colour):
        """One folded leaf spray (two triangles)."""
        bm = self.bm(part)
        q = Vector(normal).to_track_quat("Z", "Y").to_matrix().to_4x4()
        mat = Matrix.Translation(center) @ q @ Matrix.Rotation(spin, 4, "Z")
        pts = [(-size, 0, 0), (0, -size * 0.62, size * 0.22), (size, 0, 0), (0, size * 0.62, size * 0.22)]
        v = [bm.verts.new(mat @ Vector(p)) for p in pts]
        self._paint(bm, [bm.faces.new((v[0], v[1], v[2])), bm.faces.new((v[0], v[2], v[3]))], colour)

    def wheel(self, x, y, r, width, segments, hub="#9a9b9a"):
        side = 1 if y > 0 else -1
        self.cylinder("fixed", (x, y, r), r, r, width, segments=segments, axis="Y", colour=rgb("#1b1b1c"))
        self.cylinder("fixed", (x, y + side * width * 0.5, r), r * 0.6, r * 0.6, 0.02, segments=max(6, segments - 4), axis="Y", colour=rgb(hub))

    def finalize_and_export(self, filename: str, normals_from=None):
        """`normals_from` maps (part, vertex position) to a shading normal, used for soft tree crowns."""
        os.makedirs(OUT_DIR, exist_ok=True)
        objs = []
        for part_name in sorted(self.parts.keys()):
            bm = self.parts[part_name]
            if not (normals_from and part_name == "paint"):
                bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
            mesh = bpy.data.meshes.new(part_name)
            bm.to_mesh(mesh)
            bm.free()
            mesh.shade_smooth()
            if normals_from and part_name == "paint":
                mesh.normals_split_custom_set_from_vertices([normals_from(v.co) for v in mesh.vertices])
            else:
                mesh.set_sharp_from_angle(angle=math.radians(self.smooth_angle))
            mesh.color_attributes.active_color_index = 0
            mesh.color_attributes.render_color_index = 0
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
            export_vertex_color="ACTIVE",
            export_draco_mesh_compression_enable=False,
        )
        size = os.path.getsize(out_path)
        tris = sum(len(o.data.polygons) for o in objs)
        print(f"wrote {filename:32s} {size:6d} bytes  parts={len(objs)}  polys={tris}")
        return out_path
