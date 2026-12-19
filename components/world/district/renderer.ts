import * as T from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { Focus, StreetPack } from "@/lib/cities/streets";
import { buildDistrict, disposeDistrict } from "./scene";

export type CameraMode = "aerial" | "street";
export function districtRenderer(
  canvas: HTMLCanvasElement,
  pack: StreetPack,
  focus: Focus,
  night: boolean,
  onFailure: () => void,
  markers: { point: [number, number]; element: HTMLButtonElement }[],
  /** `still`: a fixed aerial view inside a scrolling page. No controls, no fly-in, smaller shadows. */
  options: { still?: boolean } = {},
) {
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(49, 1, 0.2, 1150);
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "low-power" });
  renderer.setPixelRatio(Math.min(1.65, window.devicePixelRatio || 1));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  scene.fog = new T.Fog(night ? "#25385a" : "#e3edf1", 145, 385);
  const city = buildDistrict(pack, focus, night);
  scene.add(city);
  if (focus.monument && night) {
    const wash = new T.PointLight(0xffb769, 1200, 95, 1.6);
    wash.position.set(-25, 12, 4);
    scene.add(wash);
  }
  const sun = new T.DirectionalLight(night ? 0x9dbfff : 0xffefd4, night ? 0.65 : 2.12);
  sun.position.set(night ? -130 : 95, night ? 70 : 152, -62);
  sun.castShadow = true;
  sun.shadow.mapSize.set(options.still ? 1024 : 2048, options.still ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -155, right: 155, top: 155, bottom: -155, near: 0.1, far: 470 });
  sun.shadow.normalBias = 0.13;
  sun.shadow.bias = -0.0003;
  sun.shadow.radius = 2;
  scene.add(sun, new T.HemisphereLight(night ? 0x92baff : 0xf3f8ff, night ? 0x83665a : 0xffdfc2, night ? 0.55 : 1.8));
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = false;
  controls.enablePan = true;
  controls.screenSpacePanning = false;
  controls.minPolarAngle = 0.12;
  controls.maxPolarAngle = focus.monument ? Math.PI / 2 + 0.18 : Math.PI / 2 - 0.03;
  controls.minDistance = 9;
  controls.maxDistance = 300;
  controls.maxTargetRadius = 120;
  controls.touches.ONE = T.TOUCH.ROTATE;
  controls.touches.TWO = T.TOUCH.DOLLY_PAN;
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  let frame = 0,
    animation = 0,
    disposed = false;
  const render = () => {
    frame = 0;
    if (disposed || document.hidden) return;
    if (camera.position.y < 1.7) {
      camera.position.y = 1.7;
      camera.lookAt(controls.target);
    }
    renderer.render(scene, camera);
    const accepted: { x: number; y: number }[] = [];
    for (const { point: place, element: marker } of markers) {
      const v = new T.Vector3(place[0] - focus.x, 3, place[1] - focus.z).project(camera);
      const x = ((v.x + 1) * canvas.clientWidth) / 2,
        y = ((1 - v.y) * canvas.clientHeight) / 2;
      marker.hidden =
        v.z > 1 ||
        v.z < 0 ||
        Math.abs(v.x) > 0.94 ||
        y < 100 ||
        y > canvas.clientHeight - 135 ||
        accepted.some((p) => Math.hypot(x - p.x, y - p.y) < 48);
      if (!marker.hidden) accepted.push({ x, y });
      marker.style.left = (v.x + 1) * 50 + "%";
      marker.style.top = (1 - v.y) * 50 + "%";
    }
    if (process.env.NODE_ENV === "development") {
      canvas.dataset.calls = String(renderer.info.render.calls);
      canvas.dataset.triangles = String(renderer.info.render.triangles);
    }
  };
  function invalidate() {
    if (!frame && !disposed) frame = requestAnimationFrame(render);
  }
  const stop = () => cancelAnimationFrame(animation);
  controls.addEventListener("change", invalidate);
  controls.addEventListener("start", stop);
  const observer = new ResizeObserver(() => {
    if (!canvas.clientWidth || !canvas.clientHeight) return;
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
    camera.aspect = canvas.clientWidth / canvas.clientHeight;
    camera.updateProjectionMatrix();
    invalidate();
  });
  observer.observe(canvas);
  const lost = (e: Event) => {
    e.preventDefault();
    onFailure();
  };
  canvas.addEventListener("webglcontextlost", lost);
  document.addEventListener("visibilitychange", invalidate);
  const along = new T.Vector3(Math.cos(focus.angle), 0, Math.sin(focus.angle));
  const side = new T.Vector3(-along.z, 0, along.x);
  const initial = focus.monument
    ? new T.Vector3(-133, 84, 78)
    : along.clone().multiplyScalar(-104).addScaledVector(side, 78).setY(108);
  // A preview card is small, so its fixed camera sits closer than the full scene's opening view.
  camera.position.copy(initial).multiplyScalar(options.still ? 0.62 : reduced.matches ? 1 : 1.72);
  if (options.still) {
    // OrbitControls blocks touch scrolling on its canvas; a preview must let the page scroll.
    controls.enabled = false;
    canvas.style.touchAction = "pan-y";
    controls.target.set(0, focus.monument ? 9 : 0, 0);
    controls.update();
    invalidate();
  }
  function move(mode: CameraMode) {
    stop();
    const low = mode === "street";
    const end =
      focus.monument && low
        ? new T.Vector3(-95, 3.25, -4)
        : low
          ? along
              .clone()
              .multiplyScalar(-Math.min(16, focus.length * 0.31))
              .addScaledVector(side, -1.4)
              .setY(4.4)
          : initial;
    const aim = focus.monument
      ? new T.Vector3(0, low ? 18 : 9, 0)
      : low
        ? along.clone().multiplyScalar(18).addScaledVector(side, -1.4).setY(2.65)
        : new T.Vector3();
    const from = camera.position.clone(),
      start = controls.target.clone(),
      time = performance.now();
    const animate = (now: number) => {
      const t = reduced.matches ? 1 : Math.min(1, (now - time) / 850);
      const k = t * t * (3 - 2 * t);
      camera.position.lerpVectors(from, end, k);
      controls.target.lerpVectors(start, aim, k);
      controls.update();
      invalidate();
      if (t < 1) animation = requestAnimationFrame(animate);
    };
    animate(time);
  }
  function zoom(factor: number) {
    stop();
    camera.position.sub(controls.target).multiplyScalar(factor).add(controls.target);
    controls.update();
  }
  function rotate(rad: number) {
    stop();
    camera.position
      .sub(controls.target)
      .applyAxisAngle(new T.Vector3(0, 1, 0), rad)
      .add(controls.target);
    controls.update();
  }
  function pose() {
    return { position: camera.position.clone(), target: controls.target.clone() };
  }
  function restore(previous: ReturnType<typeof pose>) {
    camera.position.copy(previous.position);
    controls.target.copy(previous.target);
    controls.update();
    invalidate();
  }
  return {
    move,
    zoom,
    rotate,
    pose,
    restore,
    dispose() {
      disposed = true;
      stop();
      cancelAnimationFrame(frame);
      observer.disconnect();
      canvas.removeEventListener("webglcontextlost", lost);
      document.removeEventListener("visibilitychange", invalidate);
      controls.dispose();
      disposeDistrict(city);
      sun.shadow.dispose();
      renderer.resetState();
      renderer.dispose();
    },
  };
}
