import * as THREE from "three";

// One depth-aware sprite batch for the bulbs on the moving cars and roadside lamps.
export function createHalos() {
  const geometry = new THREE.BufferGeometry();
  const positions = new THREE.BufferAttribute(new Float32Array(384 * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const kinds = new THREE.BufferAttribute(new Float32Array(384), 1).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute("position", positions);
  geometry.setAttribute("kind", kinds);
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    blending: THREE.AdditiveBlending,
    uniforms: { depthMap: { value: null }, resolution: { value: 1 }, mist: { value: 0 }, haze: { value: 0 } },
    vertexShader: `
      attribute float kind;
      uniform sampler2D depthMap;
      uniform float mist, haze, resolution;
      varying vec3 tint;
      varying float power, wet;
      void main(){
        vec4 eye=modelViewMatrix*vec4(position,1.);
        vec4 clip=projectionMatrix*eye;
        gl_Position=clip;
        float z=max(.01,-eye.z);
        vec2 uv=clip.xy/clip.w*.5+.5;
        // Reject hidden bulbs before expanding the halo into the surrounding air.
        float depth=texture2D(depthMap,uv).r;
        vec4 test=projectionMatrix*vec4(eye.xy,eye.z+.036,1.);
        wet=clamp(mist*3.+haze*.22,0.,1.);
        bool lamp=kind>1.5;
        gl_PointSize=clamp(resolution*(lamp?.42:.17)*(.62+wet*.8)/z,4.,140.);
        tint=lamp?vec3(1.,.59,.24):kind>.5?vec3(1.,.90,.69):vec3(1.,.055,.008);
        power=step(test.z/test.w*.5+.5,depth)*exp(-z*(.058+mist*.34+haze*.046))*smoothstep(.13,.38,z);
        power*=lamp?.84:.87;
      }`,
    fragmentShader: `
      varying vec3 tint;
      varying float power, wet;
      void main(){
        vec2 p=gl_PointCoord-.5;
        float r=length(p)*2.;
        float core=exp(-r*r*320.);
        float ring=exp(-r*r*8.)*(.12+.21*wet);
        float flare=exp(-abs(p.y)*97.-abs(p.x)*8.)*.39;
        gl_FragColor=vec4(tint,power*(core+ring+flare));
      }`,
  });
  const mesh = new THREE.Points(geometry, material);
  mesh.frustumCulled = false;
  const position = new THREE.Vector3(),
    matrix = new THREE.Matrix4();
  let count = 0;
  return {
    mesh,
    material,
    reset() {
      count = 0;
    },
    add(source: THREE.InstancedMesh, i: number, kind: 0 | 1 | 2, bus = false) {
      source.getMatrixAt(i, matrix);
      const lamp = kind === 2;
      for (let side = -1; side <= 1; side += 2) {
        if (count >= positions.count) return;
        if (lamp) position.set(-0.186, 0.7, 0);
        else position.set(side * (bus ? 0.085 : 0.062), 0.082, (kind === 1 ? -1 : 1) * (bus ? 0.478 : 0.218));
        position.applyMatrix4(matrix);
        positions.setXYZ(count, position.x, position.y, position.z);
        kinds.setX(count++, kind);
        if (lamp) break;
      }
    },
    finish() {
      positions.needsUpdate = kinds.needsUpdate = true;
      geometry.setDrawRange(0, count);
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}
export type Halos = ReturnType<typeof createHalos>;
