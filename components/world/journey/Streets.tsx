"use client";

import { useEffect, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { trackAt, type Track } from "@/lib/journey/path";
import { useJourney } from "@/store/journey";
import type { Halos } from "./halos";
import { groundY, rand } from "../geo/geo";
import type { GeoAssets } from "../geo/assets";

// Metres converted to map units once. Bake small details into a single draw per model.
function model(kind: "tree" | "lamp" | "car" | "bus", variant = 0) {
  const parts: THREE.BufferGeometry[] = [];
  function add(
    shape: THREE.BufferGeometry,
    color: string,
    x: number,
    y: number,
    z: number,
    width: number,
    height: number,
    depth: number,
    tilt = 0,
  ) {
    const g = shape.index ? shape.toNonIndexed() : shape;
    g.deleteAttribute("uv");
    g.scale(width * 0.1, height * 0.1, depth * 0.1)
      .rotateZ(tilt)
      .translate(x * 0.1, y * 0.1, z * 0.1);
    const c = new THREE.Color(color);
    const colours = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < colours.length; i += 3) c.toArray(colours, i);
    g.setAttribute("color", new THREE.BufferAttribute(colours, 3));
    parts.push(g);
  }
  const box = (c: string, x: number, y: number, z: number, w: number, h: number, d: number) =>
    add(new RoundedBoxGeometry(1, 1, 1, 1, 0.09), c, x, y, z, w, h, d);
  if (kind === "tree") {
    add(new THREE.CylinderGeometry(0.14, 0.24, 1, 7), "#695441", 0, 1.8, 0, 1, 3.6, 1);
    for (let i = 0; i < 7; i++) {
      const branch = new THREE.CylinderGeometry(0.045, 0.12, 3.3, 6);
      const angle = i * 2.4 + variant;
      branch.rotateZ(-0.64).rotateY(-angle);
      add(branch, "#635039", 0.95 * Math.cos(angle), 3.42 + 0.38 * rand(angle), 0.95 * Math.sin(angle), 1, 1, 1);
    }
    for (let i = 0; i < 14; i++) {
      const angle = i * 2.4 + variant,
        r = i === 0 ? 0 : 1.4 + rand(i + variant) * 1.3;
      const x = r * Math.cos(angle),
        z = r * Math.sin(angle);
      const y = i === 0 ? 6.8 : 4.3 + rand(i + 5.1) * 2.2;
      const g = new THREE.IcosahedronGeometry(1, 1);
      const v = g.attributes.position;
      for (let k = 0; k < v.count; k++) {
        const a = 1 + Math.sin(v.getX(k) * 28 + v.getZ(k) * 19 + v.getY(k) * 4 + i) * 0.17;
        v.setXYZ(k, v.getX(k) * a, v.getY(k) * a, v.getZ(k) * a);
      }
      g.computeVertexNormals();
      add(g, ["#73824c", "#849161", "#4c6644", "#929750", "#56714a"][(i + variant) % 5], x, y, z, 1.9, 1.55, 1.85);
    }
  } else if (kind === "lamp") {
    add(new THREE.CylinderGeometry(0.05, 0.11, 1, 8), "#505451", 0, 3.35, 0, 1, 6.7, 1);
    box("#656765", 0, 0.35, 0, 0.3, 0.7, 0.3);
    add(new THREE.BoxGeometry(), "#646563", -0.8, 6.92, 0, 1.75, 0.08, 0.09, -0.29);
    box("#323735", -1.86, 7.16, 0, 0.83, 0.14, 0.32);
    box("#fff5d8", -1.86, 7.08, 0, 0.68, 0.045, 0.29);
  } else {
    const bus = kind === "bus";
    const paint = bus ? "#a14d35" : ["#f1f0e9", "#8e989b", "#474f59", "#c2bfb5"][variant % 4];
    const w = bus ? 2.35 : 1.72,
      l = bus ? 9.4 : 4.2;
    box(paint, 0, 0.72, 0, w, 0.88, l);
    box("#181b1c", 0, 0.055, 0, w * 1.05, 0.045, l * 1.05);
    box("#242424", 0, 0.52, -l * 0.503, w * 0.61, 0.23, 0.04);
    box("#888b8c", 0, 0.78, l * 0.507, w * 0.8, 0.035, 0.04);
    for (const side of [-1, 1]) {
      box("#32383b", side * (w / 2 + 0.075), 1.24, -l * 0.25, 0.21, 0.12, 0.14);
      box("#505659", side * w * 0.5, 1.09, 0, 0.022, 0.06, l * 0.86);
    }
    const glass = new RoundedBoxGeometry(1, 1, 1, 2, 0.08);
    if (!bus) {
      const p = glass.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const k = p.getY(i) + 0.5;
        p.setXYZ(i, p.getX(i) * (1 - 0.15 * k), p.getY(i), p.getZ(i) * (1 - 0.31 * k));
      }
      glass.computeVertexNormals();
    }
    add(glass, "#3c515b", 0, bus ? 1.92 : 1.32, 0, w - 0.14, bus ? 1.68 : 0.58, bus ? l - 0.08 : 2.88);
    box(paint, 0, bus ? 2.83 : 1.63, 0, w - 0.28, 0.105, bus ? l : 2.05);
    for (const side of [-1, 1]) {
      for (const end of [-1, 1]) {
        add(
          new THREE.CylinderGeometry(1, 1, 1, 14),
          "#24272a",
          side * (w / 2 - 0.075),
          0.36,
          end * l * 0.32,
          0.36,
          0.24,
          0.36,
          Math.PI / 2,
        );
        box(end === 1 ? "#b52e21" : "#fff6d4", side * w * 0.36, 0.82, end * l * 0.501, 0.38, 0.175, 0.055);
      }
      for (let z = bus ? -4 : 0; z < (bus ? l * 0.39 : 0.1); z += 1.08)
        box(paint, side * (w / 2 - 0.05), bus ? 2 : 1.3, z, 0.08, bus ? 1.65 : 0.59, 0.075);
    }
    box("#f3dc94", 0, 0.58, l * 0.505, 0.52, 0.14, 0.05);
    box("#303332", 0, 0.36, 0, w + 0.02, 0.14, l + 0.05);
  }
  const merged = mergeGeometries(parts);
  for (const g of parts) g.dispose();
  return merged;
}

