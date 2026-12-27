import * as T from "three";
import { AIR_GLSL, type HazeUniforms } from "./haze";
import { PALETTE } from "./palette";
import type { Conditions } from "./types";

/**
 * Sky dome rendered inside the 3D scene so it replaces the CSS gradient behind
 * the canvas and shares the same tone mapping and haze horizon as the city.
 */
export function createSkyDome(haze: HazeUniforms) {
  const uniforms = {
    uZenith: { value: new T.Color(PALETTE.atmosphere.dayZenith) },
    uHorizon: { value: new T.Color(PALETTE.atmosphere.dayHorizon) },
    uHazeSmogColor: haze.uHazeSmogColor,
    uHazeFogColor: haze.uHazeFogColor,
    uHazeSunDir: haze.uHazeSunDir,
    uHazeSunGlow: haze.uHazeSunGlow,
    uSmog: { value: 0.18 },
    uFog: { value: 0 },
    uNight: { value: 0 },
    uDisc: { value: new T.Color(0, 0, 0) },
  };

  // LOOK: sky dome gradient, winter sun glow, and horizon smog/fog shader
  const material = new T.ShaderMaterial({
    uniforms,
    side: T.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      varying vec3 vWorldDir;
      uniform vec3 uZenith;
      uniform vec3 uHorizon;
      uniform vec3 uHazeSmogColor;
      uniform vec3 uHazeFogColor;
      uniform float uSmog;
      uniform float uFog;
      uniform float uNight;
      uniform vec3 uDisc;
      ${AIR_GLSL}

      void main() {
        vec3 dir = normalize(vWorldDir);
        float h = clamp(dir.y, 0.0, 1.0);
        vec3 col = mix(uHorizon, uZenith, pow(h, 0.55));

        // The lower the line of sight, the more smog it crosses
        float smogAmt = 1.0 - exp(-(0.012 + uSmog * 0.42) / (h + 0.03));
        float fogAmt = 1.0 - exp(-uFog * 0.75 / (h + 0.06));
        col = mix(col, caAirColor(uHazeSmogColor, dir), smogAmt);

        // Pale sun disc (or moon) seen through the smog
        float d = dot(dir, uHazeSunDir);
        col += uDisc * smoothstep(0.99962, 0.99982, d);
        col += uDisc * 0.12 * pow(max(d, 0.0), 420.0);
        col = mix(col, uHazeFogColor, fogAmt * 0.97);

        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });

  const mesh = new T.Mesh(new T.SphereGeometry(920, 24, 16), material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;

  function apply(c: Conditions) {
    const smog = c.air.smog ?? 0.18;
    const fog = c.air.fog ?? 0;
    const A = PALETTE.atmosphere;
    uniforms.uZenith.value.set(c.night ? A.nightZenith : A.dayZenith);
    uniforms.uHorizon.value.set(c.night ? A.nightHorizon : A.dayHorizon);
    uniforms.uSmog.value = smog;
    uniforms.uFog.value = fog;
    // LOOK: disc is near white in clean air and a dull orange in heavy smog
    uniforms.uDisc.value
      .set(c.night ? A.moonGlow : A.sunDiscClean)
      .lerp(new T.Color(c.night ? A.moonGlow : A.sunDiscSmog), smog)
      .multiplyScalar(c.weather === "clear" ? (c.night ? 0.7 : 1.8 - smog * 1.1) * (1 - fog * 0.85) : 0);
    uniforms.uNight.value = c.night ? 1 : 0;
  }

  function follow(target: T.Vector3) {
    mesh.position.set(target.x, 0, target.z);
  }

  function dispose() {
    mesh.geometry.dispose();
    material.dispose();
  }

  return { mesh, apply, follow, dispose };
}
