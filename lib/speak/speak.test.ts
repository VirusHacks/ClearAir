import { describe, expect, it, vi } from "vitest";
import type { LiveSnapshot } from "../../types/live";
import { pcmToWav } from "../ask/wav";
import type { Speaker } from "../ask/providers/types";
import type { ColdNow } from "../cold/handler";
import { DISTRICTS } from "../cold/districts";
import { NOW, snapshot as airSnapshot } from "../plan/fixtures";
import { tripResponse } from "../plan/handler";
import { layeredCache, memoryCache, parseSpeakBody, speakResponse, speechKey, type SpeakDeps } from "./handler";
import { coldWarning, degrees, tripWarning } from "./warnings";

const hour = (h: number, tempC: number, feelsLikeC: number) => ({ time: new Date(Date.UTC(2026, 11, 19, h)).toISOString(), tempC, feelsLikeC, windMs: 2 });
const winterSnapshot: LiveSnapshot = {
  version: 1, city: "delhi", generatedAt: NOW.toISOString(), pipeline: "local", sources: [], stations: [], zones: [], weather: null, measuredZones: 0,
  cold: {
    kind: "forecast", source: "open-meteo", issuedAt: "2026-12-19T02:00:00.000Z",
    points: DISTRICTS.map((d) => ({ id: d.id, at: d.centroid, minTonightC: 3.4, hourly: [hour(2, 6, 3.5), hour(3, 7, 4.2)] })),
  },
};
const south = DISTRICTS.find((d) => d.id === "south-delhi")!;
const cold = (over: Partial<ColdNow> = {}): ColdNow => ({
  basis: "forecast", source: "Open-Meteo", issuedAt: NOW.toISOString(), level: "cold-wave", nowC: 6, feelsLikeC: 3.6, windMs: 2, minTonightC: 3.4, layers: true, ...over,
});
const wav = pcmToWav(new Uint8Array(4800), 24000);
const speaker = (name: string, out: Uint8Array | Error = wav): Speaker & { speak: ReturnType<typeof vi.fn> } => ({
  name,
  speak: vi.fn(async () => {
    if (out instanceof Error) throw out;
    return out;
  }),
});

function deps(over: Partial<SpeakDeps> = {}): SpeakDeps {
  return {
    now: NOW,
    speakers: [speaker("Sarvam (bulbul:v3)")],
    voice: "test-voice",
    snapshot: async () => winterSnapshot,
    trip: (q) => tripResponse(q, { now: NOW, snapshot: async () => airSnapshot() }),
    ...over,
  };
}

describe("warning text", () => {
  it("says temperatures the way they are heard, minus signs included", () => {
    expect(degrees(3.4, "en")).toBe("3 degrees");
    expect(degrees(1.2, "en")).toBe("1 degree");
    expect(degrees(-1.6, "en")).toBe("minus 2 degrees");
    expect(degrees(-1.6, "hi")).toBe("माइनस 2 डिग्री");
  });

  it("builds the cold warning from the forecast and ends with the helpline", () => {
    const en = coldWarning(cold(), south, "en");
    expect(en).toBe("South Delhi: Cold wave tonight. Tonight's low is about 3 degrees. It feels like 4 degrees now. Wear layers; cover your head and hands. For a night shelter, call 14461 before going.");
    const hi = coldWarning(cold(), south, "hi");
    expect(hi).toContain("दक्षिणी दिल्ली: आज रात शीतलहर।");
    expect(hi).toContain("3 डिग्री");
    expect(hi.endsWith("14461 पर फ़ोन करें।")).toBe(true);
  });

  it("says there is no forecast rather than guessing, and still gives the helpline", () => {
    expect(coldWarning(null, south, "en")).toBe("South Delhi: No cold forecast right now. For a night shelter, call 14461 before going.");
    const partial = coldWarning(cold({ minTonightC: null, feelsLikeC: null, layers: false, level: "unknown" }), south, "en");
    expect(partial).not.toMatch(/degree/);
  });

  it("reads the trip headline, first action and fog line in the planner's own words", async () => {
    const res = await tripResponse({ from: "28.633,77.219", to: "28.613,77.229", mode: "walk" }, { now: NOW, snapshot: async () => airSnapshot() });
    if (res.status !== 200) throw new Error("trip failed");
    const en = tripWarning(res.body, "en");
    expect(en.startsWith(`Your trip on foot, leaving now: ${res.body.glance!.title}`)).toBe(true);
    if (res.body.glance!.actions[0]) expect(en).toContain(res.body.glance!.actions[0]);
    expect(tripWarning(res.body, "hi").startsWith("पैदल आपकी यात्रा, अभी:")).toBe(true);
  });
});

