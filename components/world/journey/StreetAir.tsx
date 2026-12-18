"use client";

import { useLayoutEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { hazeDensity, MAX_PARTICLES, particleCount, FOG_COLOR, SMOG_COLOR } from "@/lib/design/tokens";
import { useAirView, usePageVisible, useReducedMotion } from "../geo/air";
import { useJourney } from "@/store/journey";
import { rand } from "../geo/geo";
import { cameraState } from "../geo/camera-state";

const skyVertex = `
  varying vec3 ray;
  void main() {
    ray = position;
    vec4 p = projectionMatrix * vec4(mat3(viewMatrix)*position, 1.);
    gl_Position = p.xyww;
  }`;
const skyFragment = `
  uniform vec3 horizon;
  uniform float haze;
  uniform vec3 sun;
  varying vec3 ray;
  void main(){
    vec3 d=normalize(ray);
    float h=clamp(d.y,0.,1.);
    float u=max(0.,dot(d,sun));
    vec3 blue=mix(vec3(.17,.37,.63),horizon,min(1.,haze*1.1));
    float veil=.025*sin(d.x*15.+d.z*9.)*sin(d.y*25.+sin(d.x*35.));
    blue+=veil*(1.-haze);
    vec3 col=mix(horizon,blue,pow(h,.58));
    col+=vec3(1.,.78,.49)*(pow(u,9.)*.18+pow(u,180.)*.44+smoothstep(.9997,.9999,u)*1.9)*(1.-.78*haze);
    gl_FragColor=vec4(col,1.);
    #include <colorspace_fragment>
  }`;

export function StreetAir() {
  const { scene, invalidate } = useThree();
  const skyMaterial = useRef<THREE.ShaderMaterial>(null);
  const moteMaterial = useRef<THREE.ShaderMaterial>(null);
  const view = useAirView(),
    reduce = useReducedMotion(),
    visible = usePageVisible();
  const sample = useJourney((s) => s.sample);
  const pm = (sample < 0 ? view?.pm25 : view?.samples[sample]?.pm25) ?? null;
  const unknown = pm === null;
  const h = hazeDensity(pm);
  const visibility = view?.visibilityM;
  // Keep forecast visibility independent from the PM-based visual scale.
  const mist = visibility == null ? 0 : Math.max(0, Math.min(0.34, 19.8 / Math.max(1, visibility) - 0.004));
  const count = particleCount(pm);
  const sky = useMemo(
    () => ({
      horizon: { value: new THREE.Color("#e2e8ec") },
      haze: { value: 0 },
      sun: { value: new THREE.Vector3(0.42, 0.82, 0.38).normalize() },
    }),
    [],
  );
  const fog = useMemo(() => new THREE.FogExp2("#e2e8ec", 0.004), []);
  const target = useMemo(
    () =>
      new THREE.Color(unknown ? "#b6bbc0" : "#e2e8ec")
        .lerp(new THREE.Color(SMOG_COLOR).lerp(new THREE.Color("#e4ceae"), 0.38), h)
        .lerp(new THREE.Color(FOG_COLOR).lerp(new THREE.Color("white"), 0.44), mist / (mist + 0.04)),
    [h, mist, unknown],
  );
  const particles = useMemo(() => {
    const g = new THREE.BufferGeometry();
    const p = new Float32Array(MAX_PARTICLES * 3);
    for (let i = 0; i < p.length; i++) p[i] = rand(i + 0.452) * 5;
    g.setAttribute("position", new THREE.BufferAttribute(p, 3));
    return g;
  }, []);
  const uniforms = useMemo(() => ({ time: { value: 0 }, strength: { value: 0 } }), []);
  useLayoutEffect(() => {
    const old = scene.fog;
    scene.fog = fog;
    return () => {
      scene.fog = old;
    };
  }, [scene, fog]);
  useLayoutEffect(() => {
    particles.setDrawRange(0, count);
    invalidate();
  }, [particles, count, invalidate, reduce, visible]);
  useFrame((_, dt) => {
    const k = reduce ? 1 : 1 - Math.exp(-Math.min(0.08, dt) * 5);
    const strength = unknown ? 1 : Math.min(1, h + mist * 3);
    const density = Math.hypot(0.003 + h * h * 0.078, mist) / Math.max(1, cameraState.distance / 45);
    fog.color.lerp(target, k);
    fog.density += (density - fog.density) * k;
    const sky = skyMaterial.current!.uniforms;
    const uniforms = moteMaterial.current!.uniforms;
    sky.horizon.value.copy(fog.color);
    sky.haze.value += (strength - sky.haze.value) * k;
    uniforms.strength.value += (h - uniforms.strength.value) * k;
    if (!reduce && visible && !document.hidden) {
      uniforms.time.value += Math.min(0.06, dt);
      if (count || Math.abs(fog.density - density) > 0.00001 || Math.abs(strength - sky.haze.value) > 0.001) invalidate();
    }
  });
  return (
    <>
      <mesh frustumCulled={false} renderOrder={-10}>
        <sphereGeometry args={[1, 32, 16]} />
        <shaderMaterial
          ref={skyMaterial}
          uniforms={sky}
          side={THREE.BackSide}
          depthWrite={false}
          vertexShader={skyVertex}
          fragmentShader={skyFragment}
        />
      </mesh>
      <points geometry={particles} frustumCulled={false} renderOrder={20}>
        <shaderMaterial
          ref={moteMaterial}
          transparent
          depthWrite={false}
          uniforms={uniforms}
          vertexShader={`
        uniform float time, strength;
        varying float fade;
        void main(){
          vec3 drift=vec3(.027*time,.04*sin(time*.5+position.z*11.),.006*time);
          vec3 p=mod(position+drift-cameraPosition+2.5,5.)-2.5;
          vec4 v=viewMatrix*vec4(cameraPosition+p,1.);
          gl_Position=projectionMatrix*v;
          gl_PointSize=clamp(4.5/max(.2,-v.z),1.5,8.);
          fade=(1.-smoothstep(1.,2.45,length(p)))*smoothstep(.08,.4,-v.z)*(.17+.58*strength);
        }`}
          fragmentShader={`
          varying float fade;
          void main(){
            float a=1.-smoothstep(.06,.5,length(gl_PointCoord-.5));
            gl_FragColor=vec4(.26,.19,.12,a*fade);
          }`}
        />
      </points>
    </>
  );
}
