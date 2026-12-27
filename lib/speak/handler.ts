/**
 * POST /speak: a ClearAir warning, read aloud. Shared by the website route
 * and the Lambda.
 *
 *   { kind: "cold", district: "south-delhi", lang: "en" | "hi" }
 *   { kind: "trip", from: "lat,lon", to: "lat,lon", mode, leave?, lang }
 *
 * The caller says only *which* warning. The server writes the sentence from
 * its own current data (lib/speak/warnings.ts) and never reads text it was
 * sent, so it cannot be used as a free voice service or made to say anything.
 * The finished audio is cached by a hash of the voice and the text, so the
 * same warning is paid for once. Nothing about the caller is stored or logged.
 */
import { createHash } from "node:crypto";
import type { LiveSnapshot } from "../../types/live";
import type { AskConfig } from "../ask/config";
import type { Speaker } from "../ask/providers/types";
import type { Lang } from "../cold/copy";
import { coldFor } from "../cold/handler";
import { DISTRICTS } from "../cold/districts";
import type { TripAnswer } from "../plan/types";
import { coldWarning, SPEAK_MAX_TEXT_CHARS, tripWarning } from "./warnings";

/** Inside the Lambda's 28 s and API Gateway's 30 s, with room for the cache. */
export const SPEAK_TOTAL_BUDGET_MS = 20_000;
export const SPEAK_STEP_TIMEOUT_MS = 12_000;
const MIN_ATTEMPT_MS = 1_500;
export const SPEAK_MAX_BODY_BYTES = 4_096;

export type SpeakRequest =
  | { kind: "cold"; district: string; lang: Lang }
  | { kind: "trip"; query: Record<string, string>; lang: Lang };

export interface SpeechCache {
  get(key: string): Promise<{ wav: Uint8Array; engine: string } | null>;
  put(key: string, value: { wav: Uint8Array; engine: string }): Promise<void>;
}

export interface SpeakDeps {
  now: Date;
  speakers: Speaker[];
  /** The voice settings, part of the cache key: a new voice is a new recording. */
  voice: string;
  snapshot: () => Promise<LiveSnapshot | null>;
  trip: (query: Record<string, string>) => Promise<{ status: 200; body: TripAnswer } | { status: 400; body: { error: string } }>;
  cache?: SpeechCache;
  budgetMs?: number;
  onError?: (step: "speak" | "cache" | "snapshot", provider: string, err: unknown) => void;
}

export interface SpeakAnswer {
  version: 1;
  generatedAt: string;
  kind: "cold" | "trip";
  lang: Lang;
  /** Exactly what is spoken, for captions. */
  text: string;
  audio: { mimeType: "audio/wav"; data: string };
  engine: string;
  cached: boolean;
}

type SpeakResult =
  | { status: 200; body: SpeakAnswer }
  | { status: 400; body: { error: string } }
  /** Speech failed: the text still comes back so the screen can show it. */
  | { status: 503; body: { error: string; text: string; lang: Lang } };

const DISTRICT_IDS = new Set(DISTRICTS.map((d) => d.id));
const TRIP_KEYS = ["from", "to", "mode", "leave"] as const;

export function parseSpeakBody(raw: unknown): { ok: true; value: SpeakRequest } | { ok: false; error: string } {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { ok: false, error: "Body must be a JSON object" };
  const b = raw as Record<string, unknown>;
  if (b.lang !== undefined && b.lang !== "en" && b.lang !== "hi") return { ok: false, error: "lang must be en or hi" };
  const lang: Lang = b.lang === "hi" ? "hi" : "en";
  if ("text" in b) return { ok: false, error: "ClearAir reads only its own warnings: send kind, not text" };
  if (b.kind === "cold") {
    if (typeof b.district !== "string" || !DISTRICT_IDS.has(b.district)) return { ok: false, error: "district must be a Delhi district id" };
    return { ok: true, value: { kind: "cold", district: b.district, lang } };
  }
  if (b.kind === "trip") {
    const query: Record<string, string> = {};
    for (const k of TRIP_KEYS) {
      const v = b[k];
      if (v === undefined || v === null || v === "") continue;
      if (typeof v !== "string" || v.length > 40) return { ok: false, error: `${k} must be a short string` };
      query[k] = v;
    }
    return { ok: true, value: { kind: "trip", query, lang } };
  }
  return { ok: false, error: "kind must be cold or trip" };
}

