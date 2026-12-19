import { expect, it } from "vitest";
import { DISTRICTS } from "./districts";
import { OVERVIEW_BOX, districtPath, linePath, project } from "./overview";

it("projects Delhi into the overview box, north up and east right", () => {
  const nw = project({ lat: 28.88, lon: 76.84 });
  const se = project({ lat: 28.41, lon: 77.34 });
  for (const p of [nw, se]) {
    expect(p.x).toBeGreaterThanOrEqual(0);
    expect(p.x).toBeLessThanOrEqual(OVERVIEW_BOX.width);
    expect(p.y).toBeGreaterThanOrEqual(0);
    expect(p.y).toBeLessThanOrEqual(OVERVIEW_BOX.height);
  }
  expect(se.x).toBeGreaterThan(nw.x);
  expect(se.y).toBeGreaterThan(nw.y);
});

it("draws every district as a closed path and lines as open ones", () => {
  for (const d of DISTRICTS) expect(districtPath(d)).toMatch(/^M[\d.]+ [\d.]+(L[\d.]+ [\d.]+)+Z$/);
  expect(linePath([[77.2, 28.6], [77.3, 28.7]])).toMatch(/^M[\d.]+ [\d.]+L[\d.]+ [\d.]+$/);
});
