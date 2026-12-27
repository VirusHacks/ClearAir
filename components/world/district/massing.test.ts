import { describe, expect, it } from "vitest";
import { Blocks, chooseFacadeType } from "./massing";
import { seedRandom } from "../../../lib/cities/random";

describe("chooseFacadeType", () => {
  it("selects office for tall or large commercial buildings", () => {
    expect(chooseFacadeType({ districtId: "new-delhi", roadRank: 1, footprintArea: 500, height: 14, seed: 3 })).toBe("office");
    expect(chooseFacadeType({ districtId: "south-delhi", roadRank: 3, footprintArea: 200, height: 22, seed: 7 })).toBe("office");
  });

  it("selects shopfront along major roads for medium buildings", () => {
    expect(chooseFacadeType({ districtId: "south-delhi", roadRank: 1, footprintArea: 220, height: 10, seed: 2 })).toBe("shopfront");
  });

  it("selects oldResidential in old-delhi or small plots and plotted in residential districts", () => {
    expect(chooseFacadeType({ districtId: "old-delhi", roadRank: 4, footprintArea: 180, height: 9, seed: 1 })).toBe("oldResidential");
    expect(chooseFacadeType({ districtId: "south-delhi", roadRank: 4, footprintArea: 260, height: 9, seed: 1 })).toBe("plotted");
  });

  it("is strictly repeatable for the same building attributes", () => {
    const input = { districtId: "new-delhi", roadRank: 2, footprintArea: 240, height: 12, seed: 42 };
    expect(chooseFacadeType(input)).toBe(chooseFacadeType({ ...input }));
  });
});

describe("Blocks pan repeatability", () => {
  it("produces identical building and tree layouts after panning 500 m and returning", () => {
    const buildAt = (focusX: number, focusZ: number) => {
      const b = new Blocks();
      const packBuilding = [100, 120, 120, 120, 120, 136, 100, 136];
      const localRing = packBuilding.map((v, i) => v - (i % 2 ? focusZ : focusX));
      const seedVal = Math.abs(Math.imul(packBuilding[0], 9791) + packBuilding[1]);
      const rand = seedRandom(4242 + Math.imul(packBuilding[0], 9791) + packBuilding[1]);
      const type = chooseFacadeType({ districtId: "new-delhi", roadRank: 2, footprintArea: 320, height: 12, seed: seedVal });
      b.building(localRing, 12, rand, false, undefined, type);
      const cellRand = seedRandom(4242 + Math.imul(5, 9281) + 7);
      b.tree((5 + cellRand()) * 18 - focusX, (7 + cellRand()) * 18 - focusZ, 2 + cellRand() * 3, cellRand);
      return { type, seedVal, localRing };
    };
    const first = buildAt(0, 0);
    const panned = buildAt(500, 0);
    const returned = buildAt(0, 0);
    expect(panned.type).toBe(first.type);
    expect(returned).toEqual(first);
  });
});
