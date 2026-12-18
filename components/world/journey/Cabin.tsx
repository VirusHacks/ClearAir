"use client";

import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { TripMode } from "@/lib/plan/config";
import { useJourney } from "@/store/journey";

/** A camera-relative foreground at arm's length. Hide it in the external views. */
export function Cabin({ mode }: { mode: TripMode }) {
  const rig = useRef<THREE.Group>(null);
  useFrame(({ camera }) => {
    const g = rig.current;
    if (!g) return;
    const lens = camera as THREE.PerspectiveCamera;
    g.visible = useJourney.getState().view === "street" && lens.fov > (lens.aspect < 0.8 ? 83 : 64);
    g.position.copy(camera.position);
    g.quaternion.copy(camera.quaternion);
    const half = Math.tan((lens.fov * Math.PI) / 360);
    g.scale.set(0.1 * half * lens.aspect, 0.1 * half, 0.1);
  });
  if (mode === "walk" || mode === "metro") return null;
  const auto = mode === "auto",
    bike = mode === "twowheeler",
    bus = mode === "bus";
  const trim = auto ? "#463934" : "#24272a";
  return (
    <group ref={rig}>
      {!bike && (
        <>
          {[-1, 1].map((side) => (
            <group key={side}>
              <mesh position={[side * 0.91, 0.07, -0.97]} rotation={[0, 0, side * 0.16]}>
                <boxGeometry args={[auto ? 0.052 : 0.13, 2, 0.058]} />
                <meshStandardMaterial color={trim} roughness={0.66} fog={false} />
              </mesh>
              <mesh position={[side * 0.827, 0.07, -0.96]} rotation={[0, 0, side * 0.16]}>
                <boxGeometry args={[0.018, 2, 0.035]} />
                <meshBasicMaterial color="#101316" fog={false} />
              </mesh>
            </group>
          ))}
          <mesh position={[0, 0.865, -1.02]} rotation={[0.16, 0, 0]}>
            <boxGeometry args={[2.4, 0.32, 0.19]} />
            <meshStandardMaterial color={auto ? "#574a30" : trim} fog={false} />
          </mesh>
          <mesh position={[0, -0.74, -0.98]} rotation={[0.11, 0, 0]}>
            <boxGeometry args={[2.4, 0.57, 0.36]} />
            <meshStandardMaterial color={trim} fog={false} />
          </mesh>
          {!auto && (
            <mesh position={[0, 0, -1.04]}>
              <planeGeometry args={[2.2, 2.2]} />
              <shaderMaterial
                transparent
                depthWrite={false}
                vertexShader={`
          varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`}
                fragmentShader={`varying vec2 v;
          void main(){
            float streak=1.-smoothstep(.0,.05,abs(v.x+.4*v.y-.5));
            gl_FragColor=vec4(.68,.81,.9,.035+streak*.046+smoothstep(.61,.86,v.y)*.14);
          }`}
              />
            </mesh>
          )}
          {!bus && (
            <mesh position={[-0.12, -0.435, -0.91]} rotation={[0, 0, -0.042]}>
              <boxGeometry args={[1.03, 0.013, 0.02]} />
              <meshBasicMaterial color="#222427" fog={false} />
            </mesh>
          )}
        </>
      )}
      {mode === "car" && (
        <mesh position={[0.16, -0.61, -0.72]} rotation={[-0.22, 0, 0]} scale={[1.27, 0.75, 1]}>
          <torusGeometry args={[0.385, 0.033, 12, 64]} />
          <meshStandardMaterial color="#17191c" roughness={0.68} fog={false} />
        </mesh>
      )}
      {bike && (
        <>
          <mesh position={[0, -0.5, -0.77]} rotation={[0.2, 0, 0]}>
            <boxGeometry args={[1.6, 0.045, 0.055]} />
            <meshStandardMaterial color={trim} fog={false} />
          </mesh>
          {[-1, 1].map((side) => (
            <group key={side}>
              <mesh position={[side * 0.53, -0.36, -0.75]} rotation={[0, 0, -side * 0.55]}>
                <cylinderGeometry args={[0.014, 0.014, 0.34, 8]} />
                <meshStandardMaterial color="#32373c" fog={false} />
              </mesh>
              <mesh position={[side * 0.63, -0.208, -0.74]} scale={[1, 0.52, 0.24]}>
                <sphereGeometry args={[0.13, 24, 12]} />
                <meshStandardMaterial color="#41474c" fog={false} />
              </mesh>
            </group>
          ))}
        </>
      )}
    </group>
  );
}
