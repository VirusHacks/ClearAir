import { describe, expect, it } from "vitest";
import { chooseInitialQuality, QUALITY_PROFILES, QualityMonitor } from "./quality";

describe("chooseInitialQuality", () => {
  it("respects explicit override", () => {
    expect(chooseInitialQuality({ mobile: true, deviceMemory: 2 }, "high")).toBe("high");
    expect(chooseInitialQuality({ mobile: false, hardwareConcurrency: 16 }, "low")).toBe("low");
  });

  it("picks low for constrained or data-saver devices", () => {
    expect(chooseInitialQuality({ mobile: false, saveData: true })).toBe("low");
    expect(chooseInitialQuality({ mobile: false, deviceMemory: 2 })).toBe("low");
    expect(chooseInitialQuality({ mobile: true, deviceMemory: 4 })).toBe("low");
    expect(QUALITY_PROFILES.low.post).toBe(false);
  });

  it("picks medium for capable mobile and high for capable desktop", () => {
    expect(chooseInitialQuality({ mobile: true, deviceMemory: 8, hardwareConcurrency: 8 })).toBe("medium");
    expect(chooseInitialQuality({ mobile: false, deviceMemory: 8, hardwareConcurrency: 8 })).toBe("high");
  });
});

describe("QualityMonitor", () => {
  it("steps down after sustained slow frames and never steps back up", () => {
    const mon = new QualityMonitor("high", 45, 5);
    for (let i = 0; i < 4; i++) expect(mon.record(60)).toBeNull();
    expect(mon.record(60)).toBe("medium");
    expect(mon.current).toBe("medium");

    // Fast frames never promote back to high
    for (let i = 0; i < 50; i++) expect(mon.record(16)).toBeNull();
    expect(mon.current).toBe("medium");

    // Another sustained slow stretch steps down to low
    for (let i = 0; i < 4; i++) expect(mon.record(65)).toBeNull();
    expect(mon.record(65)).toBe("low");
    expect(mon.current).toBe("low");

    // Stays at low
    for (let i = 0; i < 10; i++) expect(mon.record(90)).toBeNull();
    expect(mon.current).toBe("low");
  });
});
