import { describe, expect, it } from "vitest";
import { trustedLocations, type LocationReview } from "./shelter-locations";
import { fromSiblings, parseJudge, parseNominatim, parseQueries, siteStem } from "./shelter-match";
import { withLocations, type Shelter, type ShelterData } from "./shelters";

const shelter = (nsid: number, name: string, location: { lat: number; lon: number } | null = null): Shelter =>
  ({ nsid, code: String(nsid), name, section: "tent", capacity: 50, for: "general", district: null, location, lastNight: null });

describe("site names", () => {
  it.each([
    ["Jama Masjid-5", "jama masjid"],
    ["Jama Masjid (ii) Male", "jama masjid"],
    ["Jama Masjid ( iii ) Family", "jama masjid"],
    ["Geeta Colony, Third Floor (Family) (Open on 26-11-2020)", "geeta colony"],
    ["Dwarka, Sector-3, Phase-III, Second Floor (Open on 16-03-2021)", "dwarka sector 3 phase iii"],
    ["Dwarka Sector-3 Phase-III Ground Floor", "dwarka sector 3 phase iii"],
    ["Sarai Kale Khan in Parking (Family) (New Open)", "sarai kale khan in parking"],
    ["Porta Cabin-2, Dangal Maidan Parking near Town Hall Chandni Chowk. (Open on 28-10-2020)", "dangal maidan parking near town hall chandni chowk"],
  ])("%s → %s", (name, stem) => {
    expect(siteStem(name)).toBe(stem);
  });
});

describe("siblings", () => {
  const located = [
    shelter(1, "Jama Masjid (ii) Male", { lat: 28.651, lon: 77.233 }),
    shelter(2, "Jama Masjid ( iii ) Family", { lat: 28.652, lon: 77.234 }),
    shelter(3, "Geeta Colony, Ground Floor", { lat: 28.66, lon: 77.27 }),
    shelter(4, "Geeta Colony, First Floor", { lat: 28.70, lon: 77.27 }), // 4 km away: they disagree
    shelter(5, "Park", { lat: 28.6, lon: 77.2 }),
  ];

  it("takes a real pin from agreeing siblings", () => {
    const s = fromSiblings(shelter(9, "Jama Masjid-5"), located)!;
    expect(s).toMatchObject({ confidence: "high", evidence: { siblings: [{ nsid: 1 }, { nsid: 2 }] } });
    expect([located[0].location, located[1].location]).toContainEqual(s.point);
  });

  it("gives nothing when siblings disagree, or the site name is too short to trust", () => {
    expect(fromSiblings(shelter(9, "Geeta Colony, Third Floor"), located)).toBeNull();
    expect(fromSiblings(shelter(9, "Park"), located)).toBeNull();
    expect(fromSiblings(shelter(9, "Nangloi Railway Station"), located)).toBeNull();
  });
});

