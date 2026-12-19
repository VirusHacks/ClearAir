/**
 * Development only: `?fixture=cold-wave` (or any air fixture name) answers the
 * winter endpoints from a fixed cold wave and the trimmed DUSIB fixture, so the
 * screens can be checked on a mild day. Refused outside development; labelled
 * as test data.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { LiveSnapshot } from "../../types/live";
import { TEST_DATA_LABEL } from "../plan/copy";
import { DEV_FIXTURES, fixtureSnapshot } from "../plan/fixtures";
import { DISTRICTS } from "./districts";
import { parseOccupancyReport } from "./dusib";
import { mergeShelters, type ShelterData } from "./shelters";

const NAMES = ["cold-wave", ...DEV_FIXTURES] as const;

/** Fixture shelters sit at public places in central Delhi, not at DUSIB's real points. */
const FIXTURE_POINTS = [
  { lat: 28.642, lon: 77.239 }, { lat: 28.66, lon: 77.21 }, { lat: 28.589, lon: 77.256 }, { lat: 28.6, lon: 77.22 },
  { lat: 28.63, lon: 77.25 }, null, { lat: 28.65, lon: 77.19 }, { lat: 28.62, lon: 77.27 }, { lat: 28.57, lon: 77.24 }, null, null, null,
];

export function winterFixture(query: Readonly<Record<string, string | undefined>>, nodeEnv: string | undefined, now: Date):
  | { snapshot: LiveSnapshot; shelters: ShelterData; test: { fixture: string; label: string } }
  | { error: string }
  | null {
  const name = query.fixture;
  if (name === undefined) return null;
  if (nodeEnv !== "development") return { error: "fixture is available only in development" };
  if (!(NAMES as readonly string[]).includes(name)) return { error: `fixture must be one of ${NAMES.join(", ")}` };
  const base = fixtureSnapshot(name === "cold-wave" ? "very-poor" : (name as (typeof DEV_FIXTURES)[number]), now);
  const hour = Math.floor(now.getTime() / 3600_000) * 3600_000;
  const snapshot: LiveSnapshot = {
    ...base,
    cold: {
      kind: "forecast", source: "open-meteo", issuedAt: now.toISOString(),
      points: DISTRICTS.map((d) => ({
        id: d.id, at: d.centroid, minTonightC: 3,
        hourly: Array.from({ length: 12 }, (_, i) => ({ time: new Date(hour + i * 3600_000).toISOString(), tempC: 6 - i * 0.25, feelsLikeC: 3 - i * 0.25, windMs: 2 })),
      })),
    },
  };
  // The website runs from the repo root, the local API from cloud/.
  const file = ["lib/cold/fixtures/dusib-index.html", "../lib/cold/fixtures/dusib-index.html"].map((p) => join(process.cwd(), p)).find((p) => existsSync(p))!;
  const report = parseOccupancyReport(readFileSync(file, "utf8"));
  const locations = Object.fromEntries(report.shelters.map((s, i) => [s.nsid, FIXTURE_POINTS[i] ?? null]));
  return { snapshot, shelters: mergeShelters(report, locations, now.toISOString()), test: { fixture: name, label: TEST_DATA_LABEL } };
}
