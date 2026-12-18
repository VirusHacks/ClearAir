"use client";

import { useEffect, useMemo } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { FullScreenQuad } from "three/examples/jsm/postprocessing/Pass.js";
import { MAX_PARTICLES } from "@/lib/design/tokens";
import { headingAt, type Track } from "@/lib/journey/path";
import { winterAir } from "@/lib/journey/winter";
import { useAirView, usePageVisible, useReducedMotion } from "../geo/air";
import { useJourney } from "@/store/journey";
import { rand } from "../geo/geo";
import { cameraState } from "../geo/camera-state";
import type { Halos } from "./halos";
import { shared } from "../geo/shaders";
import { dustVertex, dustFragment, winterFragment } from "./winterShaders";

function createPass(track: Track) {
  // A fixed light direction for the whole trip. Compose the sunrise just off
  // the starting bearing so it shifts naturally across the glass at turns.
  const [x, z] = headingAt(track, 0, 0.7);
  const sun = new THREE.Vector3(x - 0.13 * z, 0.178, z + 0.13 * x).normalize();
  const buffer = new THREE.WebGLRenderTarget(1, 1, {
    depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedIntType),
    samples: 2,
  });
  const uniforms = {
    colour: { value: buffer.texture },
    depthMap: { value: buffer.depthTexture },
    pixel: { value: new THREE.Vector2() },
    unproject: { value: new THREE.Matrix4() },
    world: { value: new THREE.Matrix4() },
    sun: { value: sun },
    ground: { value: 0 },
    haze: { value: 0 },
    mist: { value: 0 },
    scale: { value: 1 },
    time: { value: 0 },
    unknown: { value: 0 },
  };
  const film = new THREE.ShaderMaterial({
    uniforms,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    vertexShader: `varying vec2 tex;void main(){tex=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader: winterFragment,
  });
  const quad = new FullScreenQuad(film);
  const geometry = new THREE.BufferGeometry();
  const p = new Float32Array(MAX_PARTICLES * 3);
  for (let i = 0; i < p.length; i++) p[i] = rand(i + 0.452) * 5;
  geometry.setAttribute("position", new THREE.BufferAttribute(p, 3));
  const dust = new THREE.ShaderMaterial({
    transparent: true,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    uniforms: { ...uniforms, strength: uniforms.haze, density: uniforms.mist, resolution: { value: 1 } },
    vertexShader: dustVertex,
    fragmentShader: dustFragment,
  });
  const motes = new THREE.Points(geometry, dust);
  motes.frustumCulled = false;
  const light = new THREE.DirectionalLight("#ffd197", 3.4);
  light.castShadow = true;
  light.shadow.mapSize.set(1536, 1536);
  light.shadow.bias = -0.00018;
  light.shadow.normalBias = 0.008;
  const sky = new THREE.HemisphereLight("#b8d7fa", "#756468", 1.65);
  return {
    buffer,
    quad,
    uniforms,
    motes,
    geometry,
    dust,
    light,
    sky,
    sun,
    size: new THREE.Vector2(),
    initialized: false,
    dispose() {
      buffer.dispose();
      quad.dispose();
      film.dispose();
      dust.dispose();
      geometry.dispose();
      light.dispose();
    },
  };
}

export function StreetAir({ track, halos }: { track: Track; halos: Halos }) {
  const invalidate = useThree((s) => s.invalidate);
  const view = useAirView(),
    reduce = useReducedMotion(),
    visible = usePageVisible();
  const sample = useJourney((s) => s.sample);
  const winter = useJourney((s) => s.winter);
  const layer = useJourney((s) => s.layer);
  const pm = (sample < 0 ? view?.pm25 : view?.samples[sample]?.pm25) ?? null;
  const { haze, mist, unknown, particles } = winterAir(pm, view?.visibilityM ?? null, winter, layer);
  const pass = useMemo(() => createPass(track), [track]);
  useEffect(() => () => pass.dispose(), [pass]);
  useEffect(() => {
    invalidate();
  }, [haze, mist, unknown, particles, visible, reduce, invalidate]);

  // Render opaque depth once, then integrate atmosphere and depth-test the
  // airborne motes against it. The rest of the city keeps its normal renderer.
  useFrame(({ gl, scene, camera }, dt) => {
    if (!visible || document.hidden) return;
    const { buffer, quad, uniforms: u, motes, geometry, dust, light, sky, sun, size } = pass;
    const k = reduce || !pass.initialized ? 1 : 1 - Math.exp(-Math.min(dt, 0.08) * 4.8);
    pass.initialized = true;
    u.mist.value += (mist - u.mist.value) * k;
    u.haze.value += (haze - u.haze.value) * k;
    u.unknown.value = Number(unknown);
    u.scale.value = Math.max(1, cameraState.distance / 32);
    u.ground.value = cameraState.target.y;
    if (!reduce) u.time.value += Math.min(dt, 0.06);
    const wet = Math.min(1, u.mist.value * 3.33);
    light.intensity = 4.4 - 1.6 * wet - 0.68 * u.haze.value;
    sky.intensity = 1.48 + 0.55 * wet;
    light.target.position.copy(cameraState.target);
    light.position.copy(light.target.position).addScaledVector(sun, 85);
    const shadow = light.shadow.camera;
    const extent = Math.max(8, Math.min(75, cameraState.distance * 1.2));
    if (shadow.right !== extent) {
      shadow.left = shadow.bottom = -extent;
      shadow.right = shadow.top = extent;
      shadow.near = 1;
      shadow.far = 180;
      shadow.updateProjectionMatrix();
    }
    shared.uSunDir.value.copy(sun);
    shared.uSunColor.value.copy(light.color);
    shared.uDusk.value = 0.33;
    shared.uNight.value = 0.11;
    gl.getDrawingBufferSize(size);
    buffer.setSize(size.x, size.y);
    u.pixel.value.set(1 / size.x, 1 / size.y);
    u.unproject.value.copy(camera.projectionMatrixInverse);
    dust.uniforms.resolution.value = size.y;
    const target = gl.getRenderTarget();
    const clear = gl.autoClear;
    try {
      gl.setRenderTarget(buffer);
      gl.render(scene, camera);
      u.world.value.copy(camera.matrixWorld);
      gl.setRenderTarget(target);
      quad.render(gl);
      gl.autoClear = false;
      const lamps = halos.material.uniforms;
      lamps.depthMap.value = buffer.depthTexture;
      lamps.mist.value = u.mist.value;
      lamps.haze.value = u.haze.value;
      lamps.resolution.value = size.y;
      gl.render(halos.mesh, camera);
      if (particles && cameraState.distance < 35) {
        geometry.setDrawRange(0, particles);
        gl.render(motes, camera);
      }
    } finally {
      gl.autoClear = clear;
      gl.setRenderTarget(target);
    }
    if (!reduce) invalidate();
  }, 1);
  return (
    <>
      <primitive object={pass.sky} />
      <primitive object={pass.light} />
      <primitive object={pass.light.target} />
    </>
  );
}