describe("AI answers and map results", () => {
  it("keeps up to three clean searches", () => {
    expect(parseQueries({ queries: ["Town Hall, Chandni Chowk", "  Dangal   Maidan ", "x", 5, "a", "b c", "d e"] })).toEqual(["Town Hall, Chandni Chowk", "Dangal Maidan", "b c"]);
    expect(parseQueries(null)).toEqual([]);
  });

  it("keeps map results inside Delhi and more specific than a neighbourhood", () => {
    const raw = [
      { lat: "28.6517", lon: "77.2335", category: "amenity", type: "place_of_worship", display_name: "Jama Masjid, Chandni Chowk", osm_type: "way", osm_id: 1 },
      { lat: "28.65", lon: "77.23", category: "place", type: "suburb", display_name: "Chandni Chowk" },
      { lat: "28.6", lon: "77.2", category: "boundary", type: "administrative", display_name: "Central Delhi" },
      { lat: "28.64", lon: "77.22", category: "railway", type: "construction", display_name: "LNJP metro (under construction)" },
      { lat: "19.07", lon: "72.87", category: "amenity", type: "parking", display_name: "Mumbai" },
    ];
    expect(parseNominatim(raw)).toEqual([{ name: "Jama Masjid, Chandni Chowk", category: "amenity:place_of_worship", point: { lat: 28.652, lon: 77.234 }, osm: "way/1" }]);
  });

  it("accepts the judge's pick only within range, and never rates an area 'high'", () => {
    const c = [
      { name: "Gurudwara Bangla Sahib", category: "amenity:place_of_worship", point: { lat: 28.626, lon: 77.209 }, osm: "way/2" },
      { name: "Gole Market", category: "place:neighbourhood", point: { lat: 28.63, lon: 77.2 }, osm: "node/3" },
    ];
    expect(parseJudge({ choice: 0, confidence: "high", reason: "Same gurudwara." }, c)).toMatchObject({ confidence: "high", candidate: { osm: "way/2" } });
    expect(parseJudge({ choice: 1, confidence: "high", reason: "Area" }, c)?.confidence).toBe("medium");
    expect(parseJudge({ choice: 0, confidence: "high", reason: "x" }, c, "Raza Bazar near Bangla Sahib")?.confidence).toBe("medium");
    expect(parseJudge({ choice: 0, confidence: "high", reason: "x" }, c, "Sarai Kale Khan in Parking (Family)")?.confidence).toBe("medium");
    const metro = [{ name: "A.I.I.M.S., Aurobindo Marg", category: "railway:station", point: { lat: 28.567, lon: 77.208 }, osm: "node/4" }];
    expect(parseJudge({ choice: 0, confidence: "high", reason: "x" }, metro, "AIIMS HANGER 2 (4 Tents)")?.confidence).toBe("medium");
    expect(parseJudge({ choice: 0, confidence: "high", reason: "x" }, metro, "Nangloi Railway Station")?.confidence).toBe("high");
    const road = [{ name: "Raja Garden Flyover", category: "highway:primary", point: { lat: 28.65, lon: 77.12 }, osm: "way/5" }];
    expect(parseJudge({ choice: 0, confidence: "high", reason: "x" }, road, "Raja Garden under flyover 3")?.confidence).toBe("medium");
    expect(parseJudge({ choice: -1, confidence: "low", reason: "None" }, c)).toBeNull();
    expect(parseJudge({ choice: 7, confidence: "high", reason: "" }, c)).toBeNull();
    expect(parseJudge({ choice: 0.5 }, c)).toBeNull();
  });
});

describe("which pins users see", () => {
  const review = (decision: LocationReview["decision"], lat: number): LocationReview => ({ decision, point: { lat, lon: 77.2 }, method: "map-search", decidedAt: "2026-12-27", reason: "x" });

  it("uses an approved pin only where DUSIB has none, and never a rejected one", () => {
    const dusib = { 1: { lat: 28.6, lon: 77.2 }, 2: null, 3: null };
    expect(trustedLocations(dusib, { 1: review("approved", 28.9), 2: review("approved", 28.7), 3: review("rejected", 28.8) })).toEqual({
      1: { lat: 28.6, lon: 77.2 }, 2: { lat: 28.7, lon: 77.2 }, 3: null,
    });
  });

  it("fills a saved copy's missing pins without moving any", () => {
    const data: ShelterData = { reportedAt: "x", fetchedAt: "x", shelters: [shelter(1, "A", { lat: 28.6, lon: 77.2 }), shelter(2, "B")] };
    const filled = withLocations(data, { 1: { lat: 28.9, lon: 77.0 }, 2: { lat: 28.652, lon: 77.234 } });
    expect(filled.shelters[0].location).toEqual({ lat: 28.6, lon: 77.2 });
    expect(filled.shelters[1]).toMatchObject({ location: { lat: 28.652, lon: 77.234 }, district: expect.any(String) });
    expect(withLocations(data, {})).toBe(data);
  });
});
