import { describe, expect, it } from "vitest";
import { parseWarmPlaces, toWarmFile } from "./warm.ts";

const node = (id: number, lat: number, lon: number, tags: Record<string, string>) => ({ type: "node", id, lat, lon, tags });

describe("warm public places", () => {
  const els = [
    node(1, 28.6321, 77.2194, { amenity: "hospital", name: "Lady Hardinge", emergency: "yes" }),
    node(2, 28.6, 77.2, { amenity: "hospital", name: "Day Clinic Hospital" }),
    node(3, 28.62, 77.21, { amenity: "hospital", name: "All Hours", opening_hours: "24/7" }),
    node(4, 28.633, 77.219, { railway: "station", station: "subway", name: "Rajiv Chowk" }),
    node(5, 28.6427, 77.2193, { railway: "station", name: "New Delhi" }),
    node(6, 28.6262, 77.2088, { amenity: "place_of_worship", religion: "sikh", name: "Gurudwara Bangla Sahib" }),
    node(7, 28.6263, 77.2089, { amenity: "place_of_worship", religion: "sikh", name: "Gurudwara Bangla Sahib" }),
    node(8, 28.61, 77.2, { amenity: "place_of_worship", religion: "hindu", name: "Temple" }),
    node(9, 28.61, 77.21, { amenity: "hospital", emergency: "yes" }),
    { type: "way", id: 10, center: { lat: 28.6, lon: 77.25 }, tags: { amenity: "hospital", name: "AIIMS", emergency: "yes", opening_hours: "24/7" } },
  ];

  it("keeps 24-hour or emergency hospitals, metro and railway stations and gurdwaras only", () => {
    const places = parseWarmPlaces(els);
    expect(places.map((p) => [p.kind, p.name])).toEqual([
      ["hospital", "AIIMS"],
      ["hospital", "All Hours"],
      ["gurdwara", "Gurudwara Bangla Sahib"],
      ["hospital", "Lady Hardinge"],
      ["railway", "New Delhi"],
      ["metro", "Rajiv Chowk"],
    ]);
  });

  it("rounds to about 100 m and keeps known hours", () => {
    const aiims = parseWarmPlaces(els).find((p) => p.name === "AIIMS")!;
    expect(aiims).toEqual({ id: "way/10", kind: "hospital", name: "AIIMS", lat: 28.6, lon: 77.25, hours: "24/7" });
  });

  it("writes source, date and the ODbL credit", () => {
    expect(toWarmFile([], new Date("2026-12-19T00:00:00Z"))).toMatchObject({ attribution: "© OpenStreetMap contributors (ODbL)", downloadedAt: "2026-12-19", places: [] });
  });
});
