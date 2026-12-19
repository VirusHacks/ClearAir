// Standalone companion to prompt-city.md. Shares the facade, furniture batching,
// geometry disposal and seeded randomness used in the real Delhi viewer.
import * as T from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { Blocks } from "../../components/world/district/massing";
import { makeBlocks } from "../../lib/cities/blocks";
import { seedRandom } from "../../lib/cities/random";

const SEED = 4242;
const $ = (id: string) => document.getElementById(id) as HTMLInputElement;
const canvas = document.querySelector("canvas")!;
const renderer = new T.WebGLRenderer({ canvas, antialias: true });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFShadowMap;
renderer.shadowMap.autoUpdate = false;
renderer.setPixelRatio(Math.min(1.7, devicePixelRatio));
const scene = new T.Scene(),
  camera = new T.PerspectiveCamera(42, 1, 0.5, 4000);
const controls = new OrbitControls(camera, canvas);
controls.maxPolarAngle = Math.PI * 0.49;
controls.minDistance = 20;
controls.maxDistance = 1750;
controls.maxTargetRadius = 435;
controls.screenSpacePanning = false;
const sun = new T.DirectionalLight(),
  sky = new T.HemisphereLight();
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -550, right: 550, top: 550, bottom: -550, near: 2, far: 2200 });
sun.shadow.bias = -0.0003;
sun.shadow.normalBias = 0.16;
scene.add(sun, sky);
let city: T.Group | undefined,
  night = false,
  count = 0;
function reset() {
  controls.target.set(0, 0, 0);
  camera.position.set(185, 247, 263);
  controls.update();
}
let seed = SEED,
  size = 80,
  width = 12;
