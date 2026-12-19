/**
 * The Next.js side of the winter endpoints (local development), with the same
 * contract as the AWS /v1/winter… routes. With AEROSCOPE_API_URL set it
 * forwards to that API; otherwise it answers from the local pipeline and the
 * daily DUSIB copy. Coordinates are never logged.
 */
import { connection } from "next/server";
import { localSnapshot } from "../live-data/local-pipeline";
import { winterFixture } from "./dev-fixture";
import { cityWinterResponse, sheltersResponse, winterResponse, type WinterDeps } from "./handler";
import { localShelters } from "./local-shelters";
import { WARM_PLACES } from "./warm";

type Kind = "winter" | "city" | "shelters";
const PATHS: Record<Kind, string> = { winter: "/v1/winter", city: "/v1/winter/city", shelters: "/v1/winter/shelters" };

export function winterRoute(kind: Kind) {
  return async function GET(request: Request) {
    await connection();
    const headers = { "cache-control": "no-store" };
    const query = Object.fromEntries(new URL(request.url).searchParams);
    const now = new Date();
    const fixture = winterFixture(query, process.env.NODE_ENV, now);
    if (fixture && "error" in fixture) return Response.json({ error: fixture.error }, { status: 400, headers });
    const apiUrl = process.env.AEROSCOPE_API_URL?.trim().replace(/\/$/, "");
    if (apiUrl && !fixture) {
      const params = kind === "winter" && query.at ? `?${new URLSearchParams({ at: query.at })}` : "";
      try {
        const res = await fetch(`${apiUrl}${PATHS[kind]}${params}`, { cache: "no-store", redirect: "error", signal: AbortSignal.timeout(10000) });
        if (res.ok || res.status === 400) return Response.json(await res.json(), { status: res.status, headers });
      } catch {
        // Fetch errors can contain the point: never logged.
      }
      return Response.json({ error: "Winter API unavailable" }, { status: 503, headers });
    }
    const deps: WinterDeps = {
      now,
      snapshot: async () => fixture?.snapshot ?? localSnapshot("delhi"),
      shelters: async () => fixture?.shelters ?? localShelters(now),
      warm: WARM_PLACES,
      ...(fixture ? { test: fixture.test } : {}),
    };
    if (kind === "city") return Response.json(await cityWinterResponse(deps), { headers });
    if (kind === "shelters") return Response.json(await sheltersResponse(deps), { headers });
    const { status, body } = await winterResponse(query, deps);
    return Response.json(body, { status, headers });
  };
}
