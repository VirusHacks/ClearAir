import * as T from "three";
import { seedRandom } from "@/lib/cities/random";

/**
 * Weather over a district street scene: wind streaks blowing the way the
 * forecast says, and rain, hail or snow falling round the point you look at.
 * Live mode shows only what the forecast reports; the other kinds are previews.
 */
export type WeatherKind = "clear" | "rain" | "hail" | "snow";
/** Unit direction the wind blows towards (scene +x east, +z south) and its speed in m/s. */
export type Wind = { x: number; z: number; speed: number };

export function windVector(fromDeg: number, speed: number): Wind {
  const to = ((fromDeg + 180) * Math.PI) / 180;
  return { x: Math.sin(to), z: -Math.cos(to), speed: Math.max(0, speed) };
}

/** WMO weather code to what falls from the sky. */
export function weatherFromCode(code: number | null | undefined, precipitation = 0): WeatherKind {
  if (code === 96 || code === 99) return "hail";
  if (code != null && ((code >= 71 && code <= 77) || code === 85 || code === 86)) return "snow";
  if ((code != null && ((code >= 51 && code <= 67) || (code >= 80 && code <= 82) || code === 95)) || precipitation > 0.1) return "rain";
  return "clear";
}

const BOX = 110,
  TOP = 55;
const wrap = (d: number, half: number) => ((((d + half) % (2 * half)) + 2 * half) % (2 * half)) - half;

