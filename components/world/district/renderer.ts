import * as T from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { streetFocus, localPoint, streetLocation, type Focus, type StreetPack } from "@/lib/cities/streets";
import { groundPoint, tapTracker, zoomPose } from "./navigation";
import { buildDistrict, disposeDistrict, type ShelterPoint } from "./scene";
import { winterLife } from "./winter";
import { weatherLayer, windVector, type WeatherKind, type Wind } from "./weather";
import {
  airFromReadings,
  chooseInitialQuality,
  createLook,
  QUALITY_PROFILES,
  QualityMonitor,
  readDeviceHints,
  type Quality,
} from "./look";

export type SceneWeather = {
  kind: WeatherKind;
  /** Compass bearing the wind blows from, degrees, and its speed, m/s. */
  windFrom: number;
  windSpeed: number;
  /** Forecast visibility, metres; null when unknown. */
  visibilityM: number | null;
  /** Measured nearby station PM2.5, ug/m3; null when no fresh nearby station exists. */
  pm25: number | null;
  showWind: boolean;
};

export type Pose = {
  position: T.Vector3;
  target: T.Vector3;
  mode: CameraMode;
  flight?: {
    to: { position: T.Vector3; target: T.Vector3; mode: CameraMode };
    remainingMs: number;
    destination: T.Vector3 | null;
  };
};

type Marker = { park?: boolean; point: [number, number]; element: HTMLElement; lift?: number; keep?: boolean };
export type RendererOptions = {
  /** A fixed aerial view inside a scrolling page. No controls, no fly-in, smaller shadows. */
  still?: boolean;
  shelters?: ShelterPoint[];
  weather?: SceneWeather;
  quality?: Quality;
  /** Turned each frame so its "N" points north on screen. */
  compass?: HTMLElement | null;
  /** Request fresh scenery without releasing pointer capture or restarting the camera. */
  onRecenter?: (at: [number, number], pack: StreetPack) => void;
  destination?: HTMLElement | null;
  onView?: (point: StreetPack["origin"], heading: number) => void;
  onTravel?: (street: string) => void;
};

export type CameraMode = "aerial" | "street";

