import { describe, expect, it } from "vitest";
import { parseDevParams } from "./dev-params";
import { delhiNight } from "../../../lib/cold/delhi-time";

describe("parseDevParams", () => {
  it("parses valid view, hour, quality, spot, and lang overrides in development", () => {
    expect(parseDevParams("?view=street&hour=21&quality=low&spot=india-gate&lang=hi", "development")).toEqual({
      view: "street",
      hour: 21,
      quality: "low",
      spot: "india-gate",
      lang: "hi",
    });
  });

  it("ignores invalid values in development", () => {
    expect(parseDevParams("?view=orbit&hour=25&quality=ultra&lang=fr", "development")).toEqual({});
    expect(parseDevParams("?hour=-1&view=aerial", "development")).toEqual({ view: "aerial" });
    expect(parseDevParams("?hour=12.5", "development")).toEqual({});
  });

  it("ignores all overrides in production and test environments", () => {
    const query = "?view=street&hour=21&quality=low&spot=india-gate&lang=hi";
    expect(parseDevParams(query, "production")).toEqual({});
    expect(parseDevParams(query, "test")).toEqual({});
    expect(parseDevParams(query, undefined)).toEqual({});
  });
});

describe("delhiNight", () => {
  it("treats 18:00 through 06:59 as night and 07:00 through 17:59 as day", () => {
    const fixed = new Date("2026-12-27T06:00:00Z");
    expect(delhiNight(fixed, 18)).toBe(true);
    expect(delhiNight(fixed, 23)).toBe(true);
    expect(delhiNight(fixed, 0)).toBe(true);
    expect(delhiNight(fixed, 6)).toBe(true);
    expect(delhiNight(fixed, 7)).toBe(false);
    expect(delhiNight(fixed, 12)).toBe(false);
    expect(delhiNight(fixed, 17)).toBe(false);
  });
});
