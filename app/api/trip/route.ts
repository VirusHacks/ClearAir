import { connection } from "next/server";
import { localSnapshot } from "@/lib/live-data/local-pipeline";
import { devFixture } from "@/lib/plan/dev-fixture";
import { tripResponse } from "@/lib/plan/handler";
import type { LiveSnapshot } from "@/types/live";

/**
 * The trip answer for local development, with the same contract as the AWS
 * `GET /v1/trip`:
 *
 *   /api/trip?from=lat,lon&to=lat,lon&mode=walk|metro|bus|auto|twowheeler|car&leave=ISO
 *
 * Coordinates arrive already rounded to 3 decimals and are never stored or
 * logged. The snapshot comes from the AWS API when AEROSCOPE_API_URL is set,
 * else from the local pipeline. The route is a straight line here; Amazon
 * Location routing runs only in AWS.
 *
 * Development only: `&fixture=clean|poor|very-poor|very-poor-fog` answers from
 * a fixture (lib/plan/fixtures.ts), labelled as test data. Refused in a
 * production build.
 */
export async function GET(request: Request) {
  await connection();
  const query = Object.fromEntries(new URL(request.url).searchParams);
  const apiUrl = process.env.AEROSCOPE_API_URL?.trim().replace(/\/$/, "");
  const now = new Date();
  const fixture = devFixture(query, process.env.NODE_ENV, now);
  if (fixture && "error" in fixture) return Response.json({ error: fixture.error }, { status: 400, headers: { "cache-control": "no-store" } });
  const { status, body } = await tripResponse(query, {
    now,
    test: fixture?.test,
    snapshot: async () => {
      if (fixture) return fixture.snapshot;
      if (!apiUrl) return localSnapshot("delhi");
      const res = await fetch(`${apiUrl}/v1/air/live?city=delhi`, { cache: "no-store", signal: AbortSignal.timeout(5000) });
      if (!res.ok) throw new Error(`AWS live endpoint responded ${res.status}`);
      return (await res.json()) as LiveSnapshot;
    },
  });
  return Response.json(body, { status, headers: { "cache-control": "no-store" } });
}
