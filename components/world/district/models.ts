import * as T from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import type { Quality } from "./look";

export const MODEL_PARTS = ["paint", "fixed", "glass", "lights", "cloth"] as const;
export type PartName = (typeof MODEL_PARTS)[number];
export type ModelLod = "near" | "far";

export type ModelName =
  | "car"
  | "bus"
  | "auto-rickshaw"
  | "e-rickshaw"
  | "two-wheeler"
  | "cart"
  | "person-1"
  | "person-2"
  | "person-3"
  | "person-4"
  | "tree-1"
  | "tree-2"
  | "tree-3"
  | "tree-4"
  | "shelter-porta-cabin"
  | "shelter-building"
  | "shelter-tent";

export type ModelParts = Partial<Record<PartName, T.BufferGeometry>>;

export type GltfLoaderLike = {
  loadAsync(url: string): Promise<{ scene: T.Object3D }>;
};

export function lodForQuality(quality: Quality): ModelLod {
  return quality === "low" ? "far" : "near";
}

function matchPartName(raw: string): PartName | null {
  const lower = raw.trim().toLowerCase().replace(/[_.\s-].*$/, "");
  for (const part of MODEL_PARTS) {
    if (lower === part) return part;
  }
  return null;
}

/**
 * Extracts named geometries (`paint`, `fixed`, `glass`, `lights`, `cloth`)
 * from a loaded GLTF scene, baking node transforms into each geometry so they
 * can be drawn directly with `InstancedMesh`.
 */
export function extractModelParts(root: T.Object3D): ModelParts {
  root.updateMatrixWorld(true);
  const parts: ModelParts = {};
  root.traverse((obj) => {
    if (!(obj instanceof T.Mesh) || !obj.geometry) return;
    const part =
      matchPartName(obj.name) ??
      (Array.isArray(obj.material) ? null : matchPartName(obj.material?.name ?? "")) ??
      (obj.parent ? matchPartName(obj.parent.name) : null);
    if (!part || parts[part]) return;
    const geo = obj.geometry.clone();
    geo.applyMatrix4(obj.matrixWorld);
    if (!geo.getAttribute("normal")) geo.computeVertexNormals();
    // Materials multiply by vertex colour, so parts without one must read as white
    if (!geo.getAttribute("color")) {
      const n = geo.getAttribute("position").count;
      geo.setAttribute("color", new T.BufferAttribute(new Float32Array(n * 3).fill(1), 3));
    }
    parts[part] = geo;
  });
  return parts;
}

const cache = new Map<string, Promise<ModelParts | null>>();
let sharedLoader: GLTFLoader | null = null;

function defaultLoader(): GLTFLoader {
  if (!sharedLoader) sharedLoader = new GLTFLoader();
  return sharedLoader;
}

/**
 * Loads `/models/<name>-<lod>.glb` and returns its named part geometries.
 * Returns `null` on any fetch/parse/SSR failure so callers safely fall back
 * to the built-in box geometry and never break the map.
 */
export function loadModelParts(
  name: ModelName,
  lod: ModelLod,
  loader?: GltfLoaderLike,
): Promise<ModelParts | null> {
  if (!loader && typeof window === "undefined") return Promise.resolve(null);
  const key = `${name}-${lod}`;
  if (!loader) {
    const hit = cache.get(key);
    if (hit) return hit;
  }
  const url = `/models/${key}.glb`;
  const promise = (loader ?? defaultLoader())
    .loadAsync(url)
    .then((gltf) => {
      const parts = extractModelParts(gltf.scene);
      return Object.keys(parts).length > 0 ? parts : null;
    })
    .catch(() => null);
  if (!loader) cache.set(key, promise);
  return promise;
}

export function clearModelCache() {
  cache.clear();
}
