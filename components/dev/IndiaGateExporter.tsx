"use client";

import { useCallback, useEffect, useState } from "react";
import * as T from "three";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { loadStreetPack } from "@/lib/cities/street-pack";
import { gateFocus } from "@/lib/cities/streets";
import { buildDistrict, disposeDistrict } from "@/components/world/district/scene";

function flattenInstances(source: T.Group): T.Group {
  const out = new T.Group();
  const mat4 = new T.Matrix4();
  const color = new T.Color();

  source.updateMatrixWorld(true);
  for (const child of source.children) {
    if (!child.visible) continue;
    if (child instanceof T.InstancedMesh) {
      const baseGeo = child.geometry;
      const baseMat = Array.isArray(child.material) ? child.material[0] : child.material;
      const pieces: T.BufferGeometry[] = [];
      for (let i = 0; i < child.count; i++) {
        child.getMatrixAt(i, mat4);
        const geo = baseGeo.index ? baseGeo.toNonIndexed() : baseGeo.clone();
        geo.applyMatrix4(mat4);
        // Strip unused attributes so mergeGeometries always succeeds cleanly
        for (const attr of Object.keys(geo.attributes)) {
          if (attr !== "position" && attr !== "normal" && attr !== "uv" && attr !== "color") geo.deleteAttribute(attr);
        }
        if (child.instanceColor) {
          child.getColorAt(i, color);
        } else if (baseMat && "color" in baseMat && baseMat.color instanceof T.Color) {
          color.copy(baseMat.color);
        } else {
          color.setRGB(1, 1, 1);
        }
        const n = geo.getAttribute("position").count;
        // Keep shading baked into the model, multiplied by the instance tint as the shader does
        const baked = geo.getAttribute("color");
        const cols = new Float32Array(n * 3);
        for (let k = 0; k < n; k++) {
          cols[k * 3] = color.r * (baked?.getX(k) ?? 1);
          cols[k * 3 + 1] = color.g * (baked?.getY(k) ?? 1);
          cols[k * 3 + 2] = color.b * (baked?.getZ(k) ?? 1);
        }
        geo.setAttribute("color", new T.Float32BufferAttribute(cols, 3));
        pieces.push(geo);
      }
      const merged = pieces.length ? mergeGeometries(pieces, false) : null;
      for (const g of pieces) g.dispose();
      if (merged) {
        const mat = new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 0.9, metalness: 0.05 });
        const mesh = new T.Mesh(merged, mat);
        mesh.name = child.name || "instanced_merged";
        out.add(mesh);
      }
    } else if (child instanceof T.Mesh) {
      const geo = child.geometry.clone();
      geo.applyMatrix4(child.matrixWorld);
      const baseMat = Array.isArray(child.material) ? child.material[0] : child.material;
      const mesh = new T.Mesh(geo, baseMat.clone());
      mesh.name = child.name || "mesh";
      out.add(mesh);
    }
  }
  return out;
}

declare global {
  interface Window {
    __exportIndiaGateGlb?: () => Promise<string>;
  }
}

export function IndiaGateExporter() {
  const [status, setStatus] = useState("Ready to export India Gate scene as .glb");

  const exportBase64 = useCallback(async () => {
    setStatus("Loading new-delhi street pack...");
    const pack = await loadStreetPack("new-delhi");
    const focus = gateFocus(pack)!;
    const built = buildDistrict(pack, focus, false, [], [], undefined, "high");
    // Tree models only mount once the group is in a scene; wait for them before flattening
    new T.Scene().add(built.group);
    await new Promise((r) => setTimeout(r, 1500));
    setStatus("Flattening instanced meshes...");
    const flattened = flattenInstances(built.group);
    setStatus("Serializing binary .glb...");
    const exporter = new GLTFExporter();
    const buffer = (await exporter.parseAsync(flattened, { binary: true })) as ArrayBuffer;
    disposeDistrict(built.group);
    disposeDistrict(flattened);
    const bytes = new Uint8Array(buffer);
    let bin = "";
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
    }
    setStatus(`Exported ${(bytes.length / 1024).toFixed(1)} KB GLB`);
    return btoa(bin);
  }, []);

  useEffect(() => {
    window.__exportIndiaGateGlb = exportBase64;
    return () => {
      delete window.__exportIndiaGateGlb;
    };
  }, [exportBase64]);

  async function download() {
    const b64 = await exportBase64();
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const blob = new Blob([bytes], { type: "model/gltf-binary" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "india-gate-scene.glb";
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <main style={{ padding: 24, fontFamily: "system-ui, sans-serif" }}>
      <h1>India Gate GLB Exporter (Dev Only)</h1>
      <p>{status}</p>
      <button type="button" onClick={() => void download()} style={{ padding: "10px 16px", cursor: "pointer" }}>
        Download india-gate-scene.glb
      </button>
    </main>
  );
}