export const speechKey = (voice: string, lang: Lang, text: string) =>
  createHash("sha256").update(`${voice}\n${lang}\n${text}`).digest("hex");

async function warningText(req: SpeakRequest, deps: SpeakDeps): Promise<{ ok: true; text: string } | { ok: false; error: string }> {
  if (req.kind === "cold") {
    const district = DISTRICTS.find((d) => d.id === req.district)!;
    const snapshot = await deps.snapshot().catch((err: unknown) => (deps.onError?.("snapshot", "air", err), null));
    return { ok: true, text: coldWarning(coldFor(snapshot, district.id, deps.now), district, req.lang) };
  }
  const res = await deps.trip(req.query);
  if (res.status !== 200) return { ok: false, error: res.body.error };
  return { ok: true, text: tripWarning(res.body, req.lang) };
}

export async function speakResponse(raw: unknown, deps: SpeakDeps): Promise<SpeakResult> {
  const deadline = Date.now() + (deps.budgetMs ?? SPEAK_TOTAL_BUDGET_MS);
  const parsed = parseSpeakBody(raw);
  if (!parsed.ok) return { status: 400, body: { error: parsed.error } };
  const req = parsed.value;
  const built = await warningText(req, deps);
  if (!built.ok) return { status: 400, body: { error: built.error } };
  const text = built.text.slice(0, SPEAK_MAX_TEXT_CHARS);
  const base = { version: 1 as const, generatedAt: deps.now.toISOString(), kind: req.kind, lang: req.lang, text };
  const key = speechKey(deps.voice, req.lang, text);

  const hit = await deps.cache?.get(key).catch((err: unknown) => (deps.onError?.("cache", "get", err), null));
  if (hit) return { status: 200, body: { ...base, audio: wavJson(hit.wav), engine: hit.engine, cached: true } };

  for (const p of deps.speakers) {
    const left = deadline - Date.now();
    if (left < MIN_ATTEMPT_MS) {
      deps.onError?.("speak", p.name, Object.assign(new Error("No time left for this provider"), { name: "OutOfTime" }));
      break;
    }
    try {
      const wav = await p.speak(text, req.lang, AbortSignal.timeout(Math.min(SPEAK_STEP_TIMEOUT_MS, left)));
      // A failed write only costs a repeat recording later.
      await deps.cache?.put(key, { wav, engine: p.name }).catch((err: unknown) => deps.onError?.("cache", "put", err));
      return { status: 200, body: { ...base, audio: wavJson(wav), engine: p.name, cached: false } };
    } catch (err) {
      deps.onError?.("speak", p.name, err);
    }
  }
  return {
    status: 503,
    body: { error: req.lang === "hi" ? "अभी आवाज़ उपलब्ध नहीं है। चेतावनी नीचे लिखी है।" : "Speech isn't available right now. The warning is written below.", text, lang: req.lang },
  };
}

const wavJson = (wav: Uint8Array) => ({ mimeType: "audio/wav" as const, data: Buffer.from(wav).toString("base64") });

/** A small in-process cache: the whole cache locally, and the first stop on AWS before S3. */
export function memoryCache(maxEntries = 40): SpeechCache {
  const items = new Map<string, { wav: Uint8Array; engine: string }>();
  return {
    async get(key) {
      const v = items.get(key);
      if (!v) return null;
      items.delete(key);
      items.set(key, v);
      return v;
    },
    async put(key, value) {
      items.delete(key);
      items.set(key, value);
      while (items.size > maxEntries) items.delete(items.keys().next().value!);
    },
  };
}

/** Memory first, then a slower shared cache; a shared hit is copied into memory. */
export function layeredCache(first: SpeechCache, second: SpeechCache): SpeechCache {
  return {
    async get(key) {
      const a = await first.get(key);
      if (a) return a;
      const b = await second.get(key);
      if (b) await first.put(key, b);
      return b;
    },
    async put(key, value) {
      await Promise.all([first.put(key, value), second.put(key, value)]);
    },
  };
}

/** The voice settings, for the cache key: Sarvam's model and speaker, then Gemini's. */
export const speechVoice = (c: AskConfig) => `${c.mode}|sarvam:${c.sarvam.ttsModel}:${c.sarvam.speaker}|gemini:${c.gemini.ttsModels.join(",")}:${c.gemini.voice}`;