function regenerate() {
  const plan = makeBlocks(seed, size, width),
    rng = seedRandom(seed),
    blocks = new Blocks();
  const box = (x: number, z: number, w: number, d: number, h: number, c: string, y = 0) =>
    blocks.box(x, y + h / 2, z, w, h, d, 0, c);
  box(0, 0, 1000, 1000, 2, night ? "#667377" : "#afc486", -2);
  //! Roads, intersections, zebra crossings and seeded street furniture.
  for (const k of plan.axes) {
    box(k, 0, width + 5, 1000, 0.1, "#edebe1");
    box(0, k, 1000, width + 5, 0.1, "#edebe1");
    box(k, 0, width, 1000, 0.14, "#51535c");
    box(0, k, 1000, width, 0.15, "#51535c");
    for (const j of plan.axes) {
      box(k, j, width, width, 0.16, "#51535c");
      for (let i = -width / 2 + 1; i < width / 2; i += 1) {
        for (const side of [-1, 1]) {
          box(k + i, j + side * (width / 2 + 2), 0.5, 2.6, 0.2, "#fff9e9");
          box(j + side * (width / 2 + 2), k + i, 2.6, 0.5, 0.2, "#fff9e9");
        }
      }
      if (j === plan.axes.at(-1)) continue;
      for (let i = width / 2 + 7; i < size - width / 2 - 5; i += 7) {
        box(k, j + i, 0.25, 3.2, 0.2, "#fff9e9");
        box(j + i, k, 3.2, 0.25, 0.2, "#fff9e9");
      }
      for (const side of [-1, 1]) {
        const x = k + side * (width / 2 + 1.4);
        box(x, j + 10, 0.18, 0.18, 6, "#3e4951");
        blocks.box(x, 6.1, j + 10, 0.7, 0.25, 0.7, 0, "#ffe9b0", true);
        box(x, j + 13, 0.4, 0.4, 0.92, "#c64230");
        box(x, j + 13, 0.55, 0.55, 0.16, "#db5542", 0.69);
        if (rng() < 0.85) blocks.tree(x, j + size * 0.52, 2 + rng() * 1.8, rng);
        if (rng() < 0.7) blocks.tree(j + size * 0.43, x, 2 + rng() * 1.8, rng);
        const z = j + size * (0.35 + rng() * 0.3),
          lane = k + side * width * 0.24;
        box(lane, z, 1.9, 4.5, 0.95, rng() > 0.5 ? "#d49c45" : "#e1dfd7", 0.3);
        box(lane, z, 1.77, 2.6, 0.64, "#36586a", 1.25);
        box(lane, z, 1.8, 2.65, 0.12, "#efeae1", 1.88);
      }
    }
  }
  //! Fill the reserved lots before massing the occupied plots.
  for (const p of plan.green) {
    box((p[0] + p[2]) / 2, (p[1] + p[5]) / 2, p[2] - p[0], p[5] - p[1], 0.21, "#8cba55");
    for (let i = 0; i < 7; i++)
      blocks.tree(p[0] + 3 + rng() * (p[2] - p[0] - 6), p[1] + 3 + rng() * (p[5] - p[1] - 6), 2 + rng() * 1.5, rng);
  }
  for (const p of plan.parking) {
    box((p[0] + p[2]) / 2, (p[1] + p[5]) / 2, p[2] - p[0], p[5] - p[1], 0.2, "#747779");
    for (let x = p[0] + 2; x < p[2] - 1; x += 3) box(x, p[1] + 4, 0.16, 6, 0.23, "#e3dfc8");
  }
  for (const [h, p] of plan.buildings) blocks.building(p, h, rng, true);
  //! Release old geometry, textures and instance buffers before rebuilding.
  if (city) {
    scene.remove(city);
    for (const item of city.children)
      if (item instanceof T.Mesh) {
        item.geometry.dispose();
        item.material.map?.dispose();
        item.material.emissiveMap?.dispose();
        item.material.dispose();
        if (item instanceof T.InstancedMesh) item.dispose();
      }
  }
  city = blocks.draw(night);
  scene.add(city);
  count = plan.buildings.length;
  sun.position.set(night ? -650 : 540, night ? 360 : 810, 360);
  sun.color.set(night ? 0xabc9ff : 0xffefd6);
  sun.intensity = night ? 0.57 : 2.3;
  sky.color.set(night ? 0x95baff : 0xeeffff);
  sky.groundColor.set(night ? 0x666d80 : 0xffddc4);
  sky.intensity = night ? 0.48 : 1.65;
  scene.background = new T.Color(night ? 0x152842 : 0xd2e3ea);
  scene.fog = new T.Fog(scene.background, 480, 1450);
  renderer.shadowMap.needsUpdate = true;
  $("night").textContent = night ? "Day" : "Night";
  request();
}
let pending = 0,
  last = performance.now();
function request() {
  if (!pending && !document.hidden) pending = requestAnimationFrame(draw);
}
//! Render on demand or animate in seconds while orbiting.
function draw(time: number) {
  pending = 0;
  const dt = Math.min(0.05, (time - last) / 1000);
  last = time;
  if ($("orbit").checked)
    camera.position
      .sub(controls.target)
      .applyAxisAngle(new T.Vector3(0, 1, 0), dt * 0.12)
      .add(controls.target);
  controls.update();
  renderer.render(scene, camera);
  const info = renderer.info.render;
  $("stats").textContent = count + " buildings · " + info.calls + " draws · " + info.triangles.toLocaleString() + " triangles";
  if ($("orbit").checked) request();
}
function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  request();
}
$("seed").value = String(SEED);
$("night").onclick = () => {
  night = !night;
  regenerate();
};
$("orbit").onchange = request;
$("reset").onclick = reset;
$("form").onsubmit = (e) => {
  e.preventDefault();
  seed = Number($("seed").value);
  size = Number($("size").value);
  width = Number($("width").value);
  regenerate();
};
controls.addEventListener("change", request);
window.addEventListener("resize", resize);
document.addEventListener("visibilitychange", request);
reset();
resize();
regenerate();
