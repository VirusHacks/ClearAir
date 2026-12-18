/**
 * A trip as legs, each in one mode. Road modes use the road route when one is
 * given (Amazon Location), else a straight line stretched to a street
 * distance. Metro is a walk to the nearest station, the ride, and a walk from
 * the station nearest the destination.
 */
import { distanceKm } from "../geo";
import type { GeoPoint } from "../../types/api";
import { BUS_TIME_FACTOR, METRO_WAIT_MIN, OPEN_MODES, SPEED_KMH, STRAIGHT_LINE_DETOUR, type TripMode } from "./config";
import type { Leg, MetroStation, RoutedPath, RouteProvider } from "./types";

export function nearestMetro(p: GeoPoint, stations: readonly MetroStation[]): { station: MetroStation; km: number } | null {
  let best: { station: MetroStation; km: number } | null = null;
  for (const station of stations) {
    const km = distanceKm(p, station);
    if (!best || km < best.km) best = { station, km };
  }
  return best;
}

function straightLeg(mode: TripMode, a: GeoPoint, b: GeoPoint, extra: Partial<Leg> = {}): Leg {
  const km = distanceKm(a, b) * STRAIGHT_LINE_DETOUR;
  return { mode, open: OPEN_MODES.includes(mode), path: [a, b], distanceKm: km, minutes: (km * 60) / SPEED_KMH[mode], ...extra };
}

const point = (s: MetroStation): GeoPoint => ({ lat: s.lat, lon: s.lon });

export function buildLegs(input: {
  from: GeoPoint;
  to: GeoPoint;
  mode: TripMode;
  metro: readonly MetroStation[];
  road?: RoutedPath | null;
}): { legs: Leg[]; route: RouteProvider } {
  const { from, to, mode, metro, road } = input;

  if (mode === "metro") {
    const a = nearestMetro(from, metro);
    const b = nearestMetro(to, metro);
    if (!a || !b || a.station === b.station) return { legs: [straightLeg("walk", from, to)], route: "straight-line" };
    const ride = straightLeg("metro", point(a.station), point(b.station), { fromStation: a.station.name, toStation: b.station.name });
    return {
      legs: [
        straightLeg("walk", from, point(a.station), { toStation: a.station.name }),
        { ...ride, minutes: ride.minutes + METRO_WAIT_MIN },
        straightLeg("walk", point(b.station), to, { fromStation: b.station.name }),
      ],
      route: "straight-line",
    };
  }

  if (road && road.path.length >= 2) {
    const minutes = mode === "bus" ? road.minutes * BUS_TIME_FACTOR : road.minutes;
    return { legs: [{ mode, open: OPEN_MODES.includes(mode), path: road.path, distanceKm: road.distanceKm, minutes }], route: road.provider };
  }
  return { legs: [straightLeg(mode, from, to)], route: "straight-line" };
}