export function districtRenderer(
  canvas: HTMLCanvasElement,
  pack: StreetPack,
  focus: Focus,
  night: boolean,
  onFailure: () => void,
  /** `lift`: how high above the ground the marker floats (shelter labels ride above their beacon). */
  markers: Marker[],
  options: RendererOptions = {},
) {
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(49, 1, 0.2, 1400);
  const hints = readDeviceHints();
  const initialQuality = chooseInitialQuality(hints, options.quality);
  const qualityMonitor = new QualityMonitor(initialQuality);
  const profile = QUALITY_PROFILES[initialQuality];

  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: "low-power" });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;

  const look = createLook(renderer, scene, initialQuality, Boolean(options.still), Boolean(focus.monument));
  const onModelReady = () => {
    renderer.shadowMap.needsUpdate = true;
    invalidate();
  };
  const built = buildDistrict(
    pack,
    focus,
    night,
    options.shelters,
    markers.filter((m) => m.park).map((m) => m.point),
    look.materials,
    initialQuality,
    onModelReady,
  );
  let city = built.group;
  scene.add(city);

  const mobile = hints.mobile;
  let life = winterLife({
    lanes: built.lanes,
    walks: built.walks,
    stalls: built.stalls,
    shelters: built.spots,
    night,
    mobile,
    materials: look.materials,
    quality: initialQuality,
    onModelReady,
    maxMovers: profile.maxMovers,
    maxWalkers: profile.maxWalkers,
    maxMist: profile.maxMist,
    maxSpecks: profile.maxSpecks,
  });
  scene.add(life.group);

  const sky = weatherLayer(mobile, night, look.materials, profile.maxPrecip, profile.maxStreaks);
  scene.add(sky.group);

  let weather: SceneWeather = options.weather ?? {
    kind: "clear",
    windFrom: 315,
    windSpeed: 1,
    visibilityM: null,
    pm25: null,
    showWind: true,
  };
  let wind: Wind = windVector(weather.windFrom, weather.windSpeed);
  let currentAir = airFromReadings(weather.pm25, weather.visibilityM);

  function setWeather(w: SceneWeather) {
    weather = w;
    wind = windVector(w.windFrom, w.windSpeed);
    currentAir = airFromReadings(w.pm25, w.visibilityM);
    // Changing air, weather or fog updates uniforms & lighting in place with no scene rebuild.
    look.apply({ night, air: currentAir, weather: w.kind });
    life.setAir(currentAir);
    invalidate();
  }

  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = false;
  controls.enablePan = true;
  controls.screenSpacePanning = false;
  controls.minPolarAngle = 0.12;
  controls.maxPolarAngle = focus.monument ? Math.PI / 2 + 0.18 : Math.PI / 2 - 0.03;
  const aerialMin = 45;
  controls.minDistance = aerialMin;
  controls.maxDistance = 360;
  controls.mouseButtons = { LEFT: T.MOUSE.PAN, MIDDLE: T.MOUSE.DOLLY, RIGHT: T.MOUSE.ROTATE };
  controls.touches.ONE = T.TOUCH.PAN;
  controls.touches.TWO = T.TOUCH.DOLLY_ROTATE;
  controls.zoomToCursor = true;
  controls.panSpeed = 1.1;

  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  let mode: CameraMode = "aerial";
  let flight: { from: { position: T.Vector3; target: T.Vector3; mode: CameraMode }; to: { position: T.Vector3; target: T.Vector3; mode: CameraMode }; start: number; duration: number } | null = null;
  let zoomLeft = 0;
  const zoomPointer = new T.Vector2();
  let destination: T.Vector3 | null = null;
  let frame = 0;
  let disposed = false;
  let last = performance.now();
  let time = 0;
  let moving = !options.still && !reduced.matches;

  function setMotion(active: boolean) {
    moving = !options.still && active;
    last = performance.now();
    invalidate();
  }

  const visibility = () => {
    last = performance.now();
    if (document.hidden) {
      cancelAnimationFrame(frame);
      frame = 0;
    } else invalidate();
  };

  let lastView = -Infinity;
  let lastX = Infinity;
  let lastZ = Infinity;
  let lastHeading = Infinity;

  const render = () => {
    frame = 0;
    if (disposed || document.hidden) return;
    const now = performance.now();
    const rawMs = now - last;
    const dt = Math.min(0.15, rawMs / 1000);
    last = now;

    if (!options.still && !options.quality && moving && rawMs > 0 && rawMs < 500) {
      const stepped = qualityMonitor.record(rawMs);
      if (stepped) {
        look.stepDown(stepped);
        look.resize(canvas.clientWidth, canvas.clientHeight);
      }
    }

    const driving = steer.f || steer.r || steer.turn || steer.zoom;
    if (flight) {
      const t = Math.min(1, Math.max(0, (now - flight.start) / flight.duration));
      const k = t * t * (3 - 2 * t);
      camera.position.lerpVectors(flight.from.position, flight.to.position, k);
      controls.target.lerpVectors(flight.from.target, flight.to.target, k);
      controls.minDistance = mode === "aerial" && t === 1 ? aerialMin : 6;
      controls.update();
      if (t === 1) flight = null;
    }
    if (zoomLeft) {
      const amount = reduced.matches || Math.abs(zoomLeft) < 0.002 ? zoomLeft : zoomLeft * (1 - Math.exp(-dt * 17));
      zoomLeft -= amount;
      zoomAt(Math.exp(amount), zoomPointer.x, zoomPointer.y);
    }
    if (driving) drive(dt);
    if (moving) {
      time += dt;
      life.update(dt, time, wind, currentAir);
    }
    const distance = camera.position.distanceTo(controls.target);
    sky.update(moving ? dt : 0, time, controls.target, wind, weather.kind, weather.showWind, distance);
    if (moving || driving || flight || zoomLeft) invalidate();

    const centre = mode === "street" ? camera.position : controls.target;
    look.setCameraContext(centre, mode === "street");

    if (options.compass || options.onView) {
      const d = controls.target.clone().sub(camera.position);
      const heading = (Math.atan2(d.x, -d.z) * 180) / Math.PI;
      const x = centre.x + focus.x;
      const z = centre.z + focus.z;
      if (
        options.onView &&
        (now - lastView > 180 || (!driving && !flight && !zoomLeft && !moving)) &&
        (Math.hypot(x - lastX, z - lastZ) > 3 || Math.abs(heading - lastHeading) > 3)
      ) {
        lastX = x;
        lastZ = z;
        lastHeading = heading;
        lastView = now;
        options.onView(streetLocation([x, z], pack), heading);
      }
      if (options.compass) options.compass.style.transform = `rotate(${-heading}deg)`;
    }
    if (options.onRecenter && !recentred && Math.hypot(controls.target.x, controls.target.z) > 140) {
      recentred = true;
      options.onRecenter([controls.target.x + focus.x, controls.target.z + focus.z], pack);
    }
    if (camera.position.y < 1.7) {
      camera.position.y = 1.7;
      camera.lookAt(controls.target);
    }

    look.render(scene, camera);

    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (destination && options.destination) {
      const point = destination.clone().project(camera);
      options.destination.hidden = point.z > 1 || point.z < -1;
      options.destination.style.left = (point.x + 1) * 50 + "%";
      options.destination.style.top = (1 - point.y) * 50 + "%";
    }
    const accepted: { x: number; y: number; half: number }[] = [];
    for (const { point: place, element: marker, lift = 3, keep } of markers) {
      const v = new T.Vector3(place[0] - focus.x, lift, place[1] - focus.z).project(camera);
      const x = ((v.x + 1) * width) / 2;
      const y = ((1 - v.y) * height) / 2;
      const half = lift > 3 ? 105 : 80;
      marker.hidden =
        v.z > 1 ||
        v.z < 0 ||
        x < half ||
        x > width - half ||
        y < 140 ||
        y > height - Math.min(240, height * 0.34) ||
        (!keep && (accepted.length >= 3 || accepted.some((p2) => Math.abs(x - p2.x) < half + p2.half + 6 && Math.abs(y - p2.y) < 58)));
      if (marker.hidden) continue;
      accepted.push({ x, y, half });
      marker.style.left = (v.x + 1) * 50 + "%";
      marker.style.top = (1 - v.y) * 50 + "%";
    }
    if (process.env.NODE_ENV === "development") {
      canvas.dataset.calls = String(renderer.info.render.calls);
      canvas.dataset.triangles = String(renderer.info.render.triangles);
      canvas.dataset.quality = qualityMonitor.current;
    }
  };

  function invalidate() {
    if (!frame && !disposed) frame = requestAnimationFrame(render);
  }
  function stop() {
    controls.minDistance = mode === "street" ? 6 : aerialMin;
    flight = null;
    zoomLeft = 0;
    destination = null;
    if (options.destination) options.destination.hidden = true;
  }
  controls.addEventListener("change", invalidate);
  let recentred = false;
  controls.addEventListener("start", stop);
  controls.addEventListener("end", invalidate);

  function replaceWorld(next: StreetPack, centre: Focus, shelters: ShelterPoint[], labels: Marker[]) {
    const oldPoint = next === pack ? [centre.x, centre.z] : localPoint(streetLocation([centre.x, centre.z], next), pack);
    const shift = new T.Vector3(oldPoint[0] - focus.x, 0, oldPoint[1] - focus.z);
    const blocks = buildDistrict(
      next,
      centre,
      night,
      shelters,
      labels.filter((m) => m.park).map((m) => m.point),
      look.materials,
      qualityMonitor.current,
      onModelReady,
    );
    const currentProfile = QUALITY_PROFILES[qualityMonitor.current];
    const people = winterLife({
      lanes: blocks.lanes,
      walks: blocks.walks,
      stalls: blocks.stalls,
      shelters: blocks.spots,
      night,
      mobile,
      materials: look.materials,
      quality: qualityMonitor.current,
      onModelReady,
      maxMovers: currentProfile.maxMovers,
      maxWalkers: currentProfile.maxWalkers,
      maxMist: currentProfile.maxMist,
      maxSpecks: currentProfile.maxSpecks,
    });
    people.setAir(currentAir);
    scene.remove(city, life.group);
    disposeDistrict(city);
    life.dispose();
    city = blocks.group;
    life = people;
    scene.add(city, life.group);
    look.setMonument(Boolean(centre.monument));
    look.apply({ night, air: currentAir, weather: weather.kind });
    pack = next;
    focus = centre;
    markers = labels;
    camera.position.sub(shift);
    controls.target.sub(shift);
    destination?.sub(shift);
    if (flight) {
      for (const endpoint of [flight.from, flight.to]) {
        endpoint.position.sub(shift);
        endpoint.target.sub(shift);
      }
    }
    controls.maxPolarAngle = focus.monument ? Math.PI / 2 + 0.18 : Math.PI / 2 - 0.03;
    controls.update();
    recentred = false;
    renderer.shadowMap.needsUpdate = true;
    invalidate();
  }

  const steer = { f: 0, r: 0, turn: 0, zoom: 0, fast: false };
  const up = new T.Vector3(0, 1, 0);
  function drive(dt: number) {
    const ahead = controls.target.clone().sub(camera.position).setY(0);
    if (ahead.lengthSq() < 1e-6) ahead.set(0, 0, -1);
    ahead.normalize();
    const right = new T.Vector3(-ahead.z, 0, ahead.x);
    const distance = camera.position.distanceTo(controls.target);
    const speed = Math.max(7, distance * 0.75) * (steer.fast ? 2.6 : 1);
    const step = ahead.multiplyScalar(steer.f * speed * dt).addScaledVector(right, steer.r * speed * dt);
    camera.position.add(step);
    controls.target.add(step);
    if (steer.turn) camera.position.sub(controls.target).applyAxisAngle(up, -steer.turn * 1.4 * dt).add(controls.target);
    if (steer.zoom) camera.position.sub(controls.target).multiplyScalar(Math.pow(1 - steer.zoom * 0.9, dt)).add(controls.target);
    controls.update();
  }
  function steering(next: Partial<typeof steer>) {
    stop();
    Object.assign(steer, next);
    invalidate();
  }
  const keys = new Set<string>();
  const typing = (e: KeyboardEvent) => {
    const el = e.target as HTMLElement | null;
    return (!!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) || !!document.querySelector("dialog[open], [role=dialog]");
  };
  const keyMap: Record<string, [keyof typeof steer, number]> = {
    w: ["f", 1],
    arrowup: ["f", 1],
    s: ["f", -1],
    arrowdown: ["f", -1],
    a: ["r", -1],
    arrowleft: ["r", -1],
    d: ["r", 1],
    arrowright: ["r", 1],
    q: ["turn", -1],
    e: ["turn", 1],
    "=": ["zoom", 1],
    "+": ["zoom", 1],
    "-": ["zoom", -1],
  };
  function readKeys() {
    const next = { f: 0, r: 0, turn: 0, zoom: 0 };
    for (const k of keys) {
      const m = keyMap[k];
      if (m) next[m[0] as "f"] += m[1];
    }
    steering(next);
  }
  const keydown = (e: KeyboardEvent) => {
    if (typing(e) || e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key.toLowerCase();
    steer.fast = e.shiftKey;
    if (!keyMap[k]) return;
    e.preventDefault();
    keys.add(k);
    readKeys();
  };
  const keyup = (e: KeyboardEvent) => {
    steer.fast = e.shiftKey;
    if (keys.delete(e.key.toLowerCase())) readKeys();
  };
  const blur = () => {
    keys.clear();
    Object.assign(steer, { f: 0, r: 0, turn: 0, zoom: 0, fast: false });
    invalidate();
  };
  if (!options.still) {
    window.addEventListener("keydown", keydown);
    window.addEventListener("keyup", keyup);
    window.addEventListener("blur", blur);
  }

  const observer = new ResizeObserver(() => {
    if (!canvas.clientWidth || !canvas.clientHeight) return;
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
    look.resize(canvas.clientWidth, canvas.clientHeight);
    camera.aspect = canvas.clientWidth / canvas.clientHeight;
    camera.updateProjectionMatrix();
    invalidate();
  });
  observer.observe(canvas);
  if (moving) invalidate();
  const lost = (e: Event) => {
    e.preventDefault();
    onFailure();
  };
  canvas.addEventListener("webglcontextlost", lost);
  document.addEventListener("visibilitychange", visibility);

  const along = new T.Vector3(Math.cos(focus.angle), 0, Math.sin(focus.angle));
  const side = new T.Vector3(-along.z, 0, along.x);
  const initial = focus.monument
    ? new T.Vector3(-133, 84, 78)
    : along.clone().multiplyScalar(-104).addScaledVector(side, 78).setY(108);
  camera.position.copy(initial).multiplyScalar(options.still ? 0.62 : reduced.matches ? 1 : 1.25);
  setWeather(weather);
  if (options.still) {
    controls.enabled = false;
    canvas.style.touchAction = "pan-y";
    controls.target.set(0, focus.monument ? 9 : 0, 0);
    controls.update();
    invalidate();
  }

  function fly(position: T.Vector3, target: T.Vector3, duration: number) {
    stop();
    if (reduced.matches) {
      restore({ position, target, mode });
    } else {
      flight = {
        from: { position: camera.position.clone(), target: controls.target.clone(), mode },
        to: { position, target, mode },
        start: performance.now(),
        duration,
      };
    }
    invalidate();
  }
  function roadAt(point: T.Vector3) {
    return streetFocus(pack, [point.x + focus.x, point.z + focus.z]);
  }
  function move(next: CameraMode, reset = false) {
    const centre = reset ? new T.Vector3() : (mode === "street" ? camera.position : controls.target).clone().setY(0);
    const landmark = focus.monument && centre.length() < 115;
    mode = next;
    if (landmark) {
      const street = mode === "street";
      fly(street ? new T.Vector3(-95, 3.25, -4) : initial.clone(), new T.Vector3(0, street ? 18 : 9, 0), 820);
    } else if (mode === "street") {
      const road = roadAt(centre);
      const point = new T.Vector3(road.x - focus.x, 0, road.z - focus.z);
      const direction = new T.Vector3(Math.cos(road.angle), 0, Math.sin(road.angle));
      if (direction.dot(controls.target.clone().sub(camera.position)) < 0) direction.negate();
      const eye = point.clone().addScaledVector(direction, -Math.min(12, road.length * 0.25)).setY(4.4);
      fly(eye, point.addScaledVector(direction, 18).setY(2.65), 820);
    } else {
      const offset = camera.position.clone().sub(controls.target).setY(0);
      if (reset || offset.lengthSq() < 0.01) offset.copy(initial);
      fly(centre.clone().add(offset.setY(0).setLength(130).setY(108)), centre, 760);
    }
  }
  function visit(location: StreetPack["origin"]) {
    const [x, z] = localPoint(location, pack);
    const target = new T.Vector3(x - focus.x, 0, z - focus.z);
    const delta = target.clone().sub(controls.target).setY(0);
    const distance = delta.length();
    const offset = distance > 55 ? delta.negate() : camera.position.clone().sub(controls.target).setY(0);
    mode = "aerial";
    fly(target.clone().add(offset.setLength(90).setY(86)), target, Math.min(15000, 1200 + distance * 12));
  }
  function zoomAt(factor: number, x: number, y: number) {
    camera.updateMatrixWorld();
    const hit = groundPoint(camera, x, y);
    const anchor = hit && hit.distanceTo(controls.target) < 420 && mode === "aerial" ? hit : controls.target;
    const next = zoomPose(camera.position, controls.target, anchor, factor, controls.minDistance, controls.maxDistance);
    camera.position.copy(next.position);
    controls.target.copy(next.target);
    controls.update();
  }
  function zoom(factor: number) {
    stop();
    zoomAt(factor, 0, 0);
    invalidate();
  }
  function pointer(e: MouseEvent) {
    const rect = canvas.getBoundingClientRect();
    return new T.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, 1 - ((e.clientY - rect.top) / rect.height) * 2);
  }
  const wheel = (e: WheelEvent) => {
    if (!e.deltaY) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (flight || destination) stop();
    const lines = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? canvas.clientHeight : 1;
    const gain = e.ctrlKey ? 0.009 : 0.00165;
    zoomPointer.copy(pointer(e));
    zoomLeft = T.MathUtils.clamp(zoomLeft + e.deltaY * lines * gain, -2.5, 2.5);
    invalidate();
  };
  const tap = tapTracker();
  const down = (e: PointerEvent) => {
    if (!e.isPrimary || e.button !== 0 || e.ctrlKey || e.shiftKey || e.metaKey) tap.cancel();
    else tap.down(e.pointerId, e.clientX, e.clientY);
  };
  const track = (e: PointerEvent) => tap.move(e.pointerId, e.clientX, e.clientY);
  const release = (e: PointerEvent) => {
    if (!tap.up(e.pointerId, e.clientX, e.clientY)) return;
    camera.updateMatrixWorld();
    const ndc = pointer(e);
    const ray = new T.Raycaster();
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(city.children.filter((o) => o instanceof T.Mesh && !(o instanceof T.InstancedMesh)), false)[0];
    const point = hit?.point ?? groundPoint(camera, ndc.x, ndc.y);
    if (!point || point.distanceTo(camera.position) > 650) return;
    const road = roadAt(point);
    const duration = Math.min(1050, 360 + point.distanceTo(controls.target) * 3);
    if (mode === "street") {
      const eye = new T.Vector3(road.x - focus.x, 4.4, road.z - focus.z);
      const direction = new T.Vector3(Math.cos(road.angle), 0, Math.sin(road.angle));
      if (direction.dot(eye.clone().sub(camera.position)) < 0) direction.negate();
      fly(eye, eye.clone().addScaledVector(direction, 28).setY(2.65), duration);
    } else {
      const target = point.clone().setY(0);
      const eye = camera.position.clone().sub(controls.target).add(target);
      if (eye.y < point.y + 5) eye.y = point.y + 5;
      fly(eye, target, duration);
    }
    options.onTravel?.(road.name);
    destination = point;
    const dot = options.destination;
    if (dot) {
      dot.hidden = false;
      dot.getAnimations().forEach((a) => a.cancel());
      dot.animate([{ opacity: 1 }, { opacity: 1, offset: 0.62 }, { opacity: 0 }], { duration: reduced.matches ? 500 : duration + 450, fill: "forwards" });
    }
  };
  if (!options.still) {
    canvas.addEventListener("pointerdown", down);
    canvas.addEventListener("pointermove", track);
    canvas.addEventListener("pointerup", release);
    canvas.addEventListener("pointercancel", tap.cancel);
    canvas.addEventListener("wheel", wheel, { passive: false, capture: true });
  }
  function rotate(rad: number) {
    stop();
    camera.position
      .sub(controls.target)
      .applyAxisAngle(new T.Vector3(0, 1, 0), rad)
      .add(controls.target);
    controls.update();
  }
  function faceNorth() {
    stop();
    const d = camera.position.clone().sub(controls.target);
    const flat = Math.hypot(d.x, d.z);
    camera.position.set(controls.target.x, camera.position.y, controls.target.z + flat);
    controls.update();
  }
  function pose(): Pose {
    const activeFlight = flight
      ? {
          to: { position: flight.to.position.clone(), target: flight.to.target.clone(), mode: flight.to.mode },
          remainingMs: Math.max(150, flight.duration - (performance.now() - flight.start)),
          destination: destination ? destination.clone() : null,
        }
      : undefined;
    return { position: camera.position.clone(), target: controls.target.clone(), mode, flight: activeFlight };
  }
  function restore(previous: Pose) {
    mode = previous.mode;
    controls.minDistance = mode === "street" ? 6 : aerialMin;
    camera.position.copy(previous.position);
    controls.target.copy(previous.target);
    controls.update();
    if (previous.flight) {
      // Resume an in-progress flight across a day/night rebuild so the camera still arrives.
      fly(previous.flight.to.position.clone(), previous.flight.to.target.clone(), previous.flight.remainingMs);
      destination = previous.flight.destination ? previous.flight.destination.clone() : null;
    }
    invalidate();
  }
  return {
    move,
    replaceWorld,
    visit,
    stop,
    zoom,
    rotate,
    pose,
    restore,
    setWeather,
    setMotion,
    steering,
    faceNorth,
    dispose() {
      disposed = true;
      stop();
      cancelAnimationFrame(frame);
      observer.disconnect();
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", track);
      canvas.removeEventListener("pointerup", release);
      canvas.removeEventListener("pointercancel", tap.cancel);
      canvas.removeEventListener("wheel", wheel, true);
      canvas.removeEventListener("webglcontextlost", lost);
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("keydown", keydown);
      window.removeEventListener("keyup", keyup);
      window.removeEventListener("blur", blur);
      sky.dispose();
      controls.dispose();
      disposeDistrict(city);
      life.dispose();
      look.dispose();
      renderer.resetState();
      renderer.dispose();
    },
  };
}
