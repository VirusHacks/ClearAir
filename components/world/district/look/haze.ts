import * as T from "three";
import { PALETTE } from "./palette";
import type { Conditions } from "./types";

// LOOK: default neutral haze strength when PM2.5 station reading is unavailable
const NEUTRAL_HAZE_LEVEL = 0.18;
// LOOK: haze layering. Aerial haze starts at the depth of the look target, so the
// place being looked at stays readable and everything behind it recedes in layers.
const AERIAL_FOCUS_DEPTH = 0.95;
const STREET_NEAR_M = 12;
const STREET_MIN_EXTINCTION_M = 60; // spec floor: street view never closes in below 60 m
const AERIAL_LAYER_M = 30; // winter smog pools low: roofs and treetops stand out of it
const STREET_LAYER_M = 48;
const WORLD_EDGE_M = [285, 392] as const; // the mapped ground ends at 400 m; dissolve it first
// LOOK: low winter afternoon sun from the south-south-west (+x east, +z south)
export const SUN_DIRECTION = {
  day: new T.Vector3(-62, 74, 128).normalize(),
  night: new T.Vector3(-130, 70, -78).normalize(),
};

export type HazeUniforms = {
  uHazeTargetPos: { value: T.Vector3 };
  uHazeIsStreet: { value: number };
  uHazeSmogColor: { value: T.Color };
  uHazeFogColor: { value: T.Color };
  uHazeSmogRate: { value: number };
  uHazeFogRate: { value: number };
  uHazeVeil: { value: T.Vector2 };
  uHazeSunDir: { value: T.Vector3 };
  uHazeSunGlow: { value: T.Color };
  uHazeTime: { value: number };
};

export function createHazeUniforms(): HazeUniforms {
  return {
    uHazeTargetPos: { value: new T.Vector3() },
    uHazeIsStreet: { value: 0 },
    uHazeSmogColor: { value: new T.Color(PALETTE.atmosphere.neutralHazeDay) },
    uHazeFogColor: { value: new T.Color(PALETTE.atmosphere.fogDay) },
    uHazeSmogRate: { value: 0.002 },
    uHazeFogRate: { value: 0 },
    uHazeVeil: { value: new T.Vector2() },
    uHazeSunDir: { value: SUN_DIRECTION.day.clone() },
    uHazeSunGlow: { value: new T.Color(0, 0, 0) },
    uHazeTime: { value: 0 },
  };
}

/** Haze is brighter and warmer towards the sun. City and sky share this so they meet without a seam. */
export const AIR_GLSL = `
uniform vec3 uHazeSunDir;
uniform vec3 uHazeSunGlow;
vec3 caAirColor(vec3 base, vec3 dir) {
  float s = max(0.0, dot(normalize(vec3(dir.x, max(dir.y, 0.0), dir.z) + 1e-4), uHazeSunDir));
  return base + uHazeSunGlow * (0.35 * s * s + 0.65 * pow(s, 9.0));
}`;

/**
 * Updates shared haze uniforms in place (no scene rebuild).
 * Smog (grey-brown, from PM2.5) and fog (white, from visibility) stay separate.
 */
export function updateHazeUniforms(u: HazeUniforms, c: Conditions) {
  const hasSmog = c.air.smog !== null;
  const smog = hasSmog ? c.air.smog! : NEUTRAL_HAZE_LEVEL;
  const fog = c.air.fog ?? 0;

  const A = PALETTE.atmosphere;
  // LOOK: haze colour moves from clean blue-grey to dusty brown with PM2.5 (neutral tint when PM2.5 is missing)
  if (!hasSmog) u.uHazeSmogColor.value.set(c.night ? A.neutralHazeNight : A.neutralHazeDay);
  else
    u.uHazeSmogColor.value
      .set(c.night ? A.cleanHazeNight : A.cleanHazeDay)
      .lerp(tint.set(c.night ? A.smogNight : A.smogDay), Math.min(1, smog * 1.5));
  if (c.weather === "snow") u.uHazeFogColor.value.set(c.night ? A.snowFogNight : A.snowFogDay);
  else u.uHazeFogColor.value.set(c.night ? A.fogNight : A.fogDay);

  // LOOK: extinction rates per metre for smog (clean -> very-poor) and fog (clear -> dense)
  const weatherBoost = c.weather === "clear" ? 1 : 1.15;
  u.uHazeSmogRate.value = (0.0006 + smog * 0.0098) * weatherBoost;
  u.uHazeFogRate.value = Math.min(1 / STREET_MIN_EXTINCTION_M, fog * 0.0125 * weatherBoost);
  // Even veil over the whole aerial view. Kept small so the look target keeps >= 45% contrast.
  u.uHazeVeil.value.set(smog * 0.07, fog * 0.15);

  // LOOK: sun glow inside the haze, strongest in dry smog and hidden by fog
  u.uHazeSunDir.value.copy(c.night ? SUN_DIRECTION.night : SUN_DIRECTION.day);
  u.uHazeSunGlow.value
    .set(c.night ? A.moonGlow : A.sunGlow)
    .multiplyScalar((c.night ? 0.05 : 0.17) * (1 - fog * 0.75) * (c.weather === "clear" ? 1 : 0.35));
}

