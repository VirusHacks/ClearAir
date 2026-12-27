import { describe, expect, it } from "vitest";
import { chooseMainAction, selectSceneMarkers, type PlacedMarker } from "./main-action";
import { LAYERS_FEELS_LIKE_C } from "../../../../lib/cold/config";
import type { CityPin } from "../../../../lib/cold/city-places";

describe("chooseMainAction", () => {
  it("picks details whenever a place is selected, regardless of night or cold", () => {
    expect(chooseMainAction({ hasSelectedPlace: true, night: true, feels: 3 })).toBe("details");
    expect(chooseMainAction({ hasSelectedPlace: true, night: false, feels: 22 })).toBe("details");
  });

  it("picks shelter at night or when feels-like temperature calls for layers", () => {
    expect(chooseMainAction({ hasSelectedPlace: false, night: true, feels: 22 })).toBe("shelter");
    expect(chooseMainAction({ hasSelectedPlace: false, night: true, feels: null })).toBe("shelter");
    expect(chooseMainAction({ hasSelectedPlace: false, night: false, feels: 8 })).toBe("shelter");
    expect(chooseMainAction({ hasSelectedPlace: false, night: false, feels: LAYERS_FEELS_LIKE_C })).toBe("shelter");
  });

  it("picks explore during mild daytime with no selected place", () => {
    expect(chooseMainAction({ hasSelectedPlace: false, night: false, feels: LAYERS_FEELS_LIKE_C + 2 })).toBe("explore");
    expect(chooseMainAction({ hasSelectedPlace: false, night: false, feels: null })).toBe("explore");
  });
});

describe("selectSceneMarkers", () => {
  const pin = (id: string, kind: CityPin["kind"], shelter = false): CityPin => ({
    id,
    name: id,
    district: "new-delhi",
    location: { lat: 28.61, lon: 77.23 },
    kind: shelter ? undefined : kind,
    shelter: shelter
      ? {
          nsid: 1,
          code: "001",
          name: id,
          section: "building",
          capacity: 50,
          for: "general",
          district: "new-delhi",
          location: { lat: 28.61, lon: 77.23 },
          lastNight: null,
        }
      : undefined,
  });

  const markers: PlacedMarker[] = [
    { spot: pin("park-near", "park"), point: [20, 0] },
    { spot: pin("sight-near", "landmark"), point: [30, 0] },
    { spot: pin("shelter-far", undefined, true), point: [180, 0] },
    { spot: pin("metro-mid", "metro"), point: [90, 0] },
  ];

  it("prioritizes shelters first in explore mode while keeping selected place first", () => {
    const out = selectSceneMarkers(markers, "explore", { x: 0, z: 0 }, "metro-mid");
    expect(out.map((m) => m.spot.id)).toEqual(["metro-mid", "shelter-far", "park-near", "sight-near"]);
  });

  it("restricts markers to active category while always keeping the selected place", () => {
    const out = selectSceneMarkers(markers, "parks", { x: 0, z: 0 }, "sight-near");
    expect(out.map((m) => m.spot.id)).toEqual(["sight-near", "park-near"]);
  });
});