function pavement(track: Track, assets: GeoAssets) {
  const positions: number[] = [],
    uv: number[] = [],
    indices: number[] = [];
  // Asphalt, raised kerbs and footpaths. Sample relief at about 2 m intervals.
  const profile = [
    [-0.82, 0.014],
    [-0.52, 0.014],
    [-0.52, 0],
    [0.52, 0],
    [0.52, 0.014],
    [0.82, 0.014],
  ];
  const rows = Math.ceil(track.length / 0.2);
  for (let i = 0; i <= rows; i++) {
    const s = (i * track.length) / rows,
      p = trackAt(track, s);
    const a = trackAt(track, s - 0.42),
      b = trackAt(track, s + 0.42);
    const dx = b.x - a.x,
      dz = b.z - a.z,
      len = Math.hypot(dx, dz) || 1;
    for (const [offset, lift] of profile) {
      const x = p.x - (dz / len) * offset,
        z = p.z + (dx / len) * offset;
      positions.push(x, groundY(assets.terrain, x, z) + 0.135 + lift, z);
      uv.push(offset * 10, s * 10);
    }
    if (!i || trackAt(track, s - (track.length / rows) * 0.5).metro) continue;
    for (let j = 0; j < profile.length - 1; j++) {
      const n = i * profile.length + j;
      indices.push(n - 6, n, n - 5, n - 5, n, n + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  const mat = new THREE.MeshPhongMaterial({ side: THREE.DoubleSide, specular: "#baa390", shininess: 72 });
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader =
      "varying vec2 streetUV;\n" + shader.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nstreetUV=uv;");
    shader.fragmentShader =
      "varying vec2 streetUV;\n" +
      shader.fragmentShader
        .replace(
          "#include <color_fragment>",
          `
      vec2 p=streetUV;
      float x=abs(p.x);
      float aa=clamp(fwidth(p.x),.004,.2);
      float grain=fract(sin(dot(mod(floor(p*63.),251.),vec2(12.9898,78.233)))*43758.54);
      grain=mix(grain,.5,smoothstep(.015,.12,fwidth(p.y)));
      float r=(abs(x-2.35)-.83)*2.8; float tire=exp(-r*r);
      vec3 c=vec3(.086,.102,.128)*(.92-.21*tire+.24*grain);
      c*=1.-.23*smoothstep(4.,5.22,x);
      float stripe=1.-smoothstep(.055,.055+aa,min(x,abs(x-4.86)));
      if(x>.3 || mod(p.y,7.)<3.2) c=mix(c,vec3(.84,.81,.72),stripe*.9);
      if(x>=5.19) {
        vec2 tile=fract(p*vec2(1.3,1.9));
        c=vec3(.46,.398,.33)*(.88+.15*grain);
        if(min(tile.x,tile.y)<.027)c*=.68;
        if(x<5.4)c=mod(p.y,2.)<1.?vec3(.12):vec3(.72,.67,.56);
      }
      diffuseColor.rgb*=c;`,
        )
        .replace(
          "#include <specularmap_fragment>",
          `
        #include <specularmap_fragment>
        float sheen=.5+.23*sin(p.x*5.+sin(p.y*3.1))+.14*sin(p.x*16.+p.y*4.);
        specularStrength*=x<5.19 ? (.014+.036*sheen+.022*grain) : .001;
      `,
        );
  };
  const mesh = new THREE.Mesh(g, mat);
  mesh.receiveShadow = true;
  return mesh;
}

export function Streets({ track, assets, halos }: { track: Track; assets: GeoAssets; halos: Halos }) {
  const scene = useMemo(() => {
    const road = pavement(track, assets);
    const material = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    // Break up crown silhouettes and light transmission with a fine, world-anchored leaf pattern.
    const foliage = material.clone();
    foliage.flatShading = false;
    foliage.onBeforeCompile = (shader) => {
      shader.vertexShader =
        "varying vec3 leafP;\n" + shader.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nleafP=position;");
      shader.fragmentShader =
        `
        varying vec3 leafP;
        float leafNoise(vec3 p){
          p=fract(p*.1031);
          p+=dot(p,p.yzx+33.33);
          return fract((p.x+p.y)*p.z);
        }
        float crown(vec3 p) {
          vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
          vec2 o=vec2(0.,1.);
          return mix(mix(mix(leafNoise(i),leafNoise(i+o.yxx),f.x),mix(leafNoise(i+o.xyx),leafNoise(i+o.yyx),f.x),f.y),
                     mix(mix(leafNoise(i+o.xxy),leafNoise(i+o.yxy),f.x),mix(leafNoise(i+o.xyy),leafNoise(i+o.yyy),f.x),f.y),f.z);
        }
      ` +
        shader.fragmentShader
          .replace(
            "#include <color_fragment>",
            `
        #include <color_fragment>
        if(diffuseColor.g>diffuseColor.r*.91 && leafP.y>.22){
          float leaves=.38*crown(leafP*27.)+.33*crown(leafP*83.)+.29*crown(leafP*188.);
          if(leaves<.39)discard;
          diffuseColor.rgb*=.36+1.64*leaves;
        }`,
          )
          .replace(
            "#include <emissivemap_fragment>",
            `
          #include <emissivemap_fragment>
          totalEmissiveRadiance+=diffuseColor.rgb*.24;`,
          );
    };
    const props: THREE.InstancedMesh[] = [];
    const batches: { mesh: THREE.InstancedMesh; lamp: boolean; start: number; end: number }[] = [];
    const obj = new THREE.Object3D();
    function place(mesh: THREE.InstancedMesh, i: number, s: number, offset: number, scale: number, reverse = false) {
      const p = trackAt(track, s),
        a = trackAt(track, s - 0.45),
        b = trackAt(track, s + 0.45);
      const dx = b.x - a.x,
        dz = b.z - a.z,
        len = Math.hypot(dx, dz) || 1;
      const x = p.x - (offset * dz) / len,
        z = p.z + (offset * dx) / len;
      obj.position.set(x, groundY(assets.terrain, x, z) + 0.135, z);
      obj.rotation.y = Math.atan2(-dx, -dz) + (reverse ? Math.PI : 0);
      obj.scale.setScalar(p.metro ? 0 : scale);
      obj.updateMatrix();
      mesh.setMatrixAt(i, obj.matrix);
    }
    for (let k = 0; k < 4; k++) {
      const lamp = k === 3;
      const step = lamp ? 3.4 : 3.9;
      const count = Math.ceil(track.length / step);
      const geometry = model(lamp ? "lamp" : "tree", k);
      // Batch by distance so a long trip never draws the entire boulevard.
      for (let start = 0; start < count; start += 12) {
        const mesh = new THREE.InstancedMesh(geometry, lamp ? material : foliage, 24);
        let i = 0;
        for (let n = start; n < Math.min(count, start + 12); n++)
          for (const side of [-1, 1]) {
            const seed = n * 13 + k * 3 + side;
            const s = n * step + (lamp ? 0.5 : k * 1.3 + rand(seed) * 0.6);
            if (s > track.length || trackAt(track, s).metro || (!lamp && rand(seed + 2.1) < 0.26)) continue;
            place(
              mesh,
              i++,
              s,
              side * (lamp ? 0.59 : 0.95 + rand(seed + 3.5) * 0.32),
              lamp ? 1 : 0.7 + rand(seed + 4.8) * 0.63,
              side === 1,
            );
          }
        mesh.count = i;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.computeBoundingSphere();
        props.push(mesh);
        batches.push({ mesh, lamp, start: start * step, end: (start + 12) * step });
      }
    }
    const vehicles = Array.from({ length: 5 }, (_, k) => {
      const mesh = new THREE.InstancedMesh(model(k === 4 ? "bus" : "car", k), material, 8);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      return mesh;
    });
    return { road, material, foliage, props, vehicles, place, batches };
  }, [track, assets]);
  useEffect(
    () => () => {
      scene.road.material.dispose();
      scene.road.geometry.dispose();
      scene.material.dispose();
      scene.foliage.dispose();
      const models = [...scene.props, ...scene.vehicles];
      for (const geometry of new Set(models.map((m) => m.geometry))) geometry.dispose();
      for (const m of models) m.dispose();
    },
    [scene],
  );
  useFrame(() => {
    const distance = useJourney.getState().progress * track.length;
    halos.reset();
    for (const batch of scene.batches) {
      batch.mesh.visible = distance >= batch.start - 105 && distance <= batch.end + 24;
      if (batch.lamp && batch.mesh.visible) {
        for (let i = 0; i < batch.mesh.count; i++) halos.add(batch.mesh, i, 2);
      }
    }
    scene.vehicles.forEach((mesh, k) => {
      let count = 0;
      for (let i = 0; i < 8; i++) {
        const oncoming = i % 2 === 0;
        const spacing = oncoming ? 4.6 : 6.2;
        const period = spacing * 20;
        const offset = oncoming
          ? THREE.MathUtils.euclideanModulo(((i / 2) * 5 + k) * spacing + 3.8 - distance * 1.9, period) - 1
          : 2.58 + (((((i - 1) / 2) * 5 + k) * spacing + distance * 0.09) % period);
        const s = distance + offset;
        if (s < 0 || s >= track.length || trackAt(track, s).metro) continue;
        scene.place(mesh, count, s, oncoming ? 0.24 : -0.235, 1, oncoming);
        halos.add(mesh, count++, oncoming ? 1 : 0, k === 4);
      }
      mesh.count = count;
      mesh.instanceMatrix.needsUpdate = true;
    });
    halos.finish();
  });
  return (
    <group>
      <primitive object={scene.road} />
      {[...scene.props, ...scene.vehicles].map((m) => (
        <primitive key={m.uuid} object={m} />
      ))}
    </group>
  );
}
