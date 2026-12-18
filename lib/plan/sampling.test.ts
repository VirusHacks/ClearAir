import { describe, expect, it } from "vitest";
import { distanceKm } from "../geo";
import { pathLengthKm, samplePolyline } from "./sampling";

// About 7.4 km north-south through central Delhi.
const A = { lat: 28.567, lon: 77.243 };
const B = { lat: 28.634, lon: 77.243 };

describe("samplePolyline", () => {
  it("puts a point every 500 m, plus both ends", () => {
    const len = distanceKm(A, B);
    const s = samplePolyline([A, B], 500);
    expect(s[0].at).toEqual(A);
    expect(s[s.length - 1].at).toEqual(B);
    expect(s).toHaveLength(Math.floor((len * 1000) / 500) + 2);
    for (let i = 1; i < s.length - 1; i++) expect(distanceKm(s[i - 1].at, s[i].at)).toBeCloseTo(0.5, 2);
  });

  it("walks across polyline corners at an even spacing", () => {
    const corner = { lat: 28.567, lon: 77.26 };
    const path = [A, corner, B];
    const s = samplePolyline(path, 500);
    const along = s.map((p) => p.alongKm);
    for (let i = 1; i < along.length - 1; i++) expect(along[i] - along[i - 1]).toBeCloseTo(0.5, 6);
    expect(along[along.length - 1]).toBeCloseTo(pathLengthKm(path), 6);
  });

  it("splits the route's length between the points (weights sum to the length)", () => {
    const s = samplePolyline([A, B], 500);
    const total = s.reduce((sum, p) => sum + p.weightKm, 0);
    expect(total).toBeCloseTo(pathLengthKm([A, B]), 6);
  });

  it("gives a zero-length route one point with no length", () => {
    const s = samplePolyline([A, A], 500);
    expect(s).toEqual([{ at: A, alongKm: 0, weightKm: 0 }]);
  });

  it("handles a single point and drops repeated vertices", () => {
    expect(samplePolyline([A], 500)).toHaveLength(1);
    expect(samplePolyline([A, A, B, B], 500)).toEqual(samplePolyline([A, B], 500));
  });

  it("rejects an empty path", () => {
    expect(() => samplePolyline([], 500)).toThrow();
  });
});
