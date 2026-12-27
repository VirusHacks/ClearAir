import * as T from "three";
import { SUN_DIRECTION } from "./haze";
import { PALETTE } from "./palette";
import { QUALITY_PROFILES } from "./quality";
import type { Conditions, Quality } from "./types";

// LOOK: tone-mapping exposure and light intensities for day vs night
const DAY_EXPOSURE = 0.9;
const NIGHT_EXPOSURE = 1.5;
const DAY_SUN_INTENSITY = 3.3;
const NIGHT_MOON_INTENSITY = 0.7;
const DAY_HEMI_INTENSITY = 0.95;
const NIGHT_HEMI_INTENSITY = 1.7;
const SUN_DISTANCE_M = 190;
const MONUMENT_WASH_INTENSITY = 3400;

/**
 * Builds a lightweight procedural sky/ground environment map with PMREM so
 * PBR materials (MeshStandardMaterial) receive realistic ambient sky fill
 * without downloading any external HDRI.
 */
function buildProceduralEnv(renderer: T.WebGLRenderer, night: boolean): T.Texture {
  const pmrem = new T.PMREMGenerator(renderer);
  const envScene = new T.Scene();
  const top = new T.Color(night ? PALETTE.atmosphere.nightZenith : PALETTE.atmosphere.dayZenith);
  const mid = new T.Color(night ? PALETTE.atmosphere.nightHorizon : PALETTE.atmosphere.dayHorizon);
  const bot = new T.Color(night ? PALETTE.lights.nightGroundFill : PALETTE.lights.dayGroundFill);
  const dome = new T.Mesh(
    new T.SphereGeometry(10, 16, 12),
    new T.ShaderMaterial({
      side: T.BackSide,
      uniforms: { uTop: { value: top }, uMid: { value: mid }, uBot: { value: bot } },
      vertexShader: `varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `varying vec3 vP; uniform vec3 uTop, uMid, uBot; void main(){ float y = vP.y; vec3 c = y >= 0.0 ? mix(uMid, uTop, pow(y, 0.6)) : mix(uMid, uBot, pow(-y, 0.6)); gl_FragColor = vec4(c, 1.0); }`,
    }),
  );
  envScene.add(dome);
  const rt = pmrem.fromScene(envScene, 0.04);
  dome.geometry.dispose();
  dome.material.dispose();
  pmrem.dispose();
  return rt.texture;
}

export function createLightRig(renderer: T.WebGLRenderer, scene: T.Scene, quality: Quality, still: boolean, hasMonument: boolean) {
  const profile = QUALITY_PROFILES[quality];
  const shadowSize = still ? Math.min(1024, profile.shadowSize) : profile.shadowSize;

  // LOOK: low winter sun / cold winter moon directional light + shadow frustum
  const sun = new T.DirectionalLight(PALETTE.lights.daySun, DAY_SUN_INTENSITY);
  sun.position.copy(SUN_DIRECTION.day).multiplyScalar(SUN_DISTANCE_M);
  sun.castShadow = true;
  sun.shadow.mapSize.set(shadowSize, shadowSize);
  Object.assign(sun.shadow.camera, { left: -155, right: 155, top: 155, bottom: -155, near: 0.1, far: 470 });
  sun.shadow.normalBias = 0.13;
  sun.shadow.bias = -0.0003;
  sun.shadow.radius = 1.2;

  const hemi = new T.HemisphereLight(PALETTE.lights.daySkyFill, PALETTE.lights.dayGroundFill, DAY_HEMI_INTENSITY);

  // LOOK: floodlights on the ground either side of India Gate, aimed up at the arch
  const wash = new T.Group();
  for (const side of [-1, 1]) {
    const lamp = new T.SpotLight(PALETTE.lights.monumentWash, MONUMENT_WASH_INTENSITY, 130, 0.52, 0.9, 1.7);
    lamp.position.set(side * 48, 1.5, side * 10);
    lamp.target.position.set(0, 25, 0);
    wash.add(lamp, lamp.target);
  }
  wash.visible = false;

  scene.add(sun, hemi, wash);

  const envDay = buildProceduralEnv(renderer, false);
  const envNight = buildProceduralEnv(renderer, true);
  let showMonument = hasMonument;

  function setMonument(flag: boolean) {
    showMonument = flag;
  }

  function apply(c: Conditions) {
    const smog = c.air.smog ?? 0.18;
    const fog = c.air.fog ?? 0;
    // Smog and fog scatter sunlight: less direct sun, fainter shadows, more even fill.
    const sunMute = Math.max(0.22, (1 - smog * 0.5) * (1 - fog * 0.6));
    const cloudy = c.weather === "clear" ? 1 : 0.6;

    renderer.toneMappingExposure = c.night ? NIGHT_EXPOSURE : DAY_EXPOSURE;
    sun.color.set(c.night ? PALETTE.lights.nightMoon : PALETTE.lights.daySun);
    sun.intensity = (c.night ? NIGHT_MOON_INTENSITY : DAY_SUN_INTENSITY) * sunMute * cloudy;
    sun.shadow.intensity = Math.max(0.3, 1 - smog * 0.4 - fog * 0.45);
    sun.position.copy(c.night ? SUN_DIRECTION.night : SUN_DIRECTION.day).multiplyScalar(SUN_DISTANCE_M);

    hemi.color.set(c.night ? PALETTE.lights.nightSkyFill : PALETTE.lights.daySkyFill);
    hemi.groundColor.set(c.night ? PALETTE.lights.nightGroundFill : PALETTE.lights.dayGroundFill);
    hemi.intensity = c.night ? NIGHT_HEMI_INTENSITY : DAY_HEMI_INTENSITY * (1 + smog * 0.3 + fog * 0.35);

    wash.visible = showMonument && c.night;
    scene.environment = c.night ? envNight : envDay;
    scene.environmentIntensity = c.night ? 0.4 : 0.55;
  }

  function dispose() {
    scene.remove(sun, hemi, wash);
    sun.shadow.dispose();
    envDay.dispose();
    envNight.dispose();
    scene.environment = null;
  }

  return { sun, hemi, wash, apply, setMonument, dispose };
}
