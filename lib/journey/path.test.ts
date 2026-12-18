import { describe, expect, it } from "vitest";
import { nearestSample, graphFrom, streetPath, trackAt, buildTrack } from "./path";

describe("street preview", () => {
  const net = () => graphFrom({ xz: [0, 0, 10, 0, 10, 10, 100, 100], edges: [0, 1, 0, 1, 1, 2, 1, 0], names: ["West", "North"] });
  it("follows connected junctions rather than cutting the corner", () => {
    const path = streetPath(net(), [0, 0], [10, 10], false)!;
    expect(path.map((p) => [p.x, p.z])).toEqual([
      [0, 0],
      [10, 0],
      [10, 10],
    ]);
    expect(path.at(-1)?.name).toBe("North");
  });
  it("honours one-way roads for vehicles but lets a walker return", () => {
    expect(streetPath(net(), [10, 10], [0, 0], false)).toBeNull();
    expect(streetPath(net(), [10, 10], [0, 0], true)).toHaveLength(3);
  });
  it("refuses a disconnected or distant destination", () => {
    expect(streetPath(net(), [0, 0], [100, 100], true)).toBeNull();
    expect(streetPath(net(), [0, 0], [700, 700], true)).toBeNull();
  });
  it("seeks by distance, clamps both ends and stays finite at repeated junctions", () => {
    const path = streetPath(net(), [0, 0], [10, 10], true)!;
    const track = buildTrack([path[0], ...path]);
    expect(trackAt(track, -5).x).toBe(0);
    expect(trackAt(track, 5).x).toBeCloseTo(5);
    expect(trackAt(track, 500).z).toBe(10);
  });
});

it("keeps the rail connection separate from both street walks", async () => {
  const { joinMetro } = await import("./path");
  const pin = (x: number) => ({ x, z: 0, name: "", flags: 0 });
  const track = joinMetro([pin(0), pin(3)], [pin(30), pin(45)], "A → B");
  expect(trackAt(track, 1).metro).toBeFalsy();
  expect(trackAt(track, 12).metro).toBe(true);
  expect(trackAt(track, 37).metro).toBeFalsy();
});

it("smooths camera turns without shortening a street or moving the endpoints", async () => {
  const { headingAt } = await import("./path");
  const path = streetPath(graphFrom({ xz: [0, 0, 10, 0, 10, 10], edges: [0, 1, 0, 0, 1, 2, 0, 0], names: [""] }), [0, 0], [10, 10], true)!;
  const t = buildTrack(path);
  expect(headingAt(t, 0, 1)).toEqual([1, 0]);
  expect(headingAt(t, 20, 1)).toEqual([0, 1]);
  const [x, z] = headingAt(t, 10, 1);
  expect(x).toBeCloseTo(z);
  expect(Math.hypot(x, z)).toBeCloseTo(1);
});

it("uses the nearest trip sample and rejects streets beyond one sample interval", () => {
  const samples: [number, number][] = [
    [0, 0],
    [20, 10],
  ];
  expect(nearestSample(samples, 1, 0)).toBe(0);
  expect(nearestSample(samples, 21, 11)).toBe(1);
  expect(nearestSample(samples, 21, 61)).toBe(-1);
  expect(nearestSample([], 0, 0)).toBe(-1);
});

it("draws nearby streets once, including a long edge across the inset", async () => {
  const { insetRoads } = await import("./path");
  const net = graphFrom({ xz: [-100, 0, 100, 0, 200, 200, 201, 200], edges: [0, 1, 0, 0, 2, 3, 0, 0], names: [""] });
  expect(insetRoads(net, 0, 0)).toBe("M-100 0L100 0");
});
