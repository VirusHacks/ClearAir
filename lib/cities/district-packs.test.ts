import { expect, it } from "vitest";
import { DISTRICTS } from "../cold/districts";
import { PACKS, coverage, packFor } from "./district-packs";

it("knows the central pack covers the old city and little of the outer districts", () => {
  const central = PACKS.find((p) => p.id === "central")!;
  const share = (id: string) => coverage(DISTRICTS.find((d) => d.id === id)!, central);
  expect(share("old-delhi")).toBeGreaterThan(0.5);
  expect(share("outer-north-delhi")).toBe(0);
  expect(packFor("old-delhi")?.id).toBe("central");
  expect(packFor("outer-north-delhi")).toBeNull();
});

it("opens East Delhi in its own pack", () => {
  expect(packFor("east-delhi")?.id).toBe("east-delhi");
});
