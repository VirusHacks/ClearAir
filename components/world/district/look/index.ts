import * as T from "three";
import { createHazeUniforms, updateHazeUniforms, type HazeUniforms } from "./haze";
import { createMaterials, type MaterialLibrary } from "./materials";
import { createPostPipeline } from "./post";
import { QUALITY_PROFILES } from "./quality";
import { createLightRig } from "./rig";
import { createSkyDome } from "./sky";
import type { Conditions, Look, Quality } from "./types";

export * from "./types";
export * from "./conditions";
export * from "./palette";
export * from "./quality";
export { applyHazeToMaterial, createHazeUniforms, updateHazeUniforms, type HazeUniforms } from "./haze";
export { createMaterials, type MaterialLibrary } from "./materials";

export type DistrictLook = Look & {
  haze: HazeUniforms;
  materials: MaterialLibrary;
  setMonument(flag: boolean): void;
  setCameraContext(target: T.Vector3, isStreet: boolean, time?: number): void;
  stepDown(next: Quality): void;
};

/**
 * Owns colour management, tone mapping, lighting, procedural sky dome,
 * shared atmospheric haze uniforms, PBR material factories, and high-quality
 * post-processing for a district scene.
 */
export function createLook(
  renderer: T.WebGLRenderer,
  scene: T.Scene,
  quality: Quality,
  still: boolean,
  hasMonument: boolean,
): DistrictLook {
  // Same ACESFilmic tone mapping curve on every quality level so colours match.
  // LOOK: global tone-mapping curve
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.setPixelRatio(Math.min(QUALITY_PROFILES[quality].maxDpr, window.devicePixelRatio || 1));

  // Unified shader haze replaces Three's fixed linear scene.fog.
  scene.fog = null;

  const haze = createHazeUniforms();
  const materials = createMaterials(haze);
  const sky = createSkyDome(haze);
  scene.add(sky.mesh);

  const rig = createLightRig(renderer, scene, quality, still, hasMonument);
  const post = createPostPipeline(renderer, quality);

  function apply(c: Conditions) {
    updateHazeUniforms(haze, c);
    sky.apply(c);
    rig.apply(c);
    post.setContact(1 - 0.35 * (c.air.smog ?? 0.18) - 0.4 * (c.air.fog ?? 0));
  }

  function setCameraContext(target: T.Vector3, isStreet: boolean, time = 0) {
    haze.uHazeTargetPos.value.copy(target);
    haze.uHazeIsStreet.value = isStreet ? 1 : 0;
    haze.uHazeTime.value = time;
    sky.follow(target);
  }

  function stepDown(next: Quality) {
    const profile = QUALITY_PROFILES[next];
    renderer.setPixelRatio(Math.min(profile.maxDpr, window.devicePixelRatio || 1));
    post.setEnabled(profile.post);
  }

  function resize(w: number, h: number) {
    post.resize(w, h);
  }

  function render(s: T.Scene, camera: T.PerspectiveCamera) {
    post.render(s, camera);
  }

  function dispose() {
    scene.remove(sky.mesh);
    sky.dispose();
    rig.dispose();
    post.dispose();
  }

  return {
    haze,
    materials,
    apply,
    resize,
    render,
    setMonument: rig.setMonument,
    setCameraContext,
    stepDown,
    dispose,
  };
}
