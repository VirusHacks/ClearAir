"""Render the four Start-page India Gate preview PNGs (1200x720) in Blender.

Reads the flattened scene GLB exported by `/dev/export-india-gate` (default:
`.cache/india-gate-scene.glb`), lights it for four conditions (`day-low`,
`day-high`, `night-low`, `night-high`), and writes PNGs to `.cache/previews/`.
`scripts/blender/export-india-gate.mts` converts those PNGs to WebP (<= 150 KB)
in `public/previews/`.

Usage:
  blender --background --python scripts/blender/render-previews.py -- \
    --glb .cache/india-gate-scene.glb --out .cache/previews
"""
import math
import os
import sys
import bpy
from mathutils import Vector

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))


def parse_args():
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    out = {
        "glb": os.path.join(REPO_ROOT, ".cache", "india-gate-scene.glb"),
        "out": os.path.join(REPO_ROOT, ".cache", "previews"),
    }
    for i in range(0, len(argv) - 1, 2):
        if argv[i] == "--glb":
            out["glb"] = argv[i + 1]
        elif argv[i] == "--out":
            out["out"] = argv[i + 1]
    return out


# LOOK: four India Gate preview lighting, sky, and mist presets (day/night x low/high smog)
PRESETS = {
    "day-low": {
        "night": False,
        "sky_color": (0.64, 0.77, 0.87, 1.0),
        "world_strength": 0.95,
        "sun_color": (1.0, 0.92, 0.8),
        "sun_energy": 3.4,
        "sun_rot": (math.radians(52), math.radians(14), math.radians(-38)),
        "mist_start": 95.0,
        "mist_depth": 420.0,
        "haze_color": (0.76, 0.81, 0.85),
        "haze_strength": 0.22,
        "wash_energy": 0.0,
    },
    "day-high": {
        "night": False,
        "sky_color": (0.67, 0.63, 0.57, 1.0),
        "world_strength": 0.85,
        "sun_color": (0.95, 0.85, 0.72),
        "sun_energy": 1.9,
        "sun_rot": (math.radians(55), math.radians(14), math.radians(-38)),
        "mist_start": 42.0,
        "mist_depth": 185.0,
        "haze_color": (0.69, 0.64, 0.56),
        "haze_strength": 0.78,
        "wash_energy": 0.0,
    },
    "night-low": {
        "night": True,
        "sky_color": (0.04, 0.08, 0.16, 1.0),
        "world_strength": 0.45,
        "sun_color": (0.62, 0.75, 1.0),
        "sun_energy": 0.75,
        "sun_rot": (math.radians(48), math.radians(-18), math.radians(140)),
        "mist_start": 90.0,
        "mist_depth": 380.0,
        "haze_color": (0.09, 0.14, 0.24),
        "haze_strength": 0.3,
        "wash_energy": 45000.0,
    },
    "night-high": {
        "night": True,
        "sky_color": (0.11, 0.13, 0.16, 1.0),
        "world_strength": 0.48,
        "sun_color": (0.65, 0.72, 0.85),
        "sun_energy": 0.55,
        "sun_rot": (math.radians(48), math.radians(-18), math.radians(140)),
        "mist_start": 40.0,
        "mist_depth": 175.0,
        "haze_color": (0.16, 0.18, 0.21),
        "haze_strength": 0.78,
        "wash_energy": 36000.0,
    },
}


