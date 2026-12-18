import { connection } from "next/server";
import { localSnapshot } from "@/lib/live-data/local-pipeline";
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
 */
export async function GET(request: Request) {
  await connection();
  const query = Object.fromEntries(new URL(request.url).searchParams);
  const apiUrl = process.env.AEROSCOPE_API_URL?.trim().replace(/\/$/, "");
  const { status, body } = await tripResponse(query, {
    now: new Date(),
    snapshot: async () => {
      if (!apiUrl) return localSnapshot("delhi");
      const res = await fetch(`${apiUrl}/v1/air/live?city=delhi`, { cache: "no-store", signal: AbortSignal.timeout(5000) });
      if (!res.ok) throw new Error(`AWS live endpoint responded ${res.status}`);
      return (await res.json()) as LiveSnapshot;
    },
  });
  return Response.json(body, { status, headers: { "cache-control": "no-store" } });
}
