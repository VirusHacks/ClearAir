"use client";

import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { useJourney } from "@/store/journey";
import { usePlanStore } from "@/store/plan-store";
import { delhiToWorld } from "@/lib/cities/delhi-bounds";
import { nearestSample, headingAt, trackAt, type Track } from "@/lib/journey/path";
import { usePageVisible, useReducedMotion } from "../geo/air";
import type { GeoAssets } from "../geo/assets";
import { cameraState } from "../geo/camera-state";
import { groundY } from "../geo/geo";
import { createHalos } from "./halos";
import { Cabin } from "./Cabin";
import { StreetAir } from "./StreetAir";
import { Streets } from "./Streets";
import { AqiPath } from "./AqiPath";

const ease = (v: number) => v * v * (3 - 2 * v);
const eyeHeight = { walk: 0.165, metro: 0.165, car: 0.128, auto: 0.14, bus: 0.225, twowheeler: 0.155 };
const metresPerSecond = { walk: 1.45, metro: 1.45, car: 8, auto: 6, bus: 6, twowheeler: 7 };

export function JourneyScene({ track, assets }: { track: Track; assets: GeoAssets }) {
  const halos = useMemo(() => createHalos(), []);
  useEffect(() => () => halos.dispose(), [halos]);
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const invalidate = useThree((s) => s.invalidate);
  const mode = usePlanStore((s) => s.trip.mode);
  const samples = usePlanStore((s) => s.answer?.samples);
  const points = useMemo(() => samples?.map((p) => delhiToWorld(p.lat, p.lon)) ?? [], [samples]);
  const layer = useJourney((s) => s.layer);
  const reduced = useReducedMotion(),
    visible = usePageVisible();
  const flight = useRef(0);
  const initial = useRef({
    position: camera.position.clone(),
    rotation: camera.quaternion.clone(),
    near: camera.near,
    far: camera.far,
    fov: camera.fov,
  });
  const height = useRef(0);
  const working = useMemo(() => ({ eye: new THREE.Vector3(), look: new THREE.Vector3(), pose: new THREE.PerspectiveCamera() }), []);
  useLayoutEffect(() => {
    const start = initial.current;
    return () => {
      camera.position.copy(start.position);
      camera.quaternion.copy(start.rotation);
      camera.near = start.near;
      camera.far = start.far;
      camera.fov = start.fov;
      camera.updateProjectionMatrix();
    };
  }, [camera]);
  useEffect(() => useJourney.subscribe(() => invalidate()), [invalidate]);
  useEffect(() => {
    if (reduced) useJourney.setState({ playing: false });
    invalidate();
  }, [reduced, visible, invalidate]);

  useFrame((_, delta) => {
    if (!visible || document.hidden) return;
    const j = useJourney.getState();
    const dt = Math.min(delta, 0.1);
    flight.current = reduced ? 1 : Math.min(1, flight.current + dt / 3.4);
    const t = flight.current;
    const d = j.progress * track.length;
    const at = trackAt(track, d);
    const sample = nearestSample(points, at.x, at.z);
    const rail = !!at.metro;
    const speed = rail ? 24 : metresPerSecond[mode];
    const goal = j.view === "above" ? 1 : j.view === "follow" ? 0.42 : 0;
    height.current = reduced ? goal : THREE.MathUtils.damp(height.current, goal, 5, dt);
    const high = height.current;
    const tilt = rail ? Math.sin(Math.PI * at.k) : 0;
    const ahead = 0.7 + high * 6 + tilt * 9;
    const [dx, dz] = headingAt(track, d, ahead);
    // Left-hand traffic. Place the walking eye on the pavement, away from lamp posts.
    const side = (mode === "walk" || mode === "metro" ? 0.69 : 0.235) * (1 - high) * (1 - tilt);
    const x = at.x + dz * side,
      z = at.z - dx * side;
    const walking = mode === "walk" || mode === "metro";
    const step = walking && !reduced && !rail ? Math.sin((d * 10 * Math.PI) / 0.78) * 0.0023 : 0;
    const y = groundY(assets.terrain, x, z) + 0.135 + (walking ? 0.014 : 0) + step;
    const lift = eyeHeight[mode] + high * high * 13 + tilt * 32;
    const back = high * 4 + tilt * 8;
    const { eye, look, pose } = working;
    eye.set(x - dx * back, y + lift, z - dz * back);
    const front = 1.7 + high * 1.5;
    look.set(x + dx * front, y + eyeHeight[mode] - 0.038, z + dz * front);
    pose.position.copy(eye);
    pose.lookAt(look);
    // Ease out of the overview logarithmically so the last few metres get time on screen.
    const start = initial.current;
    const blend = ease(t);
    const zoom = (Math.exp(7 * (1 - blend)) - 1) / (Math.exp(7) - 1);
    camera.position.copy(eye).lerp(start.position, zoom);
    camera.quaternion.copy(start.rotation).slerp(pose.quaternion, ease(Math.max(0, (t - 0.29) / 0.71)));
    camera.fov = THREE.MathUtils.lerp(start.fov, (camera.aspect < 0.8 ? 84 : 65) - high * 25, blend);
    camera.near = 0.018 + zoom * 1.5;
    camera.far = 550 + zoom * 10000;
    camera.updateProjectionMatrix();
    cameraState.target.set(x, y, z);
    cameraState.distance = Math.max(5, lift + zoom * 1500);
    const progress = j.playing && t === 1 ? Math.min(1, j.progress + (dt * speed * j.speed) / (track.length * 10)) : j.progress;
    if (sample !== j.sample || progress !== j.progress || j.street !== at.name || j.rail !== rail)
      useJourney.setState({ progress, playing: j.playing && progress < 1, street: at.name, rail, sample });
    if (t < 1 || Math.abs(goal - high) > 0.0001 || j.playing) invalidate();
  }, -1);

  return (
    <>
      <StreetAir track={track} halos={halos} />
      <Cabin mode={mode} />
      <Streets halos={halos} track={track} assets={assets} />
      {layer === "aqi" && <AqiPath track={track} assets={assets} points={points} />}
    </>
  );
}
