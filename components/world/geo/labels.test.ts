import { expect, it } from "vitest";
import { placeTripLabel } from "./labels";

it("keeps station ages inside both phone edges and away from the slider", () => {
  expect(placeTripLabel(32, 270, "station", 390, 844)?.left).toBeGreaterThanOrEqual(6);
  const right = placeTripLabel(375, 380, "station", 390, 844)!;
  expect(right.left + right.width).toBeLessThanOrEqual(384);
  expect(placeTripLabel(220, 690, "station", 390, 844)).toBeNull();
  expect(placeTripLabel(-1, 400, "station", 390, 844)).toBeNull();
});

it("hides a station behind the taller school card", () => {
  expect(placeTripLabel(160, 470, "station", 390, 844, 420)).toBeNull();
});
