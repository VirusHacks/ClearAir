/**
 * The air on a trip: the worst value, the time-weighted average and the open
 * minutes. Any point without a station-based value (Low or Unavailable)
 * leaves the trip without a value, so it can never produce advice.
 */
import type { GeoPoint } from "../../types/api";
import { SAMPLE_SPACING_M } from "./config";
import { samplePolyline } from "./sampling";
import { ADVICE_LEVELS, EVIDENCE_RANK, type EvidenceLevel, type Leg, type PointAir } from "./types";

export interface TimedPoint {
  at: GeoPoint;
  /** Minutes of the trip this point stands for. */
  minutes: number;
  open: boolean;
}

export interface Sample extends TimedPoint {
  air: PointAir;
}

export interface TripSummary {
  evidence: EvidenceLevel;
  worst: number | null;
  average: number | null;
  /** Low evidence only: the worst value on the route including estimates, for "Why?". */
  estimate: { aqi: number; basis: "model" | "far-stations" } | null;
}

/** Points every 500 m along every leg, each carrying its share of the leg's minutes. */
export function sampleLegs(legs: readonly Leg[]): TimedPoint[] {
  return legs.flatMap((leg) => {
    const pts = samplePolyline(leg.path, SAMPLE_SPACING_M);
    const total = pts.reduce((a, p) => a + p.weightKm, 0);
    return pts.map((p) => ({ at: p.at, open: leg.open, minutes: total > 0 ? (leg.minutes * p.weightKm) / total : leg.minutes / pts.length }));
  });
}

export function openMinutes(legs: readonly Leg[]): number {
  return legs.filter((l) => l.open).reduce((a, l) => a + l.minutes, 0);
}

export function summarize(samples: readonly Sample[]): TripSummary {
  const evidence = samples.reduce<EvidenceLevel>((weakest, s) => (EVIDENCE_RANK[s.air.evidence] < EVIDENCE_RANK[weakest] ? s.air.evidence : weakest), "high");
  if (samples.length === 0) return { evidence: "unavailable", worst: null, average: null, estimate: null };

  if (!ADVICE_LEVELS.includes(evidence)) {
    if (evidence === "unavailable") return { evidence, worst: null, average: null, estimate: null };
    const values = samples.map((s) => s.air.aqi ?? s.air.estimate?.aqi ?? 0);
    const basis = samples.some((s) => s.air.estimate?.basis === "model") ? "model" : "far-stations";
    return { evidence, worst: null, average: null, estimate: { aqi: Math.max(...values), basis } };
  }

  const values = samples.map((s) => s.air.aqi!);
  const minutes = samples.reduce((a, s) => a + s.minutes, 0);
  const average = minutes > 0 ? samples.reduce((a, s) => a + s.air.aqi! * s.minutes, 0) / minutes : values.reduce((a, v) => a + v, 0) / values.length;
  return { evidence, worst: Math.max(...values), average: Math.round(average), estimate: null };
}
