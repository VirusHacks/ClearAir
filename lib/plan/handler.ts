/**
 * The trip endpoint, independent of the server it runs in: GET /api/trip
 * (Next.js, local development) and GET /v1/trip (AWS Lambda) both call this
 * with their own snapshot loader and road router, so they give the same answer.
 *
 * Coordinates are never logged: failures are reported by stage and error only.
 */
import type { GeoPoint } from "../../types/api";
import type { LiveSnapshot } from "../../types/live";
import type { TripMode } from "./config";
import { glanceText } from "./copy";
import { DELHI_METRO } from "./metro";
import { parseTripQuery } from "./request";
import { planTrip } from "./trip";
import type { RoutedPath, TripAnswer } from "./types";

export interface TripDeps {
  now: Date;
  /** The latest Delhi snapshot; null or a rejection means no live data. */
  snapshot: () => Promise<LiveSnapshot | null>;
  /** A road route for road modes; absent, null or a rejection means a straight line. */
  road?: (from: GeoPoint, to: GeoPoint, mode: TripMode) => Promise<RoutedPath | null>;
  /** Development fixtures only: labels the answer as test data. */
  test?: { fixture: string; label: string };
  /** Told which step failed and why. Never given the trip. */
  onError?: (stage: "snapshot" | "route", err: unknown) => void;
}

export async function tripResponse(
  query: Readonly<Record<string, string | undefined>>,
  deps: TripDeps,
): Promise<{ status: 200; body: TripAnswer } | { status: 400; body: { error: string } }> {
  const parsed = parseTripQuery(query, deps.now);
  if (!parsed.ok) return { status: 400, body: { error: parsed.error } };
  const { from, to, mode } = parsed.value;

  const [snapshot, road] = await Promise.all([
    deps.snapshot().catch((err: unknown) => {
      deps.onError?.("snapshot", err);
      return null;
    }),
    mode !== "metro" && deps.road
      ? deps.road(from, to, mode).catch((err: unknown) => {
          deps.onError?.("route", err);
          return null;
        })
      : Promise.resolve(null),
  ]);

  const answer = planTrip({ ...parsed.value, now: deps.now, snapshot, metro: DELHI_METRO, road });
  if (deps.test) answer.test = deps.test;
  answer.glance = glanceText(answer);
  return { status: 200, body: answer };
}

/** Validate before crossing the API boundary and drop unrelated URL parameters. */
export function backendTripQuery(query: Record<string, string>, now: Date): URLSearchParams | null {
  if (!parseTripQuery(query, now).ok) return null;
  const result = new URLSearchParams();
  for (const key of ["from", "to", "mode", "leave", "purpose"]) {
    if (query[key]) result.set(key, query[key]);
  }
  return result;
}
