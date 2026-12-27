import * as T from "three";
import { FullScreenQuad, Pass } from "three/examples/jsm/postprocessing/Pass.js";

// LOOK: contact shading radius (metres), strength and the distance it fades over
const RADIUS_M = 2.6;
const STRENGTH = 0.9;
const FADE_M = [90, 420] as const;

const vertexShader = `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 1.0, 1.0); }`;
const depthGlsl = `
uniform sampler2D tDepth;
uniform vec2 uTexel;
uniform mat4 uInverse;
varying vec2 vUv;
vec3 viewPos(vec2 uv) {
  vec4 p = uInverse * vec4(vec3(uv, texture2D(tDepth, uv).r) * 2.0 - 1.0, 1.0);
  return p.xyz / p.w;
}`;

/**
 * Soft contact shading where walls meet ground, under trees and vehicles.
 * It reads the depth already written by the scene pass, so it adds no scene draws.
 */
export class ContactShadePass extends Pass {
  private readonly aoTarget = new T.WebGLRenderTarget(1, 1, { depthBuffer: false });
  private readonly ao = new T.ShaderMaterial({
    uniforms: {
      tDepth: { value: null },
      uTexel: { value: new T.Vector2() },
      uInverse: { value: new T.Matrix4() },
      uScale: { value: 1 },
    },
    vertexShader,
    fragmentShader: `${depthGlsl}
uniform float uScale;
void main() {
  if (texture2D(tDepth, vUv).r >= 0.99999) { gl_FragColor = vec4(1.0); return; }
  vec3 p = viewPos(vUv);
  // Pick the nearer neighbour on each axis so normals stay clean at edges
  vec3 r = viewPos(vUv + vec2(uTexel.x, 0.0)) - p, l = p - viewPos(vUv - vec2(uTexel.x, 0.0));
  vec3 t = viewPos(vUv + vec2(0.0, uTexel.y)) - p, b = p - viewPos(vUv - vec2(0.0, uTexel.y));
  vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(t.z) < abs(b.z) ? t : b));
  float radiusPx = clamp(uScale * ${RADIUS_M.toFixed(2)} / -p.z, 3.0, 90.0);
  // 16 rotations in a 4x4 tile, which the 4x4 blur below averages out exactly
  vec2 cell = mod(floor(gl_FragCoord.xy), 4.0);
  float spin = 6.2832 * fract((cell.x + cell.y * 4.0) * 0.4375 + cell.y * 0.0625);
  float sum = 0.0;
  for (int i = 0; i < 14; i++) {
    float k = (float(i) + 0.5) / 14.0;
    float a = spin + float(i) * 2.39996;
    vec3 v = viewPos(vUv + vec2(cos(a), sin(a)) * k * radiusPx * uTexel) - p;
    float d = length(v);
    sum += max(0.0, dot(n, v) / (d + 0.02) - 0.14) * smoothstep(${(RADIUS_M * 1.6).toFixed(2)}, 0.0, d);
  }
  float shade = 1.0 - clamp(sum / 14.0 * 2.6, 0.0, 1.0) * ${STRENGTH};
  gl_FragColor = vec4(vec3(mix(shade, 1.0, smoothstep(${FADE_M[0].toFixed(1)}, ${FADE_M[1].toFixed(1)}, -p.z))), 1.0);
}`,
  });
  private readonly blend = new T.ShaderMaterial({
    uniforms: {
      tColor: { value: null },
      tAo: { value: this.aoTarget.texture },
      tDepth: { value: null },
      uTexel: { value: new T.Vector2() },
      uInverse: { value: new T.Matrix4() },
      uAmount: { value: 1 },
    },
    vertexShader,
    fragmentShader: `${depthGlsl}
uniform sampler2D tColor;
uniform sampler2D tAo;
uniform float uAmount;
void main() {
  float z = viewPos(vUv).z, sum = 0.0, weight = 0.0;
  for (int x = -2; x <= 1; x++) for (int y = -2; y <= 1; y++) {
    vec2 uv = vUv + (vec2(x, y) + 0.5) * uTexel;
    float w = 1.0 / (0.15 + abs(viewPos(uv).z - z));
    sum += texture2D(tAo, uv).r * w;
    weight += w;
  }
  vec4 c = texture2D(tColor, vUv);
  gl_FragColor = vec4(c.rgb * mix(1.0, sum / weight, uAmount), c.a);
}`,
  });
  private readonly quad = new FullScreenQuad();

  constructor(private camera: T.PerspectiveCamera) {
    super();
  }

  setCamera(camera: T.PerspectiveCamera) {
    this.camera = camera;
  }

  /** Haze hides contact shading, so it weakens as the air thickens. */
  setAmount(amount: number) {
    this.blend.uniforms.uAmount.value = amount;
  }

  override setSize(width: number, height: number) {
    this.aoTarget.setSize(width, height);
    for (const m of [this.ao, this.blend]) m.uniforms.uTexel.value.set(1 / width, 1 / height);
    this.ao.uniforms.uScale.value = height;
  }

  override render(renderer: T.WebGLRenderer, writeBuffer: T.WebGLRenderTarget, readBuffer: T.WebGLRenderTarget) {
    for (const m of [this.ao, this.blend]) {
      m.uniforms.tDepth.value = readBuffer.depthTexture;
      m.uniforms.uInverse.value.copy(this.camera.projectionMatrixInverse);
    }
    this.blend.uniforms.tColor.value = readBuffer.texture;
    this.quad.material = this.ao;
    renderer.setRenderTarget(this.aoTarget);
    this.quad.render(renderer);
    this.quad.material = this.blend;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.quad.render(renderer);
  }

  override dispose() {
    this.aoTarget.dispose();
    this.ao.dispose();
    this.blend.dispose();
    this.quad.dispose();
  }
}
