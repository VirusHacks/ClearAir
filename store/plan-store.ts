"use client";

/**
 * The trip and what the map shows for it. The 3D scene only reads this store.
 *
 * - The trip (from, to, mode, leave time) is remembered on the device
 *   (localStorage), with coordinates rounded to 3 decimals (about 100 m)
 *   before they are kept or sent. Nothing else is persisted.
 * - The answer comes from /api/trip.
 * - The slider picks "now ↔ later today" (a forecast hour) or "today ↔ a
 *   clean day" (the same view at AQI 50).
 */
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { CLEAN_DAY_AQI, CLEAN_DAY_PM25 } from "../lib/design/tokens";
import { TRIP_MODES, type TripMode } from "../lib/plan/config";
import type { FogLevel, TimelineHour, TripAnswer } from "../lib/plan/types";
import type { GeoPoint } from "../types/api";

export interface TripInput {
  from: GeoPoint | null;
  to: GeoPoint | null;
  mode: TripMode;
  /** ISO time; null = leave now. */
  leaveAt: string | null;
}

/** "later": index into the answer's timeline (0 = now). "clean": 0 = today, 1 = a clean day. */
export interface SliderPosition {
  kind: "later" | "clean";
  index: number;
}

export interface AirView {
  basis: "now" | "forecast" | "clean";
  time: string;
  samples: TimelineHour["samples"];
  worst: TimelineHour["worst"];
  pm25: number | null;
  visibilityM: number | null;
  fogLevel: FogLevel;
}

const round3 = (v: number) => Math.round(v * 1000) / 1000;

export function roundPoint(p: GeoPoint): GeoPoint {
  return { lat: round3(p.lat), lon: round3(p.lon) };
}

/** The /api/trip query string, or null until both ends are set. */
export function tripQuery(t: TripInput, fixture?: string | null): string | null {
  if (!t.from || !t.to) return null;
  const f = roundPoint(t.from);
  const to = roundPoint(t.to);
  const q = new URLSearchParams({ from: `${f.lat},${f.lon}`, to: `${to.lat},${to.lon}`, mode: t.mode });
  if (t.leaveAt) q.set("leave", t.leaveAt);
  if (fixture) q.set("fixture", fixture);
  return q.toString();
}

const point = (raw: string | null): GeoPoint | null => {
  const m = raw ? /^(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)$/.exec(raw.trim()) : null;
  return m ? roundPoint({ lat: Number(m[1]), lon: Number(m[2]) }) : null;
};

/** A trip from the page URL (/app?from=lat,lon&to=lat,lon[&mode=…&fixture=…]): for testing until Stage 5's input. */
export function tripFromParams(params: URLSearchParams): { trip: Partial<TripInput>; fixture: string | null } | null {
  const from = point(params.get("from"));
  const to = point(params.get("to"));
  if (!from || !to) return null;
  const mode = params.get("mode");
  const trip: Partial<TripInput> = { from, to, ...((TRIP_MODES as readonly string[]).includes(mode ?? "") ? { mode: mode as TripMode } : {}) };
  return { trip, fixture: params.get("fixture") };
}

/** What the scene draws for a slider position. */
export function airView(answer: TripAnswer | null, slider: SliderPosition): AirView | null {
  if (!answer || answer.timeline.length === 0) return null;
  const now = answer.timeline[0];
  const view = (h: TimelineHour): AirView => ({ basis: h.basis, time: h.time, samples: h.samples, worst: h.worst, pm25: h.pm25, visibilityM: h.visibilityM, fogLevel: h.fogLevel });
  if (slider.kind === "clean") {
    if (slider.index < 1 || !now.worst || now.pm25 === null) return view(now);
    // The same view at AQI 50: an illustration of a clean day, not a forecast. Fog stays as it is.
    return {
      ...view(now),
      basis: "clean",
      samples: now.samples.map(() => ({ aqi: CLEAN_DAY_AQI, pm25: CLEAN_DAY_PM25 })),
      worst: { aqi: CLEAN_DAY_AQI, category: "Good" },
      pm25: CLEAN_DAY_PM25,
    };
  }
  return view(answer.timeline[Math.max(0, Math.min(answer.timeline.length - 1, Math.round(slider.index)))]);
}

interface PlanState {
  trip: TripInput;
  answer: TripAnswer | null;
  /** "empty": there is no trip to load yet. */
  status: "idle" | "empty" | "loading" | "ready" | "error";
  error: string | null;
  /** Development fixture name (from the page URL); the API refuses it outside development. */
  fixture: string | null;
  slider: SliderPosition;
  setTrip(patch: Partial<TripInput>): void;
  setFixture(name: string | null): void;
  setSlider(s: SliderPosition): void;
  load(): Promise<void>;
}

let inflight: AbortController | null = null;

export const usePlanStore = create<PlanState>()(
  persist(
    (set, get) => ({
      trip: { from: null, to: null, mode: "metro", leaveAt: null },
      answer: null,
      status: "idle",
      error: null,
      fixture: null,
      slider: { kind: "later", index: 0 },
      setTrip: (patch) =>
        set((s) => ({
          trip: {
            ...s.trip,
            ...patch,
            ...(patch.from ? { from: roundPoint(patch.from) } : {}),
            ...(patch.to ? { to: roundPoint(patch.to) } : {}),
          },
        })),
      setFixture: (fixture) => set({ fixture }),
      setSlider: (slider) => set({ slider }),
      load: async () => {
        inflight?.abort();
        const q = tripQuery(get().trip, get().fixture);
        if (!q) {
          set({ status: "empty", answer: null, error: null });
          return;
        }
        const ctrl = new AbortController();
        inflight = ctrl;
        set({ status: "loading", answer: null, error: null });
        try {
          const res = await fetch(`/api/trip?${q}`, { cache: "no-store", signal: ctrl.signal });
          const body = (await res.json()) as TripAnswer | { error: string };
          if (ctrl.signal.aborted) return;
          if (!res.ok || "error" in body) throw new Error("error" in body ? body.error : `HTTP ${res.status}`);
          set({ answer: body, status: "ready", slider: { kind: "later", index: 0 } });
        } catch (err) {
          if (ctrl.signal.aborted) return;
          set({ status: "error", error: err instanceof Error ? err.message : String(err) });
        }
      },
    }),
    {
      name: "clearair-trip",
      version: 1,
      // window.localStorage: on the server there is none (Node 26 has its own localStorage global; not that).
      storage: createJSONStorage(() => window.localStorage),
      // Only the trip is remembered, with coordinates already rounded.
      partialize: (s) => ({ trip: { ...s.trip, from: s.trip.from && roundPoint(s.trip.from), to: s.trip.to && roundPoint(s.trip.to) } }),
    },
  ),
);
