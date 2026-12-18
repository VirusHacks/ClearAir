"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { getAqiBand } from "@/lib/aqi";
import { stationAqi } from "@/lib/cities/mumbai-air";
import { useGeoCity, useGeoStore } from "./context";
import type { FireDetection } from "@/types/live";
import type { GeoAssets } from "./assets";
import { cameraState, pickables } from "./camera-state";
import { groundY } from "./geo";

/** Live monitoring stations as pins coloured by their own indicative AQI. Only real stations from the snapshot. */
export function StationPins({ assets }: { assets: GeoAssets }) {
  const { toWorld } = useGeoCity();
  const live = useGeoStore()((s) => (s.mode === "live" ? s.live : null));
  const stations = useMemo(() => live?.stations ?? [], [live]);
  const groups = useRef<(THREE.Group | null)[]>([]);
  useEffect(() => {
    const gs = groups.current.filter((g): g is THREE.Group => g !== null);
    for (const g of gs) pickables.add(g);
    return () => {
      for (const g of gs) pickables.delete(g);
    };
  }, [stations]);
  const scale = useRef<THREE.Group>(null);
  useFrame(() => {
    // Keep pins readable from far away.
    const k = Math.min(6, Math.max(0.6, cameraState.distance / 500));
    for (const g of groups.current) if (g) g.scale.setScalar(k);
  });
  return (
    <group ref={scale}>
      {stations.map((s, i) => {
        const [x, z] = toWorld(s.lat, s.lon);
        const aqi = stationAqi(s);
        const color = aqi === null ? "#8a8a8a" : getAqiBand(aqi).color;
        return (
          <group key={s.id} ref={(g) => void (groups.current[i] = g)} position={[x, groundY(assets.terrain, x, z), z]} userData={{ station: s.id }}>
            <mesh position={[0, 2, 0]}>
              <cylinderGeometry args={[0.08, 0.08, 4, 6]} />
              <meshLambertMaterial color="#3a3f45" />
            </mesh>
            <mesh position={[0, 4.4, 0]}>
              <sphereGeometry args={[0.75, 14, 10]} />
              <meshLambertMaterial color={color} emissive={color} emissiveIntensity={0.25} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

// Selectors must return stable references: a fresh [] on every read makes the
// store look changed on each tick and re-renders without end.
const NO_FIRES: FireDetection[] = [];

/** NASA FIRMS detections inside the map frame. */
export function FireMarkers({ assets }: { assets: GeoAssets }) {
  const { toWorld } = useGeoCity();
  const fires = useGeoStore()((s) => (s.mode === "live" ? (s.live?.fires?.nearCity ?? NO_FIRES) : NO_FIRES));
  const w = assets.meta.world;
  const inFrame = fires
    .map((f) => ({ f, p: toWorld(f.lat, f.lon) }))
    .filter(({ p }) => p[0] > w.minX && p[0] < w.maxX && p[1] > w.minZ && p[1] < w.maxZ);
  const ref = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    const g = ref.current;
    if (!g) return;
    const k = Math.min(5, Math.max(0.8, cameraState.distance / 500));
    g.children.forEach((c, i) => c.scale.setScalar(k * (1 + 0.15 * Math.sin(clock.elapsedTime * 4 + i))));
  });
  return (
    <group ref={ref}>
      {inFrame.map(({ f, p }, i) => (
        <mesh key={i} position={[p[0], groundY(assets.terrain, p[0], p[1]) + 1, p[1]]}>
          <coneGeometry args={[0.7, 2.2, 6]} />
          <meshBasicMaterial color={f.confidence === "high" ? "#ff5a1f" : "#ff9a3c"} />
        </mesh>
      ))}
    </group>
  );
}

/** Pulsing ring under the current selection. */
export function SelectionRing({ assets }: { assets: GeoAssets }) {
  const { toWorld } = useGeoCity();
  const store = useGeoStore();
  const sel = store((s) => s.selection);
  const target = useMemo(() => {
    // Zones are outlined by the ground shader and buildings are re-drawn highlighted,
    // so the ring marks only point features.
    if (!sel) return null;
    if (sel.kind === "landmark") {
      const l = assets.landmarks.landmarks.find((q) => q.id === sel.id);
      return l ? { at: l.at, r: 9 } : null;
    }
    if (sel.kind === "station") {
      const s = store.getState().live?.stations.find((q) => q.id === sel.id);
      return s ? { at: toWorld(s.lat, s.lon), r: 5 } : null;
    }
    return null;
  }, [sel, assets, store, toWorld]);
  const ring = useRef<THREE.Mesh>(null);
  const pulse = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    const t = (clock.elapsedTime % 1.8) / 1.8;
    if (pulse.current) {
      pulse.current.scale.setScalar(1 + t * 0.6);
      (pulse.current.material as THREE.MeshBasicMaterial).opacity = 0.6 * (1 - t);
    }
  });
  if (!target) return null;
  const y = groundY(assets.terrain, target.at[0], target.at[1]) + 0.4;
  return (
    <group position={[target.at[0], y, target.at[1]]} rotation-x={-Math.PI / 2}>
      <mesh ref={ring} renderOrder={8}>
        <ringGeometry args={[target.r * 0.92, target.r, 64]} />
        <meshBasicMaterial color="#ffffff" transparent opacity={0.9} depthWrite={false} depthTest={false} />
      </mesh>
      <mesh ref={pulse} renderOrder={8}>
        <ringGeometry args={[target.r * 0.96, target.r * 1.04, 64]} />
        <meshBasicMaterial color="#ffd166" transparent opacity={0.5} depthWrite={false} depthTest={false} />
      </mesh>
    </group>
  );
}

/**
 * Metro stations from OpenStreetMap: a neutral post with a white cap, kept a
 * readable size at any zoom. Underground stations sit at street level, where
 * their entrances are. Neutral on purpose: colour on the map is for air quality.
 */
export function MetroStations({ assets }: { assets: GeoAssets }) {
  const stations = useMemo(() => assets.transit.stations.filter((s) => s.kind === "metro"), [assets]);
  const posts = useRef<THREE.InstancedMesh>(null);
  const caps = useRef<THREE.InstancedMesh>(null);
  const lastK = useRef(0);
  const o = useMemo(() => new THREE.Object3D(), []);
  useFrame(() => {
    const k = Math.min(5, Math.max(0.6, cameraState.distance / 420));
    if (Math.abs(k - lastK.current) < 0.01 || !posts.current || !caps.current) return;
    lastK.current = k;
    stations.forEach((s, i) => {
      const [x, z] = s.at;
      const y = groundY(assets.terrain, x, z);
      o.position.set(x, y + 1.6 * k, z);
      o.scale.set(0.55 * k, 3.2 * k, 0.55 * k);
      o.updateMatrix();
      posts.current!.setMatrixAt(i, o.matrix);
      o.position.set(x, y + 3.4 * k, z);
      o.scale.set(1.1 * k, 0.45 * k, 1.1 * k);
      o.updateMatrix();
      caps.current!.setMatrixAt(i, o.matrix);
    });
    posts.current.instanceMatrix.needsUpdate = true;
    caps.current.instanceMatrix.needsUpdate = true;
  });
  if (stations.length === 0) return null;
  return (
    <group>
      <instancedMesh ref={posts} args={[undefined, undefined, stations.length]} frustumCulled={false} castShadow>
        <cylinderGeometry args={[1, 1, 1, 10]} />
        <meshLambertMaterial color="#3d434b" />
      </instancedMesh>
      <instancedMesh ref={caps} args={[undefined, undefined, stations.length]} frustumCulled={false}>
        <cylinderGeometry args={[1, 1, 1, 18]} />
        <meshLambertMaterial color="#f4f3ef" />
      </instancedMesh>
    </group>
  );
}
