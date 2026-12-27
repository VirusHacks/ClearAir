import { describe, expect, it } from "vitest";
import { chooseIndiaGatePreview, INDIA_GATE_PREVIEWS } from "./preview-choice";

describe("chooseIndiaGatePreview", () => {
  it("uses low smog when PM2.5 reading is missing (null)", () => {
    expect(chooseIndiaGatePreview({ night: false, pm25: null })).toBe(INDIA_GATE_PREVIEWS["day-low"]);
    expect(chooseIndiaGatePreview({ night: true, pm25: null })).toBe(INDIA_GATE_PREVIEWS["night-low"]);
  });

  it("uses low smog for clean/moderate air and high smog for very poor air", () => {
    expect(chooseIndiaGatePreview({ night: false, pm25: 30 })).toBe(INDIA_GATE_PREVIEWS["day-low"]);
    expect(chooseIndiaGatePreview({ night: false, pm25: 80 })).toBe(INDIA_GATE_PREVIEWS["day-low"]);
    expect(chooseIndiaGatePreview({ night: false, pm25: 200 })).toBe(INDIA_GATE_PREVIEWS["day-high"]);
    expect(chooseIndiaGatePreview({ night: true, pm25: 245 })).toBe(INDIA_GATE_PREVIEWS["night-high"]);
  });
});
