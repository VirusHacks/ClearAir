import { connection } from "next/server";
import { askConfigFromEnv, ASK_MAX_BODY_BYTES } from "@/lib/ask/config";
import { askEngine } from "@/lib/ask/engine";
import { askResponse } from "@/lib/ask/handler";
import { winterFixture } from "@/lib/cold/dev-fixture";
import { winterResponse } from "@/lib/cold/handler";
import { localShelters } from "@/lib/cold/local-shelters";
import { WARM_PLACES } from "@/lib/cold/warm";
import { localSnapshot } from "@/lib/live-data/local-pipeline";
import { devFixture } from "@/lib/plan/dev-fixture";
import { tripResponse } from "@/lib/plan/handler";

/**
 * Ask ClearAir for local development, with the same contract as the AWS
 * `POST /v1/ask` (see lib/ask/handler.ts):
 *
 *   { text } or { audio: base64 WAV }, optional { lang, at, speak }
 *
 * With AEROSCOPE_API_URL set it forwards to that API. Otherwise it answers
 * here with GEMINI_API_KEY / SARVAM_API_KEY from .env.local and ASK_MODE.
 * Nothing is stored, and the question is never logged.
 *
 * Development only: `"fixture": "poor"` (or another plan fixture) answers trips
 * and shelters from test data, labelled as such.
 */
export async function POST(request: Request) {
  await connection();
  const headers = { "cache-control": "no-store" };
  const text = await request.text();
  if (Buffer.byteLength(text) > ASK_MAX_BODY_BYTES) return Response.json({ error: "Request body too large" }, { status: 413, headers });
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return Response.json({ error: "Body must be JSON" }, { status: 400, headers });
  }

  const now = new Date();
  const fixtureName = body && typeof body === "object" && typeof (body as { fixture?: unknown }).fixture === "string" ? (body as { fixture: string }).fixture : undefined;
  const query = fixtureName ? { fixture: fixtureName } : {};
  const planFixture = devFixture(query, process.env.NODE_ENV, now);
  const coldFixture = winterFixture(query, process.env.NODE_ENV, now);
  const cold = coldFixture && !("error" in coldFixture) ? coldFixture : null;
  // "cold-wave" exists only for winter; trips then use its air snapshot.
  const tripFixture = planFixture && !("error" in planFixture) ? planFixture : cold ? { snapshot: cold.snapshot, test: cold.test } : null;
  if (fixtureName && !tripFixture) return Response.json({ error: (coldFixture as { error: string }).error }, { status: 400, headers });

  const apiUrl = process.env.AEROSCOPE_API_URL?.trim().replace(/\/$/, "");
  if (apiUrl && !fixtureName) {
    try {
      const res = await fetch(`${apiUrl}/v1/ask`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: text,
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(30000),
      });
      if (res.ok || res.status === 400 || res.status === 503) return Response.json(await res.json(), { status: res.status, headers });
    } catch {
      // Fetch errors can carry the request: never logged.
    }
    return Response.json({ error: "Ask ClearAir is unavailable right now. Please use the buttons below." }, { status: 503, headers });
  }

  const config = askConfigFromEnv(process.env, { gemini: process.env.GEMINI_API_KEY, sarvam: process.env.SARVAM_API_KEY });
  const { status, body: answer } = await askResponse(body, {
    now,
    engine: askEngine(config),
    trip: (q) => tripResponse(q, { now, test: tripFixture?.test, snapshot: async () => tripFixture?.snapshot ?? localSnapshot("delhi") }),
    winter: (q) =>
      winterResponse(q, {
        now,
        snapshot: async () => cold?.snapshot ?? localSnapshot("delhi"),
        shelters: async () => cold?.shelters ?? localShelters(now),
        warm: WARM_PLACES,
        ...(cold ? { test: cold.test } : {}),
      }),
    onError: (step, provider, err) => {
      // Step, provider and error name only: never the question.
      console.warn(`[ask] ${step} failed (${provider}): ${(err as Error)?.message ?? "Error"}`);
    },
    ...(tripFixture ? { test: tripFixture.test } : {}),
  });
  return Response.json(answer, { status, headers });
}