def setup_scene(glb_path: str):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=glb_path)

    scene = bpy.context.scene
    # Use Cycles CPU (deterministic headless rendering on macOS without requiring a window server)
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 24
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 1200
    scene.render.resolution_y = 720
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.exposure = 0.0

    # Enable Mist pass for deterministic atmospheric smog/haze compositing
    bpy.context.view_layer.use_pass_mist = True

    # LOOK: India Gate hero preview camera framing
    cam_data = bpy.data.cameras.new("PreviewCamera")
    cam_data.lens = 38.0
    cam_data.clip_start = 0.5
    cam_data.clip_end = 1500.0
    cam_obj = bpy.data.objects.new("PreviewCamera", cam_data)
    scene.collection.objects.link(cam_obj)
    scene.camera = cam_obj
    # glTF Y-up -> Blender Z-up: Three (-82, 52, 48) maps to Blender (-82, -48, 52)
    cam_pos = Vector((-84.0, -50.0, 50.0))
    target = Vector((0.0, 0.0, 14.0))
    cam_obj.location = cam_pos
    cam_obj.rotation_euler = (target - cam_pos).to_track_quat("-Z", "Y").to_euler()

    # Directional Sun/Moon
    sun_data = bpy.data.lights.new("Sun", type="SUN")
    sun_obj = bpy.data.objects.new("Sun", sun_data)
    scene.collection.objects.link(sun_obj)

    # Warm floodlight washing India Gate at night
    wash_data = bpy.data.lights.new("MonumentWash", type="POINT")
    wash_data.color = (1.0, 0.72, 0.42)
    wash_data.shadow_soft_size = 6.0
    wash_obj = bpy.data.objects.new("MonumentWash", wash_data)
    wash_obj.location = (-24.0, -6.0, 14.0)
    scene.collection.objects.link(wash_obj)

    # World sky
    world = bpy.data.worlds.new("PreviewWorld")
    world.use_nodes = True
    scene.world = world

    return scene, sun_obj, wash_obj, world


def setup_compositor(scene, haze_color, haze_strength):
    tree = getattr(scene, "compositing_node_group", None)
    if tree is None:
        tree = bpy.data.node_groups.new("PreviewCompositor", "CompositorNodeTree")
        scene.compositing_node_group = tree
    tree.nodes.clear()

    rl = tree.nodes.new("CompositorNodeRLayers")
    mix = tree.nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    mix.blend_type = "MIX"
    mix.inputs["B"].default_value = (haze_color[0], haze_color[1], haze_color[2], 1.0)

    math_node = tree.nodes.new("ShaderNodeMath")
    math_node.operation = "MULTIPLY"
    math_node.inputs[1].default_value = haze_strength

    out = tree.nodes.new("NodeGroupOutput")
    if not any(s.name == "Image" for s in tree.interface.items_tree):
        tree.interface.new_socket("Image", in_out="OUTPUT", socket_type="NodeSocketColor")

    tree.links.new(rl.outputs["Mist"], math_node.inputs[0])
    tree.links.new(math_node.outputs["Value"], mix.inputs["Factor"])
    tree.links.new(rl.outputs["Image"], mix.inputs["A"])
    tree.links.new(mix.outputs["Result"], out.inputs["Image"])


def main():
    args = parse_args()
    os.makedirs(args["out"], exist_ok=True)
    if not os.path.exists(args["glb"]):
        raise FileNotFoundError(f"Exported scene GLB not found: {args['glb']}")

    scene, sun_obj, wash_obj, world = setup_scene(args["glb"])
    bg = world.node_tree.nodes.get("Background")

    for name, cfg in PRESETS.items():
        if bg:
            bg.inputs["Color"].default_value = cfg["sky_color"]
            bg.inputs["Strength"].default_value = cfg["world_strength"]
        sun_obj.data.color = cfg["sun_color"]
        sun_obj.data.energy = cfg["sun_energy"]
        sun_obj.rotation_euler = cfg["sun_rot"]
        wash_obj.data.energy = cfg["wash_energy"]
        world.mist_settings.start = cfg["mist_start"]
        world.mist_settings.depth = cfg["mist_depth"]
        world.mist_settings.falloff = "QUADRATIC"

        setup_compositor(scene, cfg["haze_color"], cfg["haze_strength"])
        out_png = os.path.join(args["out"], f"india-gate-{name}.png")
        scene.render.filepath = out_png
        bpy.ops.render.render(write_still=True)
        print(f"rendered {out_png}")


if __name__ == "__main__":
    main()
