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


# LOOK: four India Gate preview presets (day/night x low/high smog). `horizon` is also
# the haze colour, so distance and sky meet without a line.
PRESETS = {
    "day-low": {
        "zenith": (0.10, 0.27, 0.56),
        "horizon": (0.55, 0.70, 0.82),
        "sky_light": 0.75,
        "sun_color": (1.0, 0.84, 0.64),
        "sun_energy": 4.6,
        "sun_from": (-80, -120, 74),
        "mist_start": 90.0,
        "mist_depth": 520.0,
        "haze": 0.72,
        "wash": 0.0,
        "exposure": 0.35,
    },
    "day-high": {
        "zenith": (0.36, 0.33, 0.29),
        "horizon": (0.50, 0.43, 0.35),
        "sky_light": 1.0,
        "sun_color": (1.0, 0.74, 0.48),
        "sun_energy": 2.3,
        "sun_from": (-80, -120, 66),
        "mist_start": 48.0,
        "mist_depth": 190.0,
        "haze": 0.97,
        "wash": 0.0,
        "exposure": 0.35,
    },
    "night-low": {
        "zenith": (0.006, 0.012, 0.035),
        "horizon": (0.045, 0.05, 0.075),
        "sky_light": 1.3,
        "sun_color": (0.62, 0.72, 1.0),
        "sun_energy": 0.16,
        "sun_from": (-60, 90, 80),
        "mist_start": 90.0,
        "mist_depth": 480.0,
        "haze": 0.75,
        "wash": 70000.0,
        "exposure": 0.5,
    },
    "night-high": {
        "zenith": (0.030, 0.023, 0.018),
        "horizon": (0.105, 0.070, 0.044),
        "sky_light": 1.1,
        "sun_color": (0.75, 0.72, 0.75),
        "sun_energy": 0.08,
        "sun_from": (-60, 90, 80),
        "mist_start": 45.0,
        "mist_depth": 190.0,
        "haze": 0.95,
        "wash": 60000.0,
        "exposure": 0.5,
    },
}


def setup_scene(glb_path: str):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=glb_path)

    scene = bpy.context.scene
    # Use Cycles CPU (deterministic headless rendering on macOS without requiring a window server)
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 48
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 1200
    scene.render.resolution_y = 720
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.exposure = 0.0

    # Enable Mist pass for deterministic atmospheric smog/haze compositing
    bpy.context.view_layer.use_pass_mist = True
    bpy.context.view_layer.use_pass_z = True

    # LOOK: eye-level hero framing. The arch sits high in frame because the Start card
    # puts its caption and button over the lower third.
    cam_data = bpy.data.cameras.new("PreviewCamera")
    cam_data.lens = 33.0
    cam_data.clip_start = 0.5
    cam_data.clip_end = 1500.0
    cam_obj = bpy.data.objects.new("PreviewCamera", cam_data)
    scene.collection.objects.link(cam_obj)
    scene.camera = cam_obj
    cam_pos = Vector((-90.0, -14.0, 6.5))
    cam_obj.location = cam_pos
    cam_obj.rotation_euler = (Vector((0.0, 0.0, 14.5)) - cam_pos).to_track_quat("-Z", "Y").to_euler()

    sun_data = bpy.data.lights.new("Sun", type="SUN")
    sun_data.angle = math.radians(1.2)
    sun_obj = bpy.data.objects.new("Sun", sun_data)
    scene.collection.objects.link(sun_obj)

    # Ground floodlights, two per front, aimed up at the arch
    washes = []
    for side in (-1, 1):
        data = bpy.data.lights.new("Wash", type="SPOT")
        data.color = (1.0, 0.62, 0.30)
        data.spot_size = math.radians(70)
        data.spot_blend = 0.9
        data.shadow_soft_size = 1.5
        lamp = bpy.data.objects.new("Wash", data)
        lamp.location = (-42.0, side * 20.0, 1.0)
        lamp.rotation_euler = (Vector((0.0, side * 3.0, 22.0)) - lamp.location).to_track_quat("-Z", "Y").to_euler()
        scene.collection.objects.link(lamp)
        washes.append(data)

    # Vertical sky gradient. The camera sees it as is; `sky_light` scales it as a light source.
    world = bpy.data.worlds.new("PreviewWorld")
    world.use_nodes = True
    scene.world = world
    nt = world.node_tree
    nt.nodes.clear()
    coord = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.02
    ramp.color_ramp.elements[1].position = 0.62
    path = nt.nodes.new("ShaderNodeLightPath")
    mix = nt.nodes.new("ShaderNodeMix")
    mix.data_type = "FLOAT"
    mix.inputs["B"].default_value = 1.0
    bg = nt.nodes.new("ShaderNodeBackground")
    out = nt.nodes.new("ShaderNodeOutputWorld")
    nt.links.new(coord.outputs["Generated"], sep.inputs[0])
    nt.links.new(sep.outputs["Z"], ramp.inputs[0])
    nt.links.new(ramp.outputs[0], bg.inputs["Color"])
    nt.links.new(path.outputs["Is Camera Ray"], mix.inputs["Factor"])
    nt.links.new(mix.outputs[0], bg.inputs["Strength"])
    nt.links.new(bg.outputs[0], out.inputs[0])

    return scene, sun_obj, washes, world, ramp, mix


