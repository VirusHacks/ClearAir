import { layersAdvice } from "../../../../lib/cold/level";
import type { CityPin } from "../../../../lib/cold/city-places";
import type { ExploreFilter } from "../../../../lib/cold/directions";

export type MainActionKind = "details" | "shelter" | "explore";

export type MainActionInput = {
  hasSelectedPlace: boolean;
  night: boolean;
  feels: number | null;
};

/**
 * Pure decision for the primary button in MapSheet:
 * 1. A place is selected -> "details" ("See details")
 * 2. Night, or cold enough for layers -> "shelter" ("Find a shelter")
 * 3. Otherwise -> "explore" ("Explore nearby")
 */
export function chooseMainAction({ hasSelectedPlace, night, feels }: MainActionInput): MainActionKind {
  if (hasSelectedPlace) return "details";
  if (night || layersAdvice(feels)) return "shelter";
  return "explore";
}

export function matchesExploreFilter(spot: CityPin, filter: ExploreFilter): boolean {
  if (filter === "explore") return true;
  if (filter === "parks") return spot.kind === "park";
  if (filter === "transit") return spot.kind === "metro" || spot.kind === "railway";
  if (filter === "shelters") return !!spot.shelter;
  return spot.kind === "culture" || spot.kind === "landmark" || spot.kind === "gurdwara";
}

export type PlacedMarker = { spot: CityPin; point: [number, number] };

/**
 * Scene markers for the active category:
 * - Selected place always stays first and visible.
 * - In "explore", shelters come first, then nearest places.
 * - In any other category, only places in that category (plus selected place) appear.
 */
export function selectSceneMarkers(
  all: readonly PlacedMarker[],
  filter: ExploreFilter,
  focus: { x: number; z: number },
  selectedId?: string,
  maxRadius = 355,
): PlacedMarker[] {
  const dist = (p: [number, number]) => Math.hypot(p[0] - focus.x, p[1] - focus.z);
  const inRange = all.filter(({ spot, point }) => spot.id === selectedId || dist(point) < maxRadius);
  const filtered = inRange.filter(({ spot }) => spot.id === selectedId || matchesExploreFilter(spot, filter));
  return filtered.sort((a, b) => {
    const aSel = Number(a.spot.id === selectedId);
    const bSel = Number(b.spot.id === selectedId);
    if (aSel !== bSel) return bSel - aSel;
    if (filter === "explore") {
      const aSh = Number(Boolean(a.spot.shelter));
      const bSh = Number(Boolean(b.spot.shelter));
      if (aSh !== bSh) return bSh - aSh;
    }
    return dist(a.point) - dist(b.point);
  });
}
