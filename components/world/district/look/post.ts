import * as T from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { ContactShadePass } from "./occlusion";
import { QUALITY_PROFILES } from "./quality";
import type { Quality } from "./types";

/**
 * Post-processing pipeline for `high` quality only: half-float multisampled
 * render target + RenderPass + contact shading + OutputPass so ACESFilmicToneMapping matches
 * `medium` and `low` direct rendering.
 */
export function createPostPipeline(renderer: T.WebGLRenderer, quality: Quality) {
  const profile = QUALITY_PROFILES[quality];
  let enabled = profile.post;
  let composer: EffectComposer | null = null;
  let renderPass: RenderPass | null = null;
  let contactPass: ContactShadePass | null = null;
  let contactAmount = 1;
  let outputPass: OutputPass | null = null;
  let target: T.WebGLRenderTarget | null = null;
  let width = 1;
  let height = 1;

  function ensureComposer(scene: T.Scene, camera: T.PerspectiveCamera) {
    if (!enabled) return null;
    if (!composer) {
      // LOOK: half-float MSAA render target for high-quality output pipeline
      target = new T.WebGLRenderTarget(Math.max(1, width), Math.max(1, height), {
        type: T.HalfFloatType,
        samples: profile.msaaSamples,
        depthTexture: new T.DepthTexture(Math.max(1, width), Math.max(1, height), T.UnsignedIntType),
      });
      composer = new EffectComposer(renderer, target);
      renderPass = new RenderPass(scene, camera);
      contactPass = new ContactShadePass(camera);
      contactPass.setAmount(contactAmount);
      outputPass = new OutputPass();
      composer.addPass(renderPass);
      composer.addPass(contactPass);
      composer.addPass(outputPass);
      composer.setPixelRatio(renderer.getPixelRatio());
      composer.setSize(Math.max(1, width), Math.max(1, height));
    } else if (renderPass) {
      renderPass.scene = scene;
      renderPass.camera = camera;
      contactPass?.setCamera(camera);
    }
    return composer;
  }

  function resize(w: number, h: number) {
    width = Math.max(1, w);
    height = Math.max(1, h);
    if (composer) {
      composer.setPixelRatio(renderer.getPixelRatio());
      composer.setSize(width, height);
    }
  }

  function render(scene: T.Scene, camera: T.PerspectiveCamera) {
    renderer.info.autoReset = false;
    renderer.info.reset();
    const active = ensureComposer(scene, camera);
    if (active) active.render();
    else renderer.render(scene, camera);
  }

  function setContact(amount: number) {
    contactAmount = amount;
    contactPass?.setAmount(amount);
  }

  function setEnabled(next: boolean) {
    if (enabled === next) return;
    enabled = next;
    if (!enabled) dispose();
  }

  function dispose() {
    composer?.dispose();
    contactPass?.dispose();
    outputPass?.dispose();
    target?.dispose();
    composer = null;
    renderPass = null;
    contactPass = null;
    outputPass = null;
    target = null;
  }

  return { resize, render, setContact, setEnabled, dispose };
}
