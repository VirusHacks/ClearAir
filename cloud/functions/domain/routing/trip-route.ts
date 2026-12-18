/**
 * Road routes for /v1/trip, from the existing Amazon Location provider
 * (Routes V2 CalculateRoutes). Amazon Location has Car, Pedestrian and
 * Scooter modes: auto-rickshaws and two-wheelers use Scooter (similar speeds
 * and road access in Delhi), cars and buses use Car (lib/plan slows the bus).
 * Metro trips are not routed by road.
 */
import type { TripDeps } from "../../../../lib/plan/handler";
import type { TripMode } from "../../../../lib/plan/config";
import type { TravelMode } from "../../../../types/api";
import type { RoutingProvider } from "./types";

const TRAVEL: Readonly<Record<Exclude<TripMode, "metro">, TravelMode>> = { walk: "walk", auto: "cycle", twowheeler: "cycle", car: "motor", bus: "motor" };

export function amazonTripRouter(provider: RoutingProvider): NonNullable<TripDeps["road"]> {
  return async (from, to, mode) => {
    if (mode === "metro") return null;
    // The ids only label the candidate; they must not carry the coordinates.
    const [first] = await provider.candidates({ fromZoneId: "trip-from", toZoneId: "trip-to", origin: from, destination: to, mode: TRAVEL[mode], plannedZoneIds: [] });
    if (!first || first.geometry.length < 2) return null;
    return {
      provider: "amazon-location",
      path: first.geometry.map(([lon, lat]) => ({ lat, lon })),
      distanceKm: first.distanceMeters / 1000,
      minutes: first.durationSeconds / 60,
    };
  };
}
