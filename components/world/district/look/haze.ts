import * as T from "three";
import { PALETTE } from "./palette";
import type { Conditions } from "./types";

// LOOK: default neutral haze strength when PM2.5 station reading is unavailable
const NEUTRAL_HAZE_LEVEL = 0.18;
// LOOK: aerial vs street haze distances and inversion layer height scale (metres)
const AERIAL_SAFE_RADIUS_M = 20;
const AERIAL_CENTER_CAP = 0.48; // keeps look target contrast >= 52% (spec floor: 45%)
const STREET_NEAR_M = 12;
const STREET_MIN_EXTINCTION_M = 60; // spec floor: street view never closes in below 60 m
const INVERSION_HEIGHT_M = 48;

export type HazeUniforms = {
  uHazeTargetPos: { value: T.Vector3 };
  uHazeIsStreet: { value: number };
  uHazeSmog: { value: number };
  uHazeFog: { value: number };
  uHazeSmogColor: { value: T.Color };
  uHazeFogColor: { value: T.Color };
  uHazeSmogRate: { value: number };
  uHazeFogRate: { value: number };
  uHazeCenterBias: { value: number };
  uHazeHeightScale: { value: number };
};

export function createHazeUniforms(): HazeUniforms {
  return {
    uHazeTargetPos: { value: new T.Vector3() },
    uHazeIsStreet: { value: 0 },
    uHazeSmog: { value: NEUTRAL_HAZE_LEVEL },
    uHazeFog: { value: 0 },
    uHazeSmogColor: { value: new T.Color(PALETTE.atmosphere.neutralHazeDay) },
    uHazeFogColor: { value: new T.Color(PALETTE.atmosphere.fogDay) },
    uHazeSmogRate: { value: 0.002 },
    uHazeFogRate: { value: 0 },
    uHazeCenterBias: { value: 0.04 },
    uHazeHeightScale: { value: INVERSION_HEIGHT_M },
  };
}

/**
 * Updates shared haze uniforms in place (no scene rebuild).
 * Smog (grey-brown, from PM2.5) and fog (white, from visibility) stay separate.
 */
export function updateHazeUniforms(u: HazeUniforms, c: Conditions) {
  const hasSmog = c.air.smog !== null;
  const smog = hasSmog ? c.air.smog! : NEUTRAL_HAZE_LEVEL;
  const fog = c.air.fog ?? 0;

  u.uHazeSmog.value = smog;
  u.uHazeFog.value = fog;

  // LOOK: smog and fog colours for day vs night (neutral tint when PM2.5 is missing)
  if (!hasSmog) {
    u.uHazeSmogColor.value.set(c.night ? PALETTE.atmosphere.neutralHazeNight : PALETTE.atmosphere.neutralHazeDay);
  } else {
    u.uHazeSmogColor.value.set(c.night ? PALETTE.atmosphere.smogNight : PALETTE.atmosphere.smogDay);
  }
  if (c.weather === "snow") {
    u.uHazeFogColor.value.set(c.night ? PALETTE.atmosphere.snowFogNight : PALETTE.atmosphere.snowFogDay);
  } else {
    u.uHazeFogColor.value.set(c.night ? PALETTE.atmosphere.fogNight : PALETTE.atmosphere.fogDay);
  }

  // LOOK: extinction rates per metre for smog (clean -> very-poor) and fog (clear -> dense)
  const weatherBoost = c.weather === "clear" ? 1 : 1.15;
  u.uHazeSmogRate.value = (0.00045 + smog * 0.0115) * weatherBoost;
  u.uHazeFogRate.value = Math.min(1 / STREET_MIN_EXTINCTION_M, fog * 0.0135 * weatherBoost);
  // Subtle baseline veiling at look target, capped well below 0.55 so centre keeps >= 45% contrast.
  u.uHazeCenterBias.value = Math.min(AERIAL_CENTER_CAP, smog * 0.14 + fog * 0.22);
}

/**
 * Adds the shared atmospheric smog + fog shader stage to any standard/lambert/basic
 * Three.js material. Runs in linear space right before tone mapping so haze and sky
 * share the exact same tone-mapping curve across every quality level.
 */
export function applyHazeToMaterial<M extends T.Material>(material: M, uniforms: HazeUniforms): M {
  const prevCompile = material.onBeforeCompile;
  const prevKey = material.customProgramCacheKey?.bind(material);
  material.customProgramCacheKey = () => `${prevKey ? prevKey() : ""}|ca-haze-v1`;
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
uniform float uHazeSmog;
uniform float uHazeFog;
uniform vec3 uHazeSmogColor;
uniform vec3 uHazeFogColor;
uniform float uHazeSmogRate;
uniform float uHazeFogRate;
uniform float uHazeCenterBias;
uniform float uHazeHeightScale;`,
      )
      .replace(
        "#include <tonemapping_fragment>",
        `{
  // LOOK: shared atmospheric smog + fog blend (smog grey-brown, fog white)
  float caDistCam = length(vHazeWorldPos - cameraPosition);
  float caDistTarget = length(vHazeWorldPos.xz - uHazeTargetPos.xz);
  float caEffDist = mix(max(0.0, caDistTarget - ${AERIAL_SAFE_RADIUS_M.toFixed(1)}), max(0.0, caDistCam - ${STREET_NEAR_M.toFixed(1)}), uHazeIsStreet);
  float caHeightFactor = mix(0.55, 1.0, exp(-max(0.0, vHazeWorldPos.y) / max(1.0, uHazeHeightScale)));
  float caMaxStreetRate = ${(1 / STREET_MIN_EXTINCTION_M).toFixed(5)};
  float caSmogRate = min(caMaxStreetRate, uHazeSmogRate);
  float caFogRate = min(caMaxStreetRate, uHazeFogRate);
  float caSmogAmt = 1.0 - exp(-caEffDist * caSmogRate * caHeightFactor);
  float caFogAmt = 1.0 - exp(-caEffDist * caFogRate * caHeightFactor);
  // Protect look-target contrast in aerial view (>= 45% contrast retained)
  float caCenterBlend = (1.0 - uHazeIsStreet) * exp(-caDistTarget * 0.025);
  caSmogAmt = mix(caSmogAmt, min(caSmogAmt + uHazeCenterBias * 0.5, ${(AERIAL_CENTER_CAP * 0.65).toFixed(3)}), caCenterBlend);
  caFogAmt = mix(caFogAmt, min(caFogAmt + uHazeFog * 0.16, ${(AERIAL_CENTER_CAP * 0.6).toFixed(3)}), caCenterBlend);
  gl_FragColor.rgb = mix(gl_FragColor.rgb, uHazeSmogColor, clamp(caSmogAmt, 0.0, 0.94));
  gl_FragColor.rgb = mix(gl_FragColor.rgb, uHazeFogColor, clamp(caFogAmt, 0.0, 0.92));
}
#include <tonemapping_fragment>`,
      );
  };
  material.needsUpdate = true;
  return material;
}
