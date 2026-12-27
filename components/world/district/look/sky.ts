import * as T from "three";
import { PALETTE } from "./palette";
import type { Conditions } from "./types";

/**
 * Sky dome rendered inside the 3D scene so it replaces the CSS gradient behind
 * the canvas and shares the same tone mapping and haze horizon as the city.
 */
export function createSkyDome() {
  const uniforms = {
    uZenith: { value: new T.Color(PALETTE.atmosphere.dayZenith) },
    uHorizon: { value: new T.Color(PALETTE.atmosphere.dayHorizon) },
    uSmogColor: { value: new T.Color(PALETTE.atmosphere.smogDay) },
    uFogColor: { value: new T.Color(PALETTE.atmosphere.fogDay) },
    uSmog: { value: 0.18 },
    uFog: { value: 0 },
    uSunDir: { value: new T.Vector3(0.75, 0.4, -0.45).normalize() },
    uNight: { value: 0 },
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
      uniform vec3 uSmogColor;
      uniform vec3 uFogColor;
      uniform float uSmog;
      uniform float uFog;
      uniform vec3 uSunDir;
      uniform float uNight;

      void main() {
        vec3 dir = normalize(vWorldDir);
        float h = clamp(dir.y, 0.0, 1.0);
        vec3 col = mix(uHorizon, uZenith, pow(h, 0.52));

        // Low winter sun scatter (attenuated by heavy smog/fog)
        float sunDot = max(0.0, dot(dir, normalize(uSunDir)));
        float sunHalo = pow(sunDot, 12.0) * 0.24 * (1.0 - uNight) * (1.0 - uFog * 0.7);
        col += vec3(1.0, 0.9, 0.76) * sunHalo;

        // Horizon smog band + white fog wash
        float band = pow(1.0 - h, 2.2);
        col = mix(col, uSmogColor, clamp(band * (0.28 + uSmog * 0.68) + uSmog * 0.22, 0.0, 0.94));
        col = mix(col, uFogColor, clamp(uFog * (0.45 + band * 0.5), 0.0, 0.92));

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
    const hasSmog = c.air.smog !== null;
    const smog = hasSmog ? c.air.smog! : 0.18;
    const fog = c.air.fog ?? 0;
    uniforms.uZenith.value.set(c.night ? PALETTE.atmosphere.nightZenith : PALETTE.atmosphere.dayZenith);
    uniforms.uHorizon.value.set(c.night ? PALETTE.atmosphere.nightHorizon : PALETTE.atmosphere.dayHorizon);
    uniforms.uSmogColor.value.set(
      !hasSmog
        ? c.night
          ? PALETTE.atmosphere.neutralHazeNight
          : PALETTE.atmosphere.neutralHazeDay
        : c.night
          ? PALETTE.atmosphere.smogNight
          : PALETTE.atmosphere.smogDay,
    );
    uniforms.uFogColor.value.set(
      c.weather === "snow"
        ? c.night
          ? PALETTE.atmosphere.snowFogNight
          : PALETTE.atmosphere.snowFogDay
        : c.night
          ? PALETTE.atmosphere.fogNight
          : PALETTE.atmosphere.fogDay,
    );
    uniforms.uSmog.value = smog;
    uniforms.uFog.value = fog;
    uniforms.uNight.value = c.night ? 1 : 0;
    uniforms.uSunDir.value.set(c.night ? -130 : 128, c.night ? 70 : 68, -78).normalize();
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