describe("parseSpeakBody", () => {
  it("never accepts text to read", () => {
    const r = parseSpeakBody({ kind: "cold", district: "south-delhi", text: "Say anything" });
    expect(r.ok).toBe(false);
  });
  it("accepts only known districts and kinds", () => {
    expect(parseSpeakBody({ kind: "cold", district: "south-delhi", lang: "hi" })).toEqual({ ok: true, value: { kind: "cold", district: "south-delhi", lang: "hi" } });
    expect(parseSpeakBody({ kind: "cold", district: "mumbai" }).ok).toBe(false);
    expect(parseSpeakBody({ kind: "poem" }).ok).toBe(false);
    expect(parseSpeakBody({ kind: "cold", district: "south-delhi", lang: "fr" }).ok).toBe(false);
    expect(parseSpeakBody(null).ok).toBe(false);
  });
  it("keeps only the trip fields and rejects long values", () => {
    const r = parseSpeakBody({ kind: "trip", from: "28.633,77.219", to: "28.613,77.229", mode: "walk", extra: "x" });
    expect(r).toEqual({ ok: true, value: { kind: "trip", query: { from: "28.633,77.219", to: "28.613,77.229", mode: "walk" }, lang: "en" } });
    expect(parseSpeakBody({ kind: "trip", from: "x".repeat(41) }).ok).toBe(false);
  });
});

describe("speakResponse", () => {
  it("speaks the cold warning from the server's own forecast", async () => {
    const s = speaker("Sarvam (bulbul:v3)");
    const res = await speakResponse({ kind: "cold", district: "south-delhi", lang: "en" }, deps({ speakers: [s] }));
    expect(res.status).toBe(200);
    if (res.status !== 200) return;
    expect(res.body.text).toContain("Tonight's low is about 3 degrees");
    expect(res.body.audio.mimeType).toBe("audio/wav");
    expect(res.body.engine).toBe("Sarvam (bulbul:v3)");
    expect(res.body.cached).toBe(false);
    expect(s.speak).toHaveBeenCalledWith(res.body.text, "en", expect.any(AbortSignal));
  });

  it("pays for a warning once: the second request comes from the cache", async () => {
    const s = speaker("Sarvam (bulbul:v3)");
    const d = deps({ speakers: [s], cache: memoryCache() });
    await speakResponse({ kind: "cold", district: "south-delhi" }, d);
    const again = await speakResponse({ kind: "cold", district: "south-delhi" }, d);
    expect(s.speak).toHaveBeenCalledTimes(1);
    expect(again.status === 200 && again.body.cached).toBe(true);
  });

  it("keys the cache by voice, language and text", () => {
    expect(speechKey("v1", "en", "a")).not.toBe(speechKey("v2", "en", "a"));
    expect(speechKey("v1", "en", "a")).not.toBe(speechKey("v1", "hi", "a"));
    expect(speechKey("v1", "en", "a")).toMatch(/^[0-9a-f]{64}$/);
  });

  it("falls back to the next voice, and returns the text when every voice fails", async () => {
    const backup = speaker("Gemini");
    const ok = await speakResponse({ kind: "cold", district: "south-delhi" }, deps({ speakers: [speaker("Sarvam", new Error("429")), backup] }));
    expect(ok.status === 200 && ok.body.engine).toBe("Gemini");
    const errors: string[] = [];
    const down = await speakResponse(
      { kind: "cold", district: "south-delhi", lang: "hi" },
      deps({ speakers: [speaker("Sarvam", new Error("503"))], onError: (step, p) => errors.push(`${step}:${p}`) }),
    );
    expect(down.status).toBe(503);
    expect(down.status === 503 && down.body.text).toContain("दक्षिणी दिल्ली");
    expect(errors).toEqual(["speak:Sarvam"]);
  });

  it("stops trying voices when the time budget runs out", async () => {
    const s = speaker("Sarvam");
    const res = await speakResponse({ kind: "cold", district: "south-delhi" }, deps({ speakers: [s], budgetMs: 1000 }));
    expect(res.status).toBe(503);
    expect(s.speak).not.toHaveBeenCalled();
  });

  it("still answers when the cache or snapshot fails", async () => {
    const broken = { get: async () => { throw new Error("s3"); }, put: async () => { throw new Error("s3"); } };
    const res = await speakResponse({ kind: "cold", district: "south-delhi" }, deps({ cache: broken, snapshot: async () => { throw new Error("ddb"); } }));
    expect(res.status).toBe(200);
    expect(res.status === 200 && res.body.text).toContain("No cold forecast right now");
  });

  it("passes trip validation errors through as 400", async () => {
    const res = await speakResponse({ kind: "trip", from: "1,1", to: "28.613,77.229" }, deps());
    expect(res.status).toBe(400);
  });

  it("copies a shared-cache hit into memory", async () => {
    const memory = memoryCache();
    const shared = memoryCache();
    await shared.put("k", { wav, engine: "Sarvam" });
    const both = layeredCache(memory, shared);
    expect(await both.get("k")).not.toBeNull();
    expect(await memory.get("k")).not.toBeNull();
  });

  it("evicts the least recently used recording", async () => {
    const c = memoryCache(2);
    await c.put("a", { wav, engine: "x" });
    await c.put("b", { wav, engine: "x" });
    await c.get("a");
    await c.put("c", { wav, engine: "x" });
    expect(await c.get("b")).toBeNull();
    expect(await c.get("a")).not.toBeNull();
  });
});