def setup_compositor(scene, haze_color, haze_strength):
    """Blend distance into the haze colour, leaving the sky (infinite depth) alone."""
    tree = getattr(scene, "compositing_node_group", None)
    if tree is None:
        tree = bpy.data.node_groups.new("PreviewCompositor", "CompositorNodeTree")
        scene.compositing_node_group = tree
        tree.interface.new_socket("Image", in_out="OUTPUT", socket_type="NodeSocketColor")
    tree.nodes.clear()
    rl = tree.nodes.new("CompositorNodeRLayers")
    solid = tree.nodes.new("ShaderNodeMath")
    solid.operation = "LESS_THAN"
    solid.inputs[1].default_value = 5000.0
    strength = tree.nodes.new("ShaderNodeMath")
    strength.operation = "MULTIPLY"
    strength.inputs[1].default_value = haze_strength
    factor = tree.nodes.new("ShaderNodeMath")
    factor.operation = "MULTIPLY"
    mix = tree.nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    colours = [s for s in mix.inputs if s.type == "RGBA"]
    colours[1].default_value = (*haze_color, 1.0)
    out = tree.nodes.new("NodeGroupOutput")
    tree.links.new(rl.outputs["Mist"], strength.inputs[0])
    tree.links.new(rl.outputs["Depth"], solid.inputs[0])
    tree.links.new(strength.outputs[0], factor.inputs[0])
    tree.links.new(solid.outputs[0], factor.inputs[1])
    tree.links.new(factor.outputs[0], mix.inputs[0])
    tree.links.new(rl.outputs["Image"], colours[0])
    tree.links.new([s for s in mix.outputs if s.type == "RGBA"][0], out.inputs["Image"])


def main():
    args = parse_args()
    os.makedirs(args["out"], exist_ok=True)
    if not os.path.exists(args["glb"]):
        raise FileNotFoundError(f"Exported scene GLB not found: {args['glb']}")

    scene, sun, washes, world, ramp, sky_mix = setup_scene(args["glb"])
    for name, cfg in PRESETS.items():
        ramp.color_ramp.elements[0].color = (*cfg["horizon"], 1.0)
        ramp.color_ramp.elements[1].color = (*cfg["zenith"], 1.0)
        sky_mix.inputs["A"].default_value = cfg["sky_light"]
        sun.data.color = cfg["sun_color"]
        sun.data.energy = cfg["sun_energy"]
        sun.rotation_euler = Vector(cfg["sun_from"]).to_track_quat("Z", "Y").to_euler()
        for lamp in washes:
            lamp.energy = cfg["wash"]
        world.mist_settings.start = cfg["mist_start"]
        world.mist_settings.depth = cfg["mist_depth"]
        world.mist_settings.falloff = "LINEAR"
        scene.view_settings.exposure = cfg["exposure"]
        setup_compositor(scene, cfg["horizon"], cfg["haze"])
        scene.render.filepath = os.path.join(args["out"], f"india-gate-{name}.png")
        bpy.ops.render.render(write_still=True)
        print(f"rendered {scene.render.filepath}")


if __name__ == "__main__":
    main()
