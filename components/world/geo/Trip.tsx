"use client";

/**
 * The trip on the map: From and To pins, the route coloured by the air at
 * each sampled point (500 m apart), and a pin for every station the answer
 * used, labelled with its reading's age. A point with no reliable reading is
 * drawn as grey dashes, never in an air colour. The camera frames the trip
 * whenever it changes.
 */
import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { UNKNOWN_COLOR, aqiColor } from "@/lib/design/tokens";
import { useAirView, useAnswer } from "./air";
import type { GeoAssets } from "./assets";
import { cameraState } from "./camera-state";
import { useGeoCity, useGeoStore } from "./context";
import { DELHI_WORLD } from "@/lib/cities/delhi-bounds";
import { frameRoute } from "./framing";
import { groundY } from "./geo";
import { setAnchors } from "./labels";

const LIFT = 0.7;

/**
 * Drawn over the haze and the buildings, in the token colour exactly: the route
 * is a reading, and the same AQI must always look the same.
 */
function makeRibbonMaterial(outline: boolean) {
  return new THREE.ShaderMaterial({
    transparent: true,
    side: THREE.DoubleSide,
    forceSinglePass: true,
    depthWrite: false,
    depthTest: false,
    uniforms: { uHalf: { value: 2 }, uDash: { value: 8 }, uOutline: { value: outline ? 1 : 0 } },
    vertexShader: /* glsl */ `
      attribute vec2 aNormal;
      attribute float aSide;
      attribute float aAlong;
      attribute vec3 aColor;
      attribute float aUnknown;
      attribute float aInside;
      uniform float uHalf;
      uniform float uOutline;
      varying vec3 vColor;
      varying float vAlong;
      varying float vUnknown;
      varying float vInside;
      void main() {
        vec3 p = position;
        vInside = aInside;
        p.xz += aNormal * aSide * uHalf * (uOutline > 0.5 ? 1.45 : 1.0);
        vColor = aColor;
        vAlong = aAlong;
        vUnknown = aUnknown;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uDash;
      uniform float uOutline;
      varying vec3 vColor;
      varying float vAlong;
      varying float vUnknown;
      varying float vInside;
      void main() {
        // Parts of a trip beyond the mapped area are not drawn over the void.
        if (vInside < 0.5) discard;
        if (uOutline > 0.5) { gl_FragColor = vec4(0.13, 0.14, 0.16, 0.75); return; }
        // No reliable reading: grey dashes, never an air colour.
        if (vUnknown > 0.5 && fract(vAlong / uDash) > 0.55) discard;
        // THREE.Color attributes are linear. Convert once to display sRGB, without tone mapping.
        gl_FragColor = vec4(vColor, 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

/** Ribbon centre line with per-vertex side, normal, colour and distance along. */
function ribbonGeometry(pts: [number, number, number][], world: { minX: number; maxX: number; minZ: number; maxZ: number }) {
  const inside = (p: [number, number, number]) => p[0] >= world.minX && p[0] <= world.maxX && p[2] >= world.minZ && p[2] <= world.maxZ;
  const n = pts.length;
  const pos = new Float32Array(n * 2 * 3);
  const normal = new Float32Array(n * 2 * 2);
  const side = new Float32Array(n * 2);
  const insideAttr = new Float32Array(n * 2);
  const along = new Float32Array(n * 2);
  let acc = 0;
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(n - 1, i + 1)];
    let dx = b[0] - a[0];
    let dz = b[2] - a[2];
    const l = Math.hypot(dx, dz) || 1;
    dx /= l;
    dz /= l;
    if (i > 0) acc += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][2] - pts[i - 1][2]);
    for (const s of [0, 1]) {
      const v = i * 2 + s;
      pos.set(pts[i], v * 3);
      normal.set([-dz, dx], v * 2);
      side[v] = s === 0 ? 1 : -1;
      insideAttr[v] = inside(pts[i]) ? 1 : 0;
      along[v] = acc;
    }
  }
  const idx: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    const v = i * 2;
    idx.push(v, v + 2, v + 1, v + 1, v + 2, v + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("aNormal", new THREE.BufferAttribute(normal, 2));
  g.setAttribute("aSide", new THREE.BufferAttribute(side, 1));
  g.setAttribute("aAlong", new THREE.BufferAttribute(along, 1));
  g.setAttribute("aColor", new THREE.BufferAttribute(new Float32Array(n * 2 * 3), 3));
  g.setAttribute("aUnknown", new THREE.BufferAttribute(new Float32Array(n * 2), 1));
  g.setAttribute("aInside", new THREE.BufferAttribute(insideAttr, 1));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}

/** A post with a cap, kept a readable size at any zoom. */
function Pin({ at, y, cap, post = "#2b2f36", scale = 1 }: { at: [number, number]; y: number; cap: string; post?: string; scale?: number }) {
  const g = useRef<THREE.Group>(null);
  useFrame(() => {
    if (g.current) g.current.scale.setScalar(Math.min(6, Math.max(0.7, cameraState.distance / 380)) * scale);
  });
  return (
    <group ref={g} position={[at[0], y, at[1]]}>
      <mesh position={[0, 2, 0]}>
        <cylinderGeometry args={[0.22, 0.22, 4, 8]} />
        <meshLambertMaterial color={post} />
      </mesh>
      <mesh position={[0, 4.6, 0]} renderOrder={32}>
        <sphereGeometry args={[1.05, 18, 12]} />
        <meshBasicMaterial color={cap} fog={false} toneMapped={false} transparent depthTest={false} depthWrite={false} />
      </mesh>
    </group>
  );
}

export function Trip({ assets }: { assets: GeoAssets }) {
  const answer = useAnswer();
  const view = useAirView();
  const city = useGeoCity();
  const store = useGeoStore();
  const { invalidate, camera, size } = useThree();
  const framePilot = store((s) => s.framePilot);
  const bottomInset = store((s) => s.bottomInset ?? 340);

  const pts = useMemo(
    () =>
      (answer?.samples ?? []).map((s) => {
        const [x, z] = city.toWorld(s.lat, s.lon);
        return [x, groundY(assets.terrain, x, z) + LIFT, z] as [number, number, number];
      }),
    [answer, assets, city],
  );
  const geo = useMemo(() => (pts.length >= 2 ? ribbonGeometry(pts, assets.meta.world) : null), [pts, assets]);
  const fill = useMemo(() => makeRibbonMaterial(false), []);
  const outline = useMemo(() => makeRibbonMaterial(true), []);
  useEffect(() => () => geo?.dispose(), [geo]);

  // Colours follow the slider: now, a forecast hour, or the clean day.
  useEffect(() => {
    if (!geo || !view) return;
    const col = geo.getAttribute("aColor") as THREE.BufferAttribute;
    const unk = geo.getAttribute("aUnknown") as THREE.BufferAttribute;
    const c = new THREE.Color();
    view.samples.forEach((s, i) => {
      c.set(s.aqi === null ? UNKNOWN_COLOR : aqiColor(s.aqi));
      for (const k of [0, 1]) {
        col.setXYZ(i * 2 + k, c.r, c.g, c.b);
        unk.setX(i * 2 + k, s.aqi === null ? 1 : 0);
      }
    });
    col.needsUpdate = true;
    unk.needsUpdate = true;
    invalidate();
  }, [geo, view, invalidate]);

  useFrame(() => {
    const half = Math.min(15, Math.max(0.25, cameraState.distance * 0.0026));
    fill.uniforms.uHalf.value = outline.uniforms.uHalf.value = half;
    fill.uniforms.uDash.value = half * 5;
  });

  // Labels: From, To and each station with its reading's age (components/app/MapLabels.tsx).
  const ends = useMemo(() => {
    if (!answer) return null;
    const f = city.toWorld(answer.trip.from.lat, answer.trip.from.lon);
    const t = city.toWorld(answer.trip.to.lat, answer.trip.to.lon);
    return { from: f, to: t, fy: groundY(assets.terrain, ...f), ty: groundY(assets.terrain, ...t) };
  }, [answer, assets, city]);
  const stations = useMemo(
    () =>
      (answer?.stations ?? []).map((s) => {
        const at = city.toWorld(s.lat, s.lon);
        return { s, at, y: groundY(assets.terrain, at[0], at[1]) };
      }),
    [answer, assets, city],
  );
  useEffect(() => {
    // Anchored at the foot of each pin; the label sits just below it.
    setAnchors(
      "pin",
      ends
        ? [
            { id: "from", kind: "pin", x: ends.from[0], y: ends.fy, z: ends.from[1], priority: 200, minDist: 0, maxDist: 1e9 },
            { id: "to", kind: "pin", x: ends.to[0], y: ends.ty, z: ends.to[1], priority: 200, minDist: 0, maxDist: 1e9 },
          ]
        : [],
    );
    setAnchors(
      "station",
      stations.map(({ s, at, y }) => ({ id: s.id, kind: "station" as const, x: at[0], y, z: at[1], priority: 100, minDist: 0, maxDist: 1e9 })),
    );
    invalidate();
    return () => {
      setAnchors("pin", []);
      setAnchors("station", []);
    };
  }, [ends, stations, invalidate]);

  // Frame From, To and the route whenever the trip changes (a cut under reduced motion: Controls.tsx).
  const tripKey = answer ? `${answer.trip.from.lat},${answer.trip.from.lon}>${answer.trip.to.lat},${answer.trip.to.lon}:${answer.trip.mode}` : "";
  useEffect(() => {
    if (!framePilot && (!tripKey || pts.length === 0)) return;
    const {minX,maxX,minZ,maxZ}=DELHI_WORLD;
    const cam = camera as THREE.PerspectiveCamera;
    const v = frameRoute(
      framePilot ? [[minX,minZ],[maxX,maxZ]] : pts.map((p) => [p[0], p[2]] as [number, number]),
      {
        fovDeg: cam.fov,
        aspect: size.width / Math.max(1, size.height),
        polar: framePilot ? 0.22 : city.home.polar ?? 0.62,
        margin: framePilot ? 1.14 : undefined,
        azimuth: framePilot ? 0 : city.home.azimuth ?? 0,
        minDistance: 140,
        maxDistance: city.maxDistance,
        // The legend at the top and the slider at the bottom cover part of the map (components/app/DelhiMap.tsx).
        insetTop: 0.22,
        insetBottom: Math.min(0.6, (bottomInset + 16) / size.height),
      },
    );
    store.getState().flyTo({ ...v, target: [v.target[0], groundY(assets.terrain, v.target[0], v.target[2]), v.target[2]] });
    // Reframe when the sheet changes height, never on a forecast step.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tripKey, framePilot, bottomInset, size.width, size.height]);

  if (!answer || !ends) return null;
  return (
    <group>
      {geo && (
        <>
          <mesh geometry={geo} material={outline} renderOrder={30} frustumCulled={false} />
          <mesh geometry={geo} material={fill} renderOrder={31} frustumCulled={false} />
        </>
      )}
      <Pin at={ends.from} y={ends.fy} cap="#ffffff" />
      <Pin at={ends.to} y={ends.ty} cap="#2b2f36" post="#2b2f36" />
      {view?.basis !== "clean" && stations.map(({ s, at, y }) => (
        <Pin key={s.id} at={at} y={y} cap={aqiColor(s.aqi)} post="#5b616a" scale={0.75} />
      ))}
    </group>
  );
}
