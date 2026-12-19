import { describe, expect, it } from "vitest";
import { mergeShelters, nearestShelters, shelterFor } from "./shelters";
import type { ShelterReport } from "./dusib";

const night = (date: string, n: number | null) => ({ date, day: null, night: n });
const report: ShelterReport = {
  reportedAt: "2026-12-19T03:12:20.000Z",
  dates: ["2026-12-16", "2026-12-17", "2026-12-18"],
  shelters: [
    { nsid: 1, code: "001", name: "Delhi Gate (GF)-Handicapped", section: "building", capacity: 150, nights: [night("2026-12-16", 60), night("2026-12-17", 66), night("2026-12-18", null)] },
    { nsid: 2, code: "002", name: "Sarai Kale Khan Women Shelter", section: "porta-cabin", capacity: 50, nights: [night("2026-12-16", 10), night("2026-12-17", null), night("2026-12-18", null)] },
    { nsid: 3, code: "003", name: "Yamuna Pushta Tent", section: "tent", capacity: 40, nights: [night("2026-12-16", null), night("2026-12-17", null), night("2026-12-18", null)] },
    { nsid: 4, code: "832", name: "Summer shelter school", section: "summer", capacity: 30, nights: [night("2026-12-16", null), night("2026-12-17", null), night("2026-12-18", null)] },
  ],
};
const locations = { 1: { lat: 28.642, lon: 77.239 }, 2: { lat: 28.589, lon: 77.256 }, 3: null, 4: { lat: 28.62, lon: 77.23 } };
const data = mergeShelters(report, locations, "2026-12-19T04:00:00.000Z");
const winter = new Date("2026-12-19T04:00:00Z");

describe("shelters", () => {
  it("uses the latest night with a report, and none when the week has none", () => {
    expect(data.shelters[0].lastNight).toEqual({ date: "2026-12-17", used: 66 });
    expect(data.shelters[1].lastNight).toEqual({ date: "2026-12-16", used: 10 });
    expect(data.shelters[2].lastNight).toBeNull();
  });

  it("knows who a shelter is for from its name", () => {
    expect(shelterFor("Sarai Kale Khan Women Shelter")).toBe("women");
    expect(shelterFor("Mahila Rain Basera")).toBe("women");
    expect(shelterFor("Family shelter, Bawana")).toBe("family");
    expect(shelterFor("Children Drug Rehabilitation Centre")).toBe("children");
    expect(shelterFor("Munirka near Masjid (Men)")).toBe("men");
    expect(shelterFor("Katra Maula Bux, Roshanara Road")).toBe("general");
  });

  it("places a located shelter in its district and leaves an unlocated one unpinned", () => {
    expect(data.shelters[0]).toMatchObject({ code: "001", location: { lat: 28.642, lon: 77.239 } });
    expect(data.shelters[0].district).toBeTruthy();
    expect(data.shelters[2]).toMatchObject({ location: null, district: null });
  });

  it("finds the nearest located shelters in winter, never an unpinned or summer one", () => {
    const near = nearestShelters({ lat: 28.613, lon: 77.229 }, data, 5, winter);
    expect(near.map((s) => s.nsid)).toEqual([1, 2]);
    expect(near[0].distanceKm).toBeGreaterThan(0);
    expect(near[0].distanceKm).toBeLessThan(near[1].distanceKm);
    const summer = nearestShelters({ lat: 28.613, lon: 77.229 }, data, 5, new Date("2026-06-01T04:00:00Z"));
    expect(summer.map((s) => s.nsid)).toContain(4);
  });
});
