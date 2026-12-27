import { connection } from "next/server";
import { askConfigFromEnv } from "@/lib/ask/config";
import { askEngine } from "@/lib/ask/engine";
import { winterFixture } from "@/lib/cold/dev-fixture";
import { localSnapshot } from "@/lib/live-data/local-pipeline";
import { devFixture } from "@/lib/plan/dev-fixture";
import { tripResponse } from "@/lib/plan/handler";
import { memoryCache, SPEAK_MAX_BODY_BYTES, speakResponse, speechVoice } from "@/lib/speak/handler";

/**
 * A ClearAir warning read aloud, with the same contract as the AWS
 * `POST /v1/speak` (see lib/speak/handler.ts):
 *
 *   { kind: "cold", district, lang } or { kind: "trip", from, to, mode, leave?, lang }
 *
 * With AEROSCOPE_API_URL set it forwards to that API. Otherwise it answers
 * here with SARVAM_API_KEY / GEMINI_API_KEY from .env.local, caching recordings
 * in memory. It never reads text it was sent, and nothing is logged.
 *
 * Development only: `"fixture"` speaks the warning for that test fixture.
 */
const cache = memoryCache();

export async function POST(request: Request) {
  await connection();
  const headers = { "cache-control": "no-store" };
  const raw = await request.text();
  if (Buffer.byteLength(raw) > SPEAK_MAX_BODY_BYTES) return Response.json({ error: "Request body too large" }, { status: 413, headers });
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return Response.json({ error: "Body must be JSON" }, { status: 400, headers });
  }

  const now = new Date();
  const fixtureName = body && typeof body === "object" && typeof (body as { fixture?: unknown }).fixture === "string" ? (body as { fixture: string }).fixture : undefined;
  const query = fixtureName ? { fixture: fixtureName } : {};
  const planFixture = devFixture(query, process.env.NODE_ENV, now);
  const coldFixture = winterFixture(query, process.env.NODE_ENV, now);
  const cold = coldFixture && !("error" in coldFixture) ? coldFixture : null;
  const tripFixture = planFixture && !("error" in planFixture) ? planFixture : cold ? { snapshot: cold.snapshot, test: cold.test } : null;
  if (fixtureName && !tripFixture) return Response.json({ error: (coldFixture as { error: string }).error }, { status: 400, headers });

  const apiUrl = process.env.AEROSCOPE_API_URL?.trim().replace(/\/$/, "");
  if (apiUrl && !fixtureName) {
    try {
      const res = await fetch(`${apiUrl}/v1/speak`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: raw,
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(30000),
      });
      if (res.ok || res.status === 400 || res.status === 503) return Response.json(await res.json(), { status: res.status, headers });
    } catch {
      // Network errors only: fall through to "unavailable".
    }
    return Response.json({ error: "Speech isn't available right now." }, { status: 503, headers });
  }

  const config = askConfigFromEnv(process.env, { gemini: process.env.GEMINI_API_KEY, sarvam: process.env.SARVAM_API_KEY });
  const { status, body: answer } = await speakResponse(body, {
    now,
    speakers: askEngine(config).speak,
    voice: speechVoice(config),
    // The same data as the screens: winter fixtures carry a cold forecast, trip fixtures may not.
    snapshot: async () => cold?.snapshot ?? localSnapshot("delhi"),
    trip: (q) => tripResponse(q, { now, snapshot: async () => tripFixture?.snapshot ?? localSnapshot("delhi"), ...(tripFixture ? { test: tripFixture.test } : {}) }),
    cache,
    onError: (step, provider, err) => console.warn(`[speak] ${step} failed (${provider}): ${(err as Error)?.name ?? "Error"}`),
  });
  return Response.json(answer, { status, headers });
}
