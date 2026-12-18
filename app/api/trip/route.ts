import { connection } from "next/server";
import { localSnapshot } from "@/lib/live-data/local-pipeline";
import { devFixture } from "@/lib/plan/dev-fixture";
import { backendTripQuery, tripResponse } from "@/lib/plan/handler";

/**
 * The trip answer for local development, with the same contract as the AWS
 * `GET /v1/trip`:
 *
 *   /api/trip?from=lat,lon&to=lat,lon&mode=walk|metro|bus|auto|twowheeler|car&leave=ISO
 *
 * Coordinates arrive already rounded to 3 decimals and are never stored or
 * logged. With a configured API the watch and web use the same route and
 * answer. An unconfigured development server uses the local pipeline.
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
  const headers = { "cache-control": "no-store" };
  if (apiUrl && !fixture) {
    const params = backendTripQuery(query, now);
    if (!params) return Response.json({ error: "Invalid trip" }, { status: 400, headers });
    try {
      const result = await fetch(`${apiUrl}/v1/trip?${params}`, {
        cache: "no-store", redirect: "error", signal: AbortSignal.timeout(10000),
      });
      if (result.ok) return Response.json(await result.json(), { headers });
    } catch {
      // Avoid logging fetch errors, which can contain the full trip URL.
    }
    return Response.json({ error: "Trip API unavailable" }, { status: 503, headers });
  }
  const { status, body } = await tripResponse(query, {
    now, test: fixture?.test, snapshot: async () => fixture?.snapshot ?? localSnapshot("delhi"),
  });
  return Response.json(body, { status, headers });
}
