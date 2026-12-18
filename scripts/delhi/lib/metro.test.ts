import { describe, expect, it } from "vitest";
import { DELHI } from "../../../lib/live-data/city";
import { DELHI_METRO_BBOX, metroQuery, parseMetroStations, toMetroFile } from "./metro.ts";

describe("Delhi metro extract", () => {
  it("queries exactly the live pipeline's Delhi bounding box", () => {
    expect(DELHI_METRO_BBOX).toEqual(DELHI.bbox);
    expect(metroQuery()).toContain("(28.4,76.83,28.9,77.35)");
  });

  it("keeps named metro stations, merges duplicate elements of one station, and drops the rest", () => {
    const elements = [
      // One station mapped as a node and as a station area way: merged into one.
      { type: "node", id: 1, lat: 28.6328, lon: 77.2197, tags: { railway: "station", station: "subway", name: "Rajiv Chowk" } },
      { type: "way", id: 2, center: { lat: 28.6330, lon: 77.2199 }, tags: { public_transport: "station", subway: "yes", name: "Rajiv Chowk" } },
      { type: "node", id: 3, lat: 28.5707, lon: 77.2365, tags: { railway: "station", station: "subway", network: "Delhi Metro", name: "Lajpat Nagar", "name:hi": "लाजपत नगर" } },
      // Same name, far apart (two different stations): both kept.
      { type: "node", id: 4, lat: 28.6, lon: 77.0, tags: { railway: "station", station: "subway", name: "Sector 21" } },
      { type: "node", id: 5, lat: 28.55, lon: 77.06, tags: { railway: "station", station: "subway", name: "Sector 21" } },
      // Dropped: no name, under construction, disused, outside the box, no coordinates.
      { type: "node", id: 6, lat: 28.61, lon: 77.2, tags: { railway: "station", station: "subway" } },
      { type: "node", id: 7, lat: 28.62, lon: 77.21, tags: { railway: "station", station: "subway", name: "Future", construction: "station" } },
      { type: "node", id: 8, lat: 28.63, lon: 77.22, tags: { railway: "station", station: "subway", name: "Old", disused: "yes" } },
      { type: "node", id: 9, lat: 28.98, lon: 77.2, tags: { railway: "station", station: "subway", name: "Far North" } },
      { type: "relation", id: 10, tags: { railway: "station", station: "subway", name: "No geometry" } },
    ];
    const stations = parseMetroStations(elements);
    expect(stations.map((s) => s.name)).toEqual(["Lajpat Nagar", "Rajiv Chowk", "Sector 21", "Sector 21"]);
    const rc = stations.find((s) => s.name === "Rajiv Chowk")!;
    expect(rc.lat).toBeCloseTo(28.6329, 4);
    expect(rc.lon).toBeCloseTo(77.2198, 4);
  });

  it("writes the source, the download date and the ODbL credit with the stations", () => {
    const file = toMetroFile([{ name: "Rajiv Chowk", lat: 28.6329, lon: 77.2198 }], new Date("2026-12-18T10:00:00Z"));
    expect(file.source).toMatch(/OpenStreetMap/);
    expect(file.source).toMatch(/Overpass/);
    expect(file.attribution).toBe("© OpenStreetMap contributors (ODbL)");
    expect(file.downloadedAt).toBe("2026-12-18T10:00:00.000Z");
    expect(file.bbox).toEqual(DELHI.bbox);
    expect(file.stations).toHaveLength(1);
  });
});
