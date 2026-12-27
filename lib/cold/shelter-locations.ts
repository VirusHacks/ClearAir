/**
 * Where each DUSIB shelter is: DUSIB's own map point first, and, where DUSIB
 * gives none, a pin a person approved on the development review page
 * (/dev/shelters, data/shelter-location-reviews.json). A suggestion that has
 * not been approved is never used.
 */
import dusibFile from "../../data/delhi-shelter-locations.json";
import reviewsFile from "../../data/shelter-location-reviews.json";
import type { GeoPoint } from "../../types/api";

export interface LocationReview {
  decision: "approved" | "rejected";
  point: GeoPoint;
  method: "sibling" | "map-search";
  decidedAt: string;
  /** What the reviewer saw: the suggestion's reason. */
  reason: string;
}

export interface ReviewsFile {
  about: string;
  reviews: Record<string, LocationReview>;
}

/** DUSIB's points, with approved reviews filling only the shelters DUSIB doesn't place. */
export function trustedLocations(
  dusib: Record<number, GeoPoint | null>,
  reviews: Record<string, LocationReview>,
): Record<number, GeoPoint | null> {
  const out: Record<number, GeoPoint | null> = { ...dusib };
  for (const [nsid, r] of Object.entries(reviews)) {
    const id = Number(nsid);
    if (r.decision === "approved" && !out[id]) out[id] = r.point;
  }
  return out;
}

export const SHELTER_LOCATIONS = trustedLocations(
  dusibFile.locations as unknown as Record<number, GeoPoint | null>,
  (reviewsFile as unknown as ReviewsFile).reviews,
);
