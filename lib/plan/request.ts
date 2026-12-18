/**
 * The trip request, as both /api/trip (Next.js) and /v1/trip (AWS) accept it:
 *
 *   ?from=lat,lon&to=lat,lon&mode=walk|metro|bus|auto|twowheeler|car&leave=ISO
 *
 * Coordinates must already be rounded to 3 decimals (about 100 m) on the
 * device, and inside Delhi. These errors are for developers, not end users.
 */
import type { GeoPoint } from "../../types/api";
import { DELHI, inBox } from "../live-data/city";
import { DEFAULT_MODE, MAX_COORD_DECIMALS, MAX_LEAVE_AHEAD_H, TRIP_MODES, type TripMode } from "./config";

export interface TripRequest {
  from: GeoPoint;
  to: GeoPoint;
  mode: TripMode;
  /** Null: leave now. A past time is allowed (the answer is then for now). */
  leaveAt: Date | null;
  purpose?: "school";
}

export type Parsed<T> = { ok: true; value: T } | { ok: false; error: string };

const COORD = new RegExp(`^(-?\\d{1,3}(?:\\.\\d{1,${MAX_COORD_DECIMALS}})?),(-?\\d{1,3}(?:\\.\\d{1,${MAX_COORD_DECIMALS}})?)$`);
const ROUGH = /^-?\d{1,3}(?:\.\d+)?,-?\d{1,3}(?:\.\d+)?$/;

function point(name: string, raw: string | undefined): Parsed<GeoPoint> {
  if (!raw) return { ok: false, error: `${name} is required, as lat,lon` };
  const m = COORD.exec(raw);
  if (!m) {
    return ROUGH.test(raw)
      ? { ok: false, error: `${name} must be rounded to ${MAX_COORD_DECIMALS} decimal places (about 100 m) before it is sent` }
      : { ok: false, error: `${name} must be lat,lon` };
  }
  const p = { lat: Number(m[1]), lon: Number(m[2]) };
  if (!inBox(DELHI.bbox, p.lat, p.lon)) return { ok: false, error: `${name} is outside Delhi` };
  return { ok: true, value: p };
}

export function parseTripQuery(query: Readonly<Record<string, string | undefined>>, now: Date): Parsed<TripRequest> {
  const from = point("from", query.from);
  if (!from.ok) return from;
  const to = point("to", query.to);
  if (!to.ok) return to;

  const modeRaw = query.mode ?? DEFAULT_MODE;
  if (!(TRIP_MODES as readonly string[]).includes(modeRaw)) return { ok: false, error: `mode must be one of ${TRIP_MODES.join(", ")}` };

  let leaveAt: Date | null = null;
  if (query.leave) {
    const t = Date.parse(query.leave);
    if (!Number.isFinite(t) || !/^\d{4}-\d{2}-\d{2}T/.test(query.leave)) return { ok: false, error: "leave must be an ISO 8601 time" };
    if (t - now.getTime() > MAX_LEAVE_AHEAD_H * 3600_000) return { ok: false, error: `leave must be within ${MAX_LEAVE_AHEAD_H} h (the forecast does not go further)` };
    leaveAt = new Date(t);
  }
  if (query.purpose !== undefined && query.purpose !== "school") return { ok: false, error: "purpose must be school" };
  return { ok: true, value: { from: from.value, to: to.value, mode: modeRaw as TripMode, leaveAt, ...(query.purpose ? { purpose: query.purpose } : {}) } };
}