const tint = new T.Color();

/**
 * Adds the shared atmospheric smog + fog shader stage to any standard/lambert/basic
 * Three.js material. Runs in linear space right before tone mapping so haze and sky
 * share the exact same tone-mapping curve across every quality level.
 */
export function applyHazeToMaterial<M extends T.Material>(material: M, uniforms: HazeUniforms): M {
  const prevCompile = material.onBeforeCompile;
  const prevKey = material.customProgramCacheKey?.bind(material);
  material.customProgramCacheKey = () => `${prevKey ? prevKey() : ""}|ca-haze-v2`;
  material.onBeforeCompile = (shader, renderer) => {
    prevCompile?.(shader, renderer);
    Object.assign(shader.uniforms, uniforms);

    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
varying vec3 vHazeWorldPos;`,
      )
      .replace(
        "#include <project_vertex>",
        `#include <project_vertex>
{
  vec4 caHazeWp = vec4( transformed, 1.0 );
  #ifdef USE_INSTANCING
    caHazeWp = instanceMatrix * caHazeWp;
  #endif
  caHazeWp = modelMatrix * caHazeWp;
  vHazeWorldPos = caHazeWp.xyz;
}`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
varying vec3 vHazeWorldPos;
uniform vec3 uHazeTargetPos;
uniform float uHazeIsStreet;
uniform vec3 uHazeSmogColor;
uniform vec3 uHazeFogColor;
uniform float uHazeSmogRate;
uniform float uHazeFogRate;
uniform vec2 uHazeVeil;
uniform float uHazeTime;
${AIR_GLSL}
float caHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float caNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(caHash(i), caHash(i + vec2(1.0, 0.0)), f.x), mix(caHash(i + vec2(0.0, 1.0)), caHash(i + 1.0), f.x), f.y);
}`,
      )
      .replace(
        "#include <tonemapping_fragment>",
        `{
  // LOOK: shared atmospheric smog + fog blend (smog dusty brown, fog white)
  vec3 caRay = vHazeWorldPos - cameraPosition;
  float caDist = length(caRay);
  float caFocus = distance(uHazeTargetPos, cameraPosition);
  float caDepth = mix(max(0.0, caDist - caFocus * ${AERIAL_FOCUS_DEPTH}), max(0.0, caDist - ${STREET_NEAR_M.toFixed(1)}), uHazeIsStreet);
  float caY = max(0.0, vHazeWorldPos.y);
  float caLayer = mix(mix(0.3, 1.0, exp(-caY / ${AERIAL_LAYER_M.toFixed(1)})), mix(0.6, 1.0, exp(-caY / ${STREET_LAYER_M.toFixed(1)})), uHazeIsStreet);
  // Slow drifting banks instead of an even sheet
  float caBank = caNoise(vHazeWorldPos.xz * 0.011 + uHazeTime * vec2(0.012, 0.006));
  float caPatch = mix(0.72 + 0.56 * caBank, 1.0, uHazeIsStreet);
  float caMaxRate = ${(1 / STREET_MIN_EXTINCTION_M).toFixed(5)};
  float caSmogAmt = 1.0 - exp(-caDepth * min(caMaxRate, uHazeSmogRate) * caLayer * caPatch);
  float caFogAmt = 1.0 - exp(-caDepth * min(caMaxRate, uHazeFogRate) * caLayer * caPatch);
  float caAerial = 1.0 - uHazeIsStreet;
  caSmogAmt = 1.0 - (1.0 - caSmogAmt) * (1.0 - uHazeVeil.x * caAerial * caLayer);
  caFogAmt = 1.0 - (1.0 - caFogAmt) * (1.0 - uHazeVeil.y * caAerial * caLayer);
  // The mapped ground is finite: let it melt into the horizon
  float caEdge = smoothstep(${WORLD_EDGE_M[0].toFixed(1)}, ${WORLD_EDGE_M[1].toFixed(1)}, length(vHazeWorldPos.xz));
  caSmogAmt = max(min(caSmogAmt, 0.95), caEdge);
  vec3 caDir = caRay / max(caDist, 0.001);
  gl_FragColor.rgb = mix(gl_FragColor.rgb, caAirColor(uHazeSmogColor, caDir), caSmogAmt);
  gl_FragColor.rgb = mix(gl_FragColor.rgb, uHazeFogColor, min(caFogAmt, 0.93));
}
#include <tonemapping_fragment>`,
      );
  };
  material.needsUpdate = true;
  return material;
}
