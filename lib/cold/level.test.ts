import { describe, expect, it } from "vitest";
import { coldLevel, layersAdvice } from "./level";
import { COLD_TEXT, HELPLINES } from "./copy";

describe("cold level", () => {
  it("uses IMD's absolute minimum criteria for cold waves", () => {
    expect(coldLevel(2, 0)).toBe("severe-cold-wave");
    expect(coldLevel(4, 3)).toBe("cold-wave");
    expect(coldLevel(8, 6)).toBe("cold");
    expect(coldLevel(14, 13)).toBe("cool");
  });

  it("calls a night cold when it feels cold even if the minimum is above the band", () => {
    expect(coldLevel(11, 8)).toBe("cold");
  });

  it("never calls missing data mild", () => {
    expect(coldLevel(null, null)).toBe("unknown");
    expect(coldLevel(null, 20)).toBe("unknown");
  });

  it("advises layers at or below 10 °C feels-like only", () => {
    expect(layersAdvice(10)).toBe(true);
    expect(layersAdvice(10.5)).toBe(false);
    expect(layersAdvice(null)).toBe(false);
  });
});

describe("cold copy", () => {
  it("states last night's use with its date and source, in both languages", () => {
    const en = COLD_TEXT.bedsLastNight(27, 110, "2026-12-18", "en");
    expect(en).toBe("27 of 110 beds used on the night of 18 Dec (DUSIB)");
    expect(en).toContain("18 Dec");
    expect(en).toContain("DUSIB");
    expect(COLD_TEXT.bedsLastNight(27, 110, "2026-12-18", "hi")).toContain("27");
  });

  it("never promises a bed or safety", () => {
    const texts = (["en", "hi"] as const).flatMap((lang) => [
      ...(["severe-cold-wave", "cold-wave", "cold", "cool", "unknown"] as const).map((l) => COLD_TEXT.level(l, lang)),
      COLD_TEXT.layers(lang),
      COLD_TEXT.noReport(lang),
      COLD_TEXT.callFirst(lang),
      COLD_TEXT.bedsLastNight(5, 50, "2026-12-18", lang),
    ]);
    for (const t of texts) {
      expect(t).toBeTruthy();
      expect(t).not.toMatch(/free|available now|safe|healthy/i);
    }
  });

  it("lists DUSIB's helpline first", () => {
    expect(HELPLINES[0]).toMatchObject({ id: "dusib", phone: "14461" });
  });
});
