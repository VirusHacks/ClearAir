"use client";

/**
 * Smog: a warm brown-grey haze over the area (sheets through the air above
 * the city, and distance haze) plus floating particles around the route, all
 * from the PM2.5 along the route (lib/design/tokens.ts: smogOpacity,
 * hazeDensity, particleCount), so the same air always looks the same. No
 * reliable reading draws no smog at all (the legend says so); it never draws
 * clean air.
 *
 * Particles drift only while the page is visible and the user has not asked
 * for reduced motion; otherwise they stand still and nothing re-renders.
 */
import { useEffect, useMemo } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { MAX_PARTICLES, SMOG_COLOR, SMOG_SPECK_COLOR, hazeDensity, particleCount, smogOpacity } from "@/lib/design/tokens";
import { useAirView, useAnswer, usePageVisible, useReducedMotion } from "./air";
import type { GeoAssets } from "./assets";
import { cameraState } from "./camera-state";
import { useGeoCity } from "./context";
import { rand } from "./geo";
import { terrainSheet } from "./sheets";

/** Heights of the haze sheets above the ground, world units (1 = 10 m): smog fills the air, fog lies low. */
const HAZE_LAYERS = [6, 12, 20, 30];

/** The day sky's distance haze with no smog (as in Atmosphere.tsx). */
const CLEAR_FOG = new THREE.Color("#e7e2d6");
const SMOG = new THREE.Color(SMOG_COLOR);
/** Height of the particle layer above the ground, world units (1 = 10 m). */
const LAYER_HEIGHT = 32;

function useRouteBox(assets: GeoAssets) {
  const answer = useAnswer();
  const { toWorld } = useGeoCity();
  return useMemo(() => {
    const w = assets.meta.world;
    if (!answer || answer.samples.length === 0) return { minX: w.minX, maxX: w.maxX, minZ: w.minZ, maxZ: w.maxZ };
    const pts = answer.samples.map((s) => toWorld(s.lat, s.lon));
    const pad = 140;
    return {
      minX: Math.max(w.minX, Math.min(...pts.map((p) => p[0])) - pad),
      maxX: Math.min(w.maxX, Math.max(...pts.map((p) => p[0])) + pad),
      minZ: Math.max(w.minZ, Math.min(...pts.map((p) => p[1])) - pad),
      maxZ: Math.min(w.maxZ, Math.max(...pts.map((p) => p[1])) + pad),
    };
  }, [answer, assets, toWorld]);
}

function makeParticleMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uMin: { value: new THREE.Vector3() },
      uSize: { value: new THREE.Vector3(1, 1, 1) },
      uTime: { value: 0 },
      uPx: { value: 9000 },
      uColor: { value: new THREE.Color(SMOG_SPECK_COLOR) },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aSeed;
      uniform vec3 uMin;
      uniform vec3 uSize;
      uniform float uTime;
      uniform float uPx;
      varying float vFade;
      void main() {
        vec3 p = uMin + aSeed * uSize;
        p.x += sin(uTime * 0.13 + aSeed.y * 23.0) * 3.0;
        p.z += cos(uTime * 0.11 + aSeed.x * 19.0) * 3.0;
        p.y += sin(uTime * 0.17 + aSeed.z * 29.0) * 1.2;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(uPx * (0.5 + aSeed.z * 0.7) / -mv.z, 1.5, 10.0);
        vFade = 0.35 + 0.65 * (1.0 - aSeed.y);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      varying float vFade;
      void main() {
        vec2 c = gl_PointCoord - 0.5;
        float r = length(c);
        if (r > 0.5) discard;
        gl_FragColor = vec4(uColor, (1.0 - smoothstep(0.1, 0.5, r)) * 0.5 * vFade);
        #include <colorspace_fragment>
      }`,
  });
}

export function Smog({ assets }: { assets: GeoAssets }) {
  const view = useAirView();
  const box = useRouteBox(assets);
  const reduce = useReducedMotion();
  const visible = usePageVisible();
  const { scene, invalidate, gl } = useThree();
  const fog = useMemo(() => new THREE.Fog(CLEAR_FOG.clone(), 2000, 9000), []);
  const h = hazeDensity(view?.pm25 ?? null);
  const count = particleCount(view?.pm25 ?? null);
  const sheetOpacity = smogOpacity(view?.pm25 ?? null);
  const sheets = useMemo(() => HAZE_LAYERS.map((lift) => terrainSheet(assets, lift)), [assets]);
  const sheetMat = useMemo(() => new THREE.MeshBasicMaterial({ color: SMOG_COLOR, transparent: true, depthWrite: false, fog: false, side: THREE.FrontSide }), []);
  useEffect(() => {
    // The stack adds up to the token's opacity.
    sheetMat.opacity = 1 - Math.pow(1 - sheetOpacity, 1 / HAZE_LAYERS.length);
    invalidate();
  }, [sheetMat, sheetOpacity, invalidate]);
  useEffect(() => () => sheets.forEach((g) => g.dispose()), [sheets]);

  const geo = useMemo(() => {
    const seeds = new Float32Array(MAX_PARTICLES * 3);
    for (let i = 0; i < MAX_PARTICLES; i++) {
      seeds[i * 3] = rand(i * 3.1 + 0.7);
      seeds[i * 3 + 1] = rand(i * 1.7 + 11.3);
      seeds[i * 3 + 2] = rand(i * 5.3 + 2.9);
    }
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(3), 3));
    g.setAttribute("aSeed", new THREE.InstancedBufferAttribute(seeds, 3));
    return g;
  }, []);
  const mat = useMemo(() => makeParticleMaterial(), []);


  useEffect(() => {
    geo.instanceCount = count;
    mat.uniforms.uMin.value.set(box.minX, 0.5, box.minZ);
    mat.uniforms.uSize.value.set(box.maxX - box.minX, LAYER_HEIGHT, box.maxZ - box.minZ);
    // Bounding volume for culling: the particle box.
    geo.boundingSphere = new THREE.Sphere(
      new THREE.Vector3((box.minX + box.maxX) / 2, LAYER_HEIGHT / 2, (box.minZ + box.maxZ) / 2),
      Math.hypot(box.maxX - box.minX, box.maxZ - box.minZ, LAYER_HEIGHT) / 2 + 10,
    );
    invalidate();
  }, [geo, mat, box, count, invalidate]);

  useEffect(() => {
    scene.fog = fog;
    invalidate();
    return () => {
      if (scene.fog === fog) scene.fog = null;
    };
  }, [scene, fog, invalidate]);

  const animate = count > 0 && visible && !reduce;
  // Wake the demand loop when the tab returns or reduced motion is switched off.
  useEffect(() => invalidate(), [h, animate, invalidate]);
  useFrame((_, delta) => {
    // Distance haze: browner and closer as PM2.5 rises. With no smog it is the plain day haze.
    const d = cameraState.distance;
    fog.color.copy(CLEAR_FOG).lerp(SMOG, 0.85 * h);
    fog.near = d * (1.15 - 0.85 * h);
    fog.far = fog.near + d * (3.2 - 2.1 * h) + 900 * (1 - h);
    // Particles keep about the same size on screen at any zoom (a few pixels).
    mat.uniforms.uPx.value = 3.2 * d * gl.getPixelRatio();
    if (animate && !document.hidden) {
      mat.uniforms.uTime.value += Math.min(delta, 0.1);
      // On-demand rendering: keep frames coming only while particles drift.
      invalidate();
    }
  });

  if (count === 0) return null;
  return (
    <group>
      {sheets.map((g, i) => (
        <mesh key={i} geometry={g} material={sheetMat} renderOrder={12 + i} />
      ))}
      <points geometry={geo} material={mat} renderOrder={16} />
    </group>
  );
}
