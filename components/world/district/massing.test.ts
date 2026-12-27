import { describe, expect, it } from "vitest";
import { chooseFacadeType } from "./massing";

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
