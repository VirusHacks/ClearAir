import { describe, expect, it } from "vitest";
import * as T from "three";
import { extractModelParts, loadModelParts, lodForQuality } from "./models";

describe("models loader and fallback", () => {
  it("extracts named paint, fixed, glass, lights, and cloth geometries", () => {
    const root = new T.Group();
    const paint = new T.Mesh(new T.BoxGeometry(2, 1, 1), new T.MeshBasicMaterial());
    paint.name = "paint";
    paint.position.set(1, 0, 0);
    const glass = new T.Mesh(new T.BoxGeometry(1, 0.5, 0.8), new T.MeshBasicMaterial());
    glass.name = "glass.001";
    const lights = new T.Mesh(new T.BoxGeometry(0.1, 0.1, 0.1), new T.MeshBasicMaterial());
    lights.name = "lights";
    const ignored = new T.Mesh(new T.BoxGeometry(1, 1, 1), new T.MeshBasicMaterial());
    ignored.name = "unknown_helper";
    root.add(paint, glass, lights, ignored);

    const parts = extractModelParts(root);
    expect(Object.keys(parts).sort()).toEqual(["glass", "lights", "paint"]);
    // Transform was baked into geometry
    parts.paint!.computeBoundingBox();
    expect(parts.paint!.boundingBox!.min.x).toBeCloseTo(0, 4);
    expect(parts.paint!.boundingBox!.max.x).toBeCloseTo(2, 4);
  });

  it("returns null gracefully instead of throwing when a model fails to load", async () => {
    const failingLoader = {
      loadAsync: () => Promise.reject(new Error("404 Not Found")),
    };
    const result = await loadModelParts("auto-rickshaw", "near", failingLoader);
    expect(result).toBeNull();
  });

  it("returns null when a GLB has no recognized named parts", async () => {
    const emptyLoader = {
      loadAsync: () => Promise.resolve({ scene: new T.Group() }),
    };
    const result = await loadModelParts("car", "far", emptyLoader);
    expect(result).toBeNull();
  });

  it("picks far LOD on low quality and near LOD on medium/high", () => {
    expect(lodForQuality("low")).toBe("far");
    expect(lodForQuality("medium")).toBe("near");
    expect(lodForQuality("high")).toBe("near");
  });
});
