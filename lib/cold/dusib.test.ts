import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { DusibFormatError, parseDetailLocation, parseOccupancyReport } from "./dusib";

const index = readFileSync(join(__dirname, "fixtures/dusib-index.html"), "utf8");
const detail = readFileSync(join(__dirname, "fixtures/dusib-detail.html"), "utf8");

describe("DUSIB occupancy report", () => {
  const report = parseOccupancyReport(index);

  it("reads the report time in IST and the seven report dates", () => {
    expect(report.reportedAt).toBe("2026-12-19T03:12:20.000Z");
    expect(report.dates).toEqual(["2026-12-12", "2026-12-13", "2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17", "2026-12-18"]);
  });

  it("reads every shelter with its section, capacity and nightly counts", () => {
    expect(report.shelters).toHaveLength(12);
    expect(report.shelters[0]).toMatchObject({ nsid: 1, code: "001", section: "building", capacity: 150 });
    expect(report.shelters[0].nights[0]).toEqual({ date: "2026-12-12", day: 40, night: 66 });
    expect(new Set(report.shelters.map((s) => s.section))).toEqual(new Set(["building", "porta-cabin", "special-drive", "temporary", "tent", "summer"]));
  });

  it("keeps an unreported night as unknown, never zero", () => {
    expect(report.shelters[0].nights.at(-1)).toEqual({ date: "2026-12-18", day: null, night: null });
    const summer = report.shelters.filter((s) => s.section === "summer");
    expect(summer.every((s) => s.nights.every((n) => n.night === null))).toBe(true);
  });

  it("keeps no names or phone numbers of caretakers and officials", () => {
    const text = JSON.stringify(report);
    expect(text).not.toMatch(/\d{10}|Sh\.|Smt\.|Agency|HRC|Division/);
  });

  it("fails loudly when the page layout changes", () => {
    expect(() => parseOccupancyReport("<html><body>Maintenance</body></html>")).toThrow(DusibFormatError);
  });
});

describe("DUSIB shelter location", () => {
  it("takes the map point by value range, because the page swaps lat and lng", () => {
    expect(parseDetailLocation(detail)).toEqual({ lat: 28.642, lon: 77.239 });
  });

  it("returns nothing without a usable point", () => {
    expect(parseDetailLocation("<html>no map</html>")).toBeNull();
    expect(parseDetailLocation("var lng = 0; var lat = 0;")).toBeNull();
  });
});