export function weatherLayer(mobile: boolean, night: boolean) {
  const group = new T.Group();
  const rand = seedRandom(2718);
  const N = mobile ? 2600 : 6500;
  const px = new Float32Array(N),
    py = new Float32Array(N),
    pz = new Float32Array(N),
    sway = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    px[i] = (rand() - 0.5) * 2 * BOX;
    py[i] = rand() * TOP;
    pz[i] = (rand() - 0.5) * 2 * BOX;
    sway[i] = rand() * Math.PI * 2;
  }

  // Rain: short streaks along the fall.
  const rainPos = new Float32Array(N * 6);
  const rainGeo = new T.BufferGeometry();
  rainGeo.setAttribute("position", new T.BufferAttribute(rainPos, 3));
  const rain = new T.LineSegments(
    rainGeo,
    new T.LineBasicMaterial({ color: night ? "#b9cbe6" : "#7e93a6", transparent: true, opacity: night ? 0.6 : 0.7, depthWrite: false }),
  );
  rain.frustumCulled = false;

  // Hail and snow: round particles; snow is soft and slow, hail small, hard and fast.
  const dot = document.createElement("canvas");
  dot.width = dot.height = 64;
  const c = dot.getContext("2d")!;
  const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.45, "rgba(255,255,255,0.85)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  c.fillStyle = g;
  c.fillRect(0, 0, 64, 64);
  const dotTex = new T.CanvasTexture(dot);
  const flakePos = new Float32Array(N * 3);
  const flakeGeo = new T.BufferGeometry();
  flakeGeo.setAttribute("position", new T.BufferAttribute(flakePos, 3));
  const flakeMat = new T.PointsMaterial({ map: dotTex, color: "#ffffff", size: 0.4, transparent: true, depthWrite: false, opacity: 0.95 });
  const flakes = new T.Points(flakeGeo, flakeMat);
  flakes.frustumCulled = false;

  // Settled snow or hail: a white layer that builds up and melts away.
  const cover = new T.Mesh(
    new T.PlaneGeometry(800, 800),
    new T.MeshLambertMaterial({ color: night ? "#dfe8f6" : "#ffffff", transparent: true, opacity: 0, depthWrite: false }),
  );
  cover.rotation.x = -Math.PI / 2;
  cover.position.y = 0.05;
  cover.receiveShadow = true;
  group.add(rain, flakes, cover);

  // Wind: faint streaks carried along the wind, each a short wavy line that fades at the tail.
  const S = mobile ? 70 : 150,
    SEG = 7;
  const streakPos = new Float32Array(S * SEG * 6);
  const streakCol = new Float32Array(S * SEG * 8);
  const streakGeo = new T.BufferGeometry();
  streakGeo.setAttribute("position", new T.BufferAttribute(streakPos, 3));
  streakGeo.setAttribute("color", new T.BufferAttribute(streakCol, 4));
  const streaks = new T.LineSegments(
    streakGeo,
    new T.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      blending: night ? T.AdditiveBlending : T.NormalBlending,
    }),
  );
  streaks.frustumCulled = false;
  group.add(streaks);
  const heads = Array.from({ length: S }, () => ({ x: 0, y: 0, z: 0, life: rand(), rate: 0.18 + rand() * 0.2, phase: rand() * 6.28 }));
  const spawn = (h: (typeof heads)[number], target: T.Vector3) => {
    h.x = target.x + (rand() - 0.5) * 260;
    h.z = target.z + (rand() - 0.5) * 260;
    h.y = 3 + rand() * 30;
  };
  let seeded = false;
  let snowCover = 0;

  function update(dt: number, time: number, target: T.Vector3, wind: Wind, kind: WeatherKind, showWind: boolean, distance = 40) {
    // Precipitation follows the view so it is always round you.
    const falling = kind !== "clear";
    rain.visible = kind === "rain";
    flakes.visible = kind === "hail" || kind === "snow";
    const box = Math.min(BOX, Math.max(28, distance * 1.3)),
      top = Math.min(TOP, Math.max(18, box * 0.75));
    if (falling) {
      const fall = kind === "rain" ? 21 : kind === "hail" ? 15 : 1.3;
      const drift = (kind === "snow" ? 0.85 : kind === "rain" ? 0.5 : 0.25) * (0.6 + wind.speed);
      const vx = wind.x * drift,
        vz = wind.z * drift;
      // Seen from high up, flakes grow so the fall still reads; at street level they are life-size.
      const scale = Math.max(1, distance / 45);
      flakeMat.size = (kind === "snow" ? 0.42 : 0.22) * scale;
      for (let i = 0; i < N; i++) {
        let x = px[i] + vx * dt,
          z = pz[i] + vz * dt;
        if (kind === "snow") {
          x += Math.sin(time * 0.9 + sway[i]) * 0.35 * dt;
          z += Math.cos(time * 0.7 + sway[i]) * 0.35 * dt;
        }
        let y = py[i] - fall * dt * (0.85 + 0.3 * ((i * 7919) % 100) / 100);
        if (y < 0) y += top;
        else if (y > top) y %= top;
        // Keep every particle in a box round the target, tighter up close so the fall stays dense.
        x = target.x + wrap(x - target.x, box);
        z = target.z + wrap(z - target.z, box);
        px[i] = x;
        py[i] = y;
        pz[i] = z;
        if (kind === "rain") {
          const k = i * 6;
          rainPos[k] = x;
          rainPos[k + 1] = y;
          rainPos[k + 2] = z;
          rainPos[k + 3] = x - vx * 0.06;
          rainPos[k + 4] = y + fall * 0.06;
          rainPos[k + 5] = z - vz * 0.06;
        } else {
          flakePos[i * 3] = x;
          flakePos[i * 3 + 1] = y;
          flakePos[i * 3 + 2] = z;
        }
      }
      if (kind === "rain") rainGeo.attributes.position.needsUpdate = true;
      else flakeGeo.attributes.position.needsUpdate = true;
    }
    // Snow settles slowly; hail leaves a thin icy layer; anything else melts it.
    const goal = kind === "snow" ? 0.62 : kind === "hail" ? 0.3 : 0;
    snowCover += (goal - snowCover) * Math.min(1, dt * (goal > snowCover ? 0.06 : 0.25));
    (cover.material as T.MeshLambertMaterial).opacity = snowCover;
    cover.visible = snowCover > 0.01;
    cover.position.x = target.x;
    cover.position.z = target.z;

    // Wind streaks
    streaks.visible = showWind;
    if (!showWind) return;
    if (!seeded) {
      heads.forEach((h) => spawn(h, target));
      seeded = true;
    }
    const pace = 2.2 + wind.speed * 2.4;
    const len = 5 + wind.speed * 2.2;
    const nx = -wind.z,
      nz = wind.x;
    const strength = Math.min(1, 0.35 + wind.speed / 6);
    heads.forEach((h, s) => {
      h.life += dt * h.rate;
      if (h.life > 1 || Math.hypot(h.x - target.x, h.z - target.z) > 170) {
        h.life = 0;
        spawn(h, target);
      }
      h.x += wind.x * pace * dt;
      h.z += wind.z * pace * dt;
      const fade = Math.sin(h.life * Math.PI) * strength * (night ? 0.55 : 0.8);
      for (let j = 0; j < SEG; j++) {
        for (const e of [0, 1]) {
          const k = (j + e) / SEG;
          const wave = Math.sin(time * 2 + h.phase + k * 4) * 0.6;
          const v = (s * SEG + j) * 2 + e;
          streakPos[v * 3] = h.x - wind.x * len * k + nx * wave;
          streakPos[v * 3 + 1] = h.y + Math.sin(h.phase + k * 3) * 0.3;
          streakPos[v * 3 + 2] = h.z - wind.z * len * k + nz * wave;
          streakCol[v * 4] = streakCol[v * 4 + 1] = streakCol[v * 4 + 2] = 1;
          streakCol[v * 4 + 3] = fade * (1 - k);
        }
      }
    });
    streakGeo.attributes.position.needsUpdate = true;
    streakGeo.attributes.color.needsUpdate = true;
  }

  return {
    group,
    update,
    dispose() {
      rainGeo.dispose();
      flakeGeo.dispose();
      streakGeo.dispose();
      dotTex.dispose();
      cover.geometry.dispose();
      for (const m of [rain.material, flakes.material, cover.material, streaks.material]) (m as T.Material).dispose();
    },
  };
}
