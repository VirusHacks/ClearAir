import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { InstancedMesh } from "three";
import { chainWays, winterLife } from "./winter";

vi.mock("@/lib/cities/random", async () => import("../../../lib/cities/random"));

beforeEach(() => {
  const gradient = { addColorStop() {} };
  const context = {
    createLinearGradient: () => gradient, createRadialGradient: () => gradient,
    fillRect() {}, strokeRect() {}, fillText() {},
  };
  vi.stubGlobal("document", { createElement: () => ({ getContext: () => context }) });
});
afterEach(() => vi.unstubAllGlobals());

function street(busy: boolean) {
  const scene = winterLife({
    lanes: busy ? [{ pts: [-100, 5, 100, 5], bus: true }] : [],
    walks: busy ? [[-90, 10, 90, 10]] : [],
    stalls: [], shelters: [], night: true, mobile: true,
  });
  const meshes = scene.group.children.filter((m): m is InstancedMesh => m instanceof InstancedMesh && m.count > 0);
  return { ...scene, meshes };
}

it("does not park empty vehicle fleets, carts or people on the origin", () => {
  const scene = street(false);
  expect(scene.meshes.length).toBe(0);
  scene.dispose();
});

it("moves traffic and walkers along separate paths, with a stride as people walk", () => {
  const scene = street(true);
  const positions = () => scene.meshes.map(m => Array.from(m.instanceMatrix.array.slice(0, 16)));
  const start = positions();
  scene.update(0.1, 0.1);
  const next = positions();
  expect(next.some((m, i) => m[14] === 5 && m[12] > start[i][12])).toBe(true);
  expect(next.some((m, i) => m[14] === 10 && m[12] !== start[i][12])).toBe(true);
  expect(next.some((m, i) => Math.abs(m[14] - 10) < 0.5 && m[1] !== start[i][1])).toBe(true);
  scene.dispose();
});

it("joins reversed street segments without turning traffic onto crossing streets", () => {
  expect(chainWays([[0, 0, 30, 0], [60, 0, 30, 0], [30, 0, 30, 40]])).toEqual([
    [0, 0, 30, 0, 60, 0], [30, 0, 30, 40],
  ]);
});
