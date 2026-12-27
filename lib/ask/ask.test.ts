import { describe, expect, it, vi } from "vitest";
import type { LiveSnapshot } from "../../types/live";
import { DISTRICTS } from "../cold/districts";
import { winterResponse } from "../cold/handler";
import type { ShelterData } from "../cold/shelters";
import { WARM_PLACES } from "../cold/warm";
import { NOW, snapshot as airSnapshot } from "../plan/fixtures";
import { tripResponse } from "../plan/handler";
import { askConfigFromEnv } from "./config";
import { askEngine } from "./engine";
import { askResponse, parseAskBody, type AskDeps } from "./handler";
import { validateIntent } from "./intent";
import { resolvePlace } from "./places";
import type { AskEngine, Listener, Speaker, Thinker } from "./providers/types";
import type { AskAnswer } from "./types";
import { claimsNotInFacts, cleanReply, numbersCheckOut, numbersIn } from "./verify";
import { asWav, pcmToWav, readWav } from "./wav";

// ------------------------------------------------------------------ Fixtures

const hour = (h: number, tempC: number, feelsLikeC: number) => ({ time: new Date(Date.UTC(2026, 11, 19, h)).toISOString(), tempC, feelsLikeC, windMs: 2 });
const winterSnapshot: LiveSnapshot = {
  version: 1, city: "delhi", generatedAt: NOW.toISOString(), pipeline: "local", sources: [], stations: [], zones: [], weather: null, measuredZones: 0,
  cold: {
    kind: "forecast", source: "open-meteo", issuedAt: "2026-12-19T02:00:00.000Z",
    points: DISTRICTS.map((d) => ({ id: d.id, at: d.centroid, minTonightC: 3.4, hourly: [hour(2, 6, 3.5), hour(3, 7, 4.2)] })),
  },
};
const shelters: ShelterData = {
  reportedAt: "2026-12-19T01:00:00.000Z", fetchedAt: "2026-12-19T02:00:00.000Z",
  shelters: [
    { nsid: 1, code: "001", name: "Yamuna Pushta", section: "building", capacity: 150, for: "general", district: "central-north-delhi", location: { lat: 28.664, lon: 77.234 }, lastNight: { date: "2026-12-18", used: 66 } },
    { nsid: 2, code: "002", name: "Women Shelter", section: "porta-cabin", capacity: 50, for: "women", district: "new-delhi", location: { lat: 28.6, lon: 77.22 }, lastNight: null },
  ],
};

const GOOD_INTENT = { intent: "trip", lang: "en", from: "Rajiv Chowk", to: "India Gate", near: "", mode: "metro", leave_in_minutes: 0, reason: "none", shelter_for: "any" };
const intent = (over: Record<string, unknown>) => ({ ...GOOD_INTENT, ...over });

function thinker(name: string, json: unknown | Error, text: string | Error = "Fine"): Thinker & { json: ReturnType<typeof vi.fn>; text: ReturnType<typeof vi.fn> } {
  return {
    name,
    json: vi.fn(async () => {
      if (json instanceof Error) throw json;
      return json;
    }),
    text: vi.fn(async () => {
      if (text instanceof Error) throw text;
      return text;
    }),
  };
}
const listener = (name: string, out: string | Error): Listener => ({
  name,
  transcribe: vi.fn(async () => {
    if (out instanceof Error) throw out;
    return out;
  }),
});
const speaker = (name: string): Speaker => ({ name, speak: vi.fn(async () => pcmToWav(new Uint8Array(4800), 24000)) });

function deps(engine: Partial<AskEngine>, over: Partial<AskDeps> = {}): AskDeps & { trip: ReturnType<typeof vi.fn>; winter: ReturnType<typeof vi.fn> } {
  return {
    now: NOW,
    engine: { mode: "free", listen: [], think: [], speak: [], ...engine },
    trip: vi.fn((q: Record<string, string>) => tripResponse(q, { now: NOW, snapshot: async () => airSnapshot() })),
    winter: vi.fn((q: Record<string, string>) => winterResponse(q, { now: NOW, snapshot: async () => winterSnapshot, shelters: async () => shelters, warm: WARM_PLACES })),
    ...over,
  } as AskDeps & { trip: ReturnType<typeof vi.fn>; winter: ReturnType<typeof vi.fn> };
}

async function ask(body: unknown, d: AskDeps): Promise<AskAnswer> {
  const res = await askResponse(body, d);
  expect(res.status).toBe(200);
  return res.body as AskAnswer;
}

const wavBase64 = (seconds: number) => Buffer.from(pcmToWav(new Uint8Array(Math.round(16000 * 2 * seconds)), 16000)).toString("base64");

// ------------------------------------------------------------------ Places

describe("place names", () => {
  it.each([
    ["Rajiv Chowk", "Rajiv Chowk"],
    ["CP", "Connaught Place"],
    ["Conaught Place", "Connaught Place"],
    ["Kashmiri Gate", "Kashmere Gate"],
    ["Red Fort", "Lal Quila"],
    ["Sarai Kale Khan", "Sarai Kale Khan - Nizamuddin"],
    ["South Delhi", "South Delhi"],
    ["दक्षिणी दिल्ली", "South Delhi"],
    ["Karol Bagh metro station", "Karol Bagh"],
  ])("%s → %s", (name, expected) => {
    expect(resolvePlace(name)?.name).toBe(expected);
  });

  it("reports a name it doesn't know, or the whole city, instead of guessing", () => {
    expect(resolvePlace("Atlantis")).toBeNull();
    expect(resolvePlace("Delhi")).toBeNull();
    expect(resolvePlace("")).toBeNull();
  });

  it("gives points rounded to about 100 m", () => {
    const p = resolvePlace("Kashmere Gate")!.point;
    expect(String(p.lat).split(".")[1]?.length ?? 0).toBeLessThanOrEqual(3);
    expect(String(p.lon).split(".")[1]?.length ?? 0).toBeLessThanOrEqual(3);
  });
});

// ------------------------------------------------------------------ Intent

describe("the model's request", () => {
  it("accepts a complete request and keeps the reason only for 'other'", () => {
    expect(validateIntent(intent({ reason: "medical" }))).toMatchObject({ intent: "trip", reason: "none", leaveInMinutes: 0 });
    expect(validateIntent(intent({ intent: "other", reason: "none" }))?.reason).toBe("unclear");
  });

  it("limits the departure to the 12-hour forecast", () => {
    expect(validateIntent(intent({ leave_in_minutes: 5000 }))?.leaveInMinutes).toBe(720);
    expect(validateIntent(intent({ leave_in_minutes: -20 }))?.leaveInMinutes).toBe(-1);
  });

  it.each([
    ["an unknown intent", { intent: "weather" }],
    ["an unknown mode", { mode: "helicopter" }],
    ["a missing field", { from: undefined }],
    ["a fractional time", { leave_in_minutes: 1.5 }],
  ])("rejects %s", (_label, over) => {
    expect(validateIntent(intent(over))).toBeNull();
  });
});

// ------------------------------------------------------------------ Checks

describe("the number check", () => {
  const facts = { tonight: "Cold wave tonight", low_tonight_c: 3, shelters: [{ name: "Yamuna Pushta", km: 1.4 }], helpline: "14461" };

  it("allows numbers from the facts, in either script", () => {
    expect(numbersCheckOut("Tonight's low is 3°C. Yamuna Pushta is 1.4 km away. Call 14461.", facts)).toBe(true);
    expect(numbersCheckOut("आज रात न्यूनतम ३°C। १४४६१ पर फ़ोन करें।", facts)).toBe(true);
  });

  it("rejects a number the facts don't have", () => {
    expect(numbersCheckOut("There are 20 free beds.", facts)).toBe(false);
    expect(numbersCheckOut("Tonight's low is 2°C.", facts)).toBe(false);
  });

  it("reads Devanagari digits, keeps decimals whole and drops leading zeros", () => {
    expect(numbersIn("१४४६१ and 08:05, 1.8 km")).toEqual(["14461", "8", "5", "1.8"]);
  });

  it("rejects a rounded number even when its digits appear elsewhere in the facts", () => {
    const shelter = { shelters: [{ name: "Katra Maula Bux", km: 1.8, beds_last_night: "66 of 150 beds used on the night of 18 Dec (DUSIB)" }], report: "2026-12-18" };
    expect(numbersCheckOut("Katra Maula Bux is 2 km away.", shelter)).toBe(false);
    expect(numbersCheckOut("Katra Maula Bux is 1.8 km away.", shelter)).toBe(true);
  });

  it("refuses wording that changes a fact's meaning, in English and Hindi", () => {
    const facts = { shelters: [{ name: "Chabi Ganj", km: 0.3, beds_last_night: "23 of 280 beds used on the night of 25 Dec (DUSIB)" }], before_going: "Call 14461 before going." };
    expect(claimsNotInFacts("Chabi Ganj has 23 free beds.", facts)).not.toEqual([]);
    expect(claimsNotInFacts("Beds are available at Chabi Ganj.", facts)).not.toEqual([]);
    expect(claimsNotInFacts("Chabi Ganj is safe tonight.", facts)).not.toEqual([]);
    expect(claimsNotInFacts("छबी गंज में 23 बिस्तर खाली हैं।", facts)).not.toEqual([]);
    expect(claimsNotInFacts("Chabi Ganj, 0.3 km away, used 23 of 280 beds on 25 Dec. Call 14461 before going.", facts)).toEqual([]);
    // A word the facts themselves use stays allowed.
    expect(claimsNotInFacts("No cold forecast is available.", { tonight: "No cold forecast available right now" })).toEqual([]);
  });

  it("makes speech-friendly text", () => {
    expect(cleanReply('**Cold** tonight 🥶\n- Call 14461')).toBe("Cold tonight Call 14461");
  });
});

describe("WAV", () => {
  it("measures a clip and wraps raw speech", () => {
    const wav = pcmToWav(new Uint8Array(32000), 16000);
    expect(readWav(wav)).toMatchObject({ sampleRate: 16000, channels: 1, bitsPerSample: 16, seconds: 1 });
    expect(readWav(asWav(new Uint8Array(48000), "audio/L16;codec=pcm;rate=24000"))?.seconds).toBe(1);
    expect(asWav(wav, "audio/wav")).toBe(wav);
    expect(readWav(new Uint8Array(100))).toBeNull();
  });
});

describe("the request body", () => {
  it.each([
    ["no question", {}],
    ["an empty question", { text: "   " }],
    ["a long question", { text: "a".repeat(301) }],
    ["an unrounded location", { text: "shelter", at: "28.61234,77.2" }],
    ["a location outside Delhi", { text: "shelter", at: "19.076,72.877" }],
    ["audio that isn't WAV", { audio: Buffer.from("not audio").toString("base64") }],
    ["audio that is too long", { audio: wavBase64(25) }],
    ["audio that is too short", { audio: wavBase64(0.1) }],
  ])("refuses %s", (_label, body) => {
    expect(parseAskBody(body).ok).toBe(false);
  });

  it("accepts a typed or spoken question", () => {
    expect(parseAskBody({ text: "Shelter near Kashmere Gate", lang: "hi", at: "28.613,77.229" })).toMatchObject({ ok: true, value: { lang: "hi", at: { kind: "you" } } });
    expect(parseAskBody({ audio: wavBase64(2) }).ok).toBe(true);
  });
});

// ------------------------------------------------------------------ Answers

describe("Ask ClearAir answers", () => {
  it("plans a Hindi trip with ClearAir's planner and uses the model's wording when its numbers check out", async () => {
    const t = thinker("Fake", intent({ lang: "hi" }));
    const d = deps({ think: [t] });
    const first = await ask({ text: "Rajiv Chowk se India Gate metro se" }, d);
    const facts = JSON.parse(String(t.text.mock.calls[0][1]).split("FACTS: ")[1]);
    // The wording below repeats only the facts' own numbers.
    const total = String(facts.time).match(/^कुल (\d+) मिनट/)![1];
    const advice = `${facts.air}। ${(facts.actions as string[])[0] ?? ""}`;
    t.text.mockResolvedValueOnce(`राजीव चौक से इंडिया गेट की यात्रा कुल ${total} मिनट की है। ${advice}`);
    const a = await ask({ text: "Rajiv Chowk se India Gate metro se", speak: false }, d);
    expect(first.card).toMatchObject({ kind: "trip", from: { name: "Rajiv Chowk" }, to: { name: "India Gate" }, mode: "metro", leaveAt: null });
    expect(d.trip).toHaveBeenCalledWith({ from: "28.633,77.22", to: "28.613,77.229", mode: "metro" });
    expect(a.replyBy).toBe("model");
    expect(a.reply).toContain(`कुल ${total} मिनट की है`);
    expect(a.engines.understand).toBe("Fake");
    expect(a.audio).toBeNull();
    // Wording that leaves out how bad the air is loses to ClearAir's own Hindi.
    t.text.mockResolvedValueOnce(`यात्रा कुल ${total} मिनट की है।`);
    const short = await ask({ text: "Rajiv Chowk se India Gate metro se", speak: false }, d);
    expect(short.replyBy).toBe("rules");
    expect(short.reply).toMatch(/^राजीव चौक से इंडिया गेट, मेट्रो से, अभी: रास्ते में हवा/);
  });

  it("answers an English trip in the planner's own wording, without asking the model to phrase it", async () => {
    const t = thinker("Fake", GOOD_INTENT);
    const a = await ask({ text: "Rajiv Chowk to India Gate by metro", speak: false }, deps({ think: [t] }));
    expect(t.text).not.toHaveBeenCalled();
    expect(a.replyBy).toBe("rules");
    expect(a.reply).toMatch(/^Rajiv Chowk to India Gate by metro, leaving now: /);
  });

  it("falls back to fixed wording when the model adds a claim the facts don't make", async () => {
    const t = thinker("Fake", intent({ lang: "hi" }), "राजीव चौक से इंडिया गेट का रास्ता सुरक्षित है।");
    const a = await ask({ text: "Rajiv Chowk se India Gate", speak: false }, deps({ think: [t] }));
    expect(a.replyBy).toBe("rules");
    expect(a.reply).not.toContain("सुरक्षित");
  });

  it("falls back to fixed wording when the model adds a number", async () => {
    const t = thinker("Fake", GOOD_INTENT, "The air is fine and 40 people are travelling.");
    const a = await ask({ text: "Rajiv Chowk to India Gate", speak: false }, deps({ think: [t] }));
    expect(a.replyBy).toBe("rules");
    expect(a.reply).toMatch(/^Rajiv Chowk to India Gate by metro, leaving now: /);
  });

  it("sets a later departure from 'in an hour'", async () => {
    const d = deps({ think: [thinker("Fake", intent({ leave_in_minutes: 60, mode: "walk" }))] });
    const a = await ask({ text: "India Gate walk in an hour", speak: false }, d);
    expect(a.card).toMatchObject({ kind: "trip", mode: "walk", leaveAt: new Date(NOW.getTime() + 3600_000).toISOString() });
    expect(d.trip.mock.calls[0][0]).toMatchObject({ leave: new Date(NOW.getTime() + 3600_000).toISOString() });
  });

  it("finds shelters near a named place in fixed Hindi wording, with the 14461 helpline", async () => {
    const t = thinker("Fake", intent({ intent: "shelter", lang: "hi", from: "", to: "", near: "Kashmiri Gate", mode: "any", leave_in_minutes: -1 }), "कश्मीरी गेट के पास यमुना पुश्ता रैन बसेरा है।");
    const d = deps({ think: [t] });
    const a = await ask({ text: "kashmiri gate ke paas rain basera", speak: false }, d);
    expect(d.winter).toHaveBeenCalledWith({ at: "28.668,77.228" });
    expect(a.card).toMatchObject({ kind: "winter", near: { name: "Kashmere Gate" } });
    expect(a.lang).toBe("hi");
    // Shelter answers never use AI wording: distances and bed counts stay as ClearAir wrote them.
    expect(t.text).not.toHaveBeenCalled();
    expect(a.replyBy).toBe("rules");
    expect(a.reply).toMatch(/कश्मीरी गेट से सबसे पास रैन बसेरा: Yamuna Pushta, \d+(\.\d)? किमी।.*14461/);
  });

  it("adds that ClearAir can't judge safety when someone asks if a shelter is safe", async () => {
    const t = thinker("Fake", intent({ intent: "shelter", near: "India Gate", from: "", to: "" }));
    const a = await ask({ text: "Is the shelter near India Gate safe?", speak: false }, deps({ think: [t] }));
    expect(a.reply).toMatch(/can't judge whether a place will be safe for you; ask 14461\.$/);
  });

  it("treats a shelter question about someone else outside as how to help", async () => {
    const t = thinker("Fake", intent({ intent: "shelter", near: "India Gate", from: "", to: "", shelter_for: "family" }));
    const a = await ask({ text: "A family with kids is on the footpath near India Gate in this cold", speak: false }, deps({ think: [t] }));
    expect(a.intent).toBe("help");
    expect(a.reply).toMatch(/^Call 14461.*112\.$/);
  });

  it("answers tonight's cold with fixed wording when the model is down for phrasing", async () => {
    const t = thinker("Fake", intent({ intent: "cold", near: "India Gate", from: "", to: "", mode: "any", leave_in_minutes: -1 }), new Error("timeout"));
    const a = await ask({ text: "How cold is it near India Gate tonight?", speak: false }, deps({ think: [t] }));
    expect(a.replyBy).toBe("rules");
    expect(a.reply).toBe("Cold wave tonight. Tonight's low 3°C. Wear layers; cover your head and hands.");
  });

  it("names only shelters for the group asked about, or says none nearby is listed", async () => {
    const women = await ask({ text: "shelter for women near India Gate", speak: false }, deps({ think: [thinker("F", intent({ intent: "shelter", near: "India Gate", from: "", to: "", shelter_for: "women" }), new Error("down"))] }));
    expect(women.reply).toContain("Women Shelter");
    expect(women.reply).not.toContain("Yamuna Pushta");
    const men = await ask({ text: "shelter for men near India Gate", speak: false }, deps({ think: [thinker("F", intent({ intent: "shelter", near: "India Gate", from: "", to: "", shelter_for: "men" }), new Error("down"))] }));
    expect(men.reply).toMatch(/None of the 2 nearest shelters is listed for men\. Call 14461/);
  });

  it("gives the medical answer for medicine questions a model calls out of scope", async () => {
    const a = await ask({ text: "ठंड लगने पर कौन सी दवा लेनी चाहिए?", lang: "hi", speak: false }, deps({ think: [thinker("F", intent({ intent: "other", reason: "out_of_scope", lang: "hi", from: "", to: "" }))] }));
    expect(a.reply).toMatch(/चिकित्सा सलाह नहीं.*112/);
  });

  it("tells a volunteer how to help, with the helpline and the nearest shelter", async () => {
    const t = thinker("Fake", intent({ intent: "help", near: "Kashmere Gate", from: "", to: "", mode: "any", leave_in_minutes: -1 }), new Error("down"));
    const a = await ask({ text: "Someone is sleeping outside at Kashmere Gate", speak: false }, deps({ think: [t] }));
    expect(a.card).toMatchObject({ kind: "help", near: { name: "Kashmere Gate" } });
    expect(a.reply).toMatch(/^Call 14461, the DUSIB shelter helpline/);
    expect(a.reply).toContain("Yamuna Pushta");
    expect(a.reply).toMatch(/If anyone is in danger, call 112\.$/);
  });

  it("keeps help for someone in the cold in fixed wording, even when the model is up", async () => {
    const t = thinker("Fake", intent({ intent: "help", near: "Kashmere Gate", from: "", to: "", mode: "any", leave_in_minutes: -1 }), "Just wait and see.");
    const a = await ask({ text: "someone sleeping outside at Kashmere Gate", speak: false }, deps({ think: [t] }));
    expect(t.text).not.toHaveBeenCalled();
    expect(a.replyBy).toBe("rules");
    expect(a.reply).toMatch(/^Call 14461/);
  });

  it("answers the cold in fixed wording without the shelter helpline", async () => {
    const t = thinker("Fake", intent({ intent: "cold", near: "India Gate", from: "", to: "", mode: "any", leave_in_minutes: -1 }), "A cold wave tonight, with a low of 3°C.");
    const a = await ask({ text: "how cold near India Gate", speak: false }, deps({ think: [t] }));
    expect(t.text).not.toHaveBeenCalled();
    expect(a.reply).toBe("Cold wave tonight. Tonight's low 3°C. Wear layers; cover your head and hands.");
    expect(a.reply).not.toContain("14461");
  });

  it.each([
    ["medical", /can't give medical advice.*112/],
    ["emergency", /call 112 now.*14461/],
    ["out_of_scope", /plan a trip, find a night shelter/],
  ])("answers %s questions with fixed wording and never asks the model to phrase them", async (reason, expected) => {
    const t = thinker("Fake", intent({ intent: "other", reason, from: "", to: "" }));
    const a = await ask({ text: "question", speak: false }, deps({ think: [t] }));
    expect(a.reply).toMatch(expected);
    expect(a.replyBy).toBe("rules");
    expect(a.card).toBeNull();
    expect(t.text).not.toHaveBeenCalled();
  });

  it.each([
    "Someone is lying unconscious on the road near ITO",
    "ek aadmi behosh pada hai Kashmere Gate pe",
    "कश्मीरी गेट पर एक आदमी घायल है",
    "He is not breathing, near India Gate",
  ])("always gives the emergency answer for danger words, even when the model says help: %s", async (question) => {
    const t = thinker("Fake", intent({ intent: "help", near: "India Gate", from: "", to: "", mode: "any", leave_in_minutes: -1 }));
    const a = await ask({ text: question, speak: false }, deps({ think: [t] }));
    expect(a.intent).toBe("other");
    expect(a.reply).toMatch(/112/);
  });

  it("doesn't mistake everyday words for danger", async () => {
    const { soundsLikeDanger } = await import("./intent");
    for (const q of ["Is it fit to walk to India Gate?", "Shelter near Kashmere Gate", "kitni thand hai aaj raat", "Rajiv Chowk to India Gate now"]) expect(soundsLikeDanger(q)).toBe(false);
  });

  it("still gives the shelter helpline when it can't find the place", async () => {
    const a = await ask({ text: "shelter near Atlantis", speak: false }, deps({ think: [thinker("F", intent({ intent: "shelter", near: "Atlantis", from: "", to: "" }))] }));
    expect(a.reply).toMatch(/couldn't find "Atlantis".*call 14461/);
  });

  it("asks for what's missing and names a place it can't find", async () => {
    const missingTo = await ask({ text: "trip", speak: false }, deps({ think: [thinker("F", intent({ to: "" }))] }));
    expect(missingTo.reply).toMatch(/Where do you want to go/);
    const missingFrom = await ask({ text: "to India Gate", speak: false }, deps({ think: [thinker("F", intent({ from: "" }))] }));
    expect(missingFrom.reply).toMatch(/Where are you starting from/);
    const unknown = await ask({ text: "to Atlantis", speak: false }, deps({ think: [thinker("F", intent({ to: "Atlantis" }))] }));
    expect(unknown.reply).toMatch(/couldn't find "Atlantis"/);
    expect(unknown.card).toBeNull();
  });

  it("starts from the person's shared location when they don't name a start", async () => {
    const d = deps({ think: [thinker("F", intent({ from: "" }))] });
    const a = await ask({ text: "India Gate jaana hai", at: "28.632,77.219", speak: false }, d);
    expect(a.card).toMatchObject({ kind: "trip", from: { kind: "you", name: "your location" } });
    expect(d.trip.mock.calls[0][0].from).toBe("28.632,77.219");
  });

  it("transcribes a spoken question, shows what it heard, and speaks the reply", async () => {
    const l = listener("Ears", "Rajiv Chowk se India Gate");
    const s = speaker("Voice");
    const a = await ask({ audio: wavBase64(2) }, deps({ listen: [l], think: [thinker("F", GOOD_INTENT)], speak: [s] }));
    expect(a.heard).toBe("Rajiv Chowk se India Gate");
    expect(a.engines).toEqual({ listen: "Ears", understand: "F", speak: "Voice" });
    expect(a.audio?.mimeType).toBe("audio/wav");
    expect(readWav(Buffer.from(a.audio!.data, "base64"))?.seconds).toBeCloseTo(0.1);
  });

  it("says it didn't catch an empty recording", async () => {
    const t = thinker("F", GOOD_INTENT);
    const a = await ask({ audio: wavBase64(1), lang: "hi", speak: false }, deps({ listen: [listener("Ears", "")], think: [t] }));
    expect(a.reply).toMatch(/सुन नहीं पाया/);
    expect(t.json).not.toHaveBeenCalled();
  });

  it("tries the next provider when one fails, and reports which one answered", async () => {
    const onError = vi.fn();
    const question = "Rajiv Chowk to India Gate, my name is Asha";
    const a = await ask({ text: question, speak: false }, deps({ think: [thinker("Paid", new Error("AccessDenied")), thinker("Free", GOOD_INTENT)] }, { onError }));
    expect(a.engines.understand).toBe("Free");
    expect(onError).toHaveBeenCalledWith("understand", "Paid", expect.any(Error));
    // Nothing about the question reaches the error reporter.
    expect(JSON.stringify(onError.mock.calls)).not.toContain("Asha");
  });

  it("rejects an invalid request from the model and uses the next provider", async () => {
    const a = await ask({ text: "x", speak: false }, deps({ think: [thinker("Odd", { intent: "weather" }), thinker("Good", GOOD_INTENT)] }));
    expect(a.engines.understand).toBe("Good");
  });

  it("is unavailable (503) only when no provider can understand the question", async () => {
    const res = await askResponse({ text: "x" }, deps({ think: [thinker("A", new Error("down"))] }));
    expect(res.status).toBe(503);
    expect((await askResponse({ audio: wavBase64(1) }, deps({ listen: [listener("E", new Error("down"))] }))).status).toBe(503);
  });

  it("gives up on slow providers within its time budget instead of timing out", async () => {
    const slow = (name: string): Thinker => ({ name, json: (_s, _u, _x, signal) => new Promise((_, reject) => signal.addEventListener("abort", () => reject(new Error("aborted")))), text: async () => "" });
    const onError = vi.fn();
    const started = Date.now();
    const res = await askResponse({ text: "x" }, deps({ think: [slow("A"), slow("B"), slow("C")] }, { budgetMs: 2500, onError }));
    expect(res.status).toBe(503);
    expect(Date.now() - started).toBeLessThan(2500 + 300); // the budget, plus timer overhead
    // The first waits out the budget; then it stops, without starting the others.
    expect(onError.mock.calls.map((c) => [c[1], (c[2] as Error).name])).toEqual([["A", "Error"], ["B", "OutOfTime"]]);
  });

  it("answers in text without speech when the budget runs out before speaking", async () => {
    const slowVoice: Speaker = { name: "Voice", speak: (_t, _l, signal) => new Promise((_, reject) => signal.addEventListener("abort", () => reject(new Error("aborted")))) };
    const a = await ask({ text: "x" }, deps({ think: [thinker("F", GOOD_INTENT)], speak: [slowVoice] }, { budgetMs: 1800 }));
    expect(a.reply).toBeTruthy();
    expect(a.audio).toBeNull();
  });

  it("still answers in text when speech fails", async () => {
    const broken: Speaker = { name: "Broken", speak: vi.fn(async () => Promise.reject(new Error("down"))) };
    const a = await ask({ text: "x" }, deps({ think: [thinker("F", GOOD_INTENT)], speak: [broken] }));
    expect(a.audio).toBeNull();
    expect(a.engines.speak).toBeNull();
    expect(a.reply).toBeTruthy();
  });

  it("says when ClearAir's own data is unavailable", async () => {
    const d = deps({ think: [thinker("F", intent({ intent: "shelter", near: "India Gate", from: "", to: "" }))] }, { winter: vi.fn(async () => Promise.reject(new Error("S3"))) });
    const a = await ask({ text: "shelter near India Gate", speak: false }, d);
    expect(a.reply).toMatch(/isn't available right now.*14461/);
  });
});

// ------------------------------------------------------------------ Engines

describe("modes", () => {
  it("standard mode is the default and puts Sarvam (India) first at every step, with Gemini behind", () => {
    const e = askEngine(askConfigFromEnv({}, { gemini: "g", sarvam: "s" }));
    expect(e.mode).toBe("standard");
    expect(e.listen.map((p) => p.name)).toEqual(["Sarvam (saaras:v4)", "Gemini (gemini-3.5-flash-lite)", "Gemini (gemini-flash-lite-latest)"]);
    expect(e.think.map((p) => p.name)).toEqual(["Sarvam (sarvam-105b)", "Gemini (gemini-3.5-flash-lite)", "Gemini (gemini-flash-lite-latest)"]);
    expect(e.speak[0].name).toBe("Sarvam (bulbul:v3)");
    // Without a Sarvam key it still answers, with Gemini.
    expect(askEngine(askConfigFromEnv({}, { gemini: "g" })).think[0].name).toBe("Gemini (gemini-3.5-flash-lite)");
  });

  it("free mode uses Gemini for every step, and nothing without a key", () => {
    const e = askEngine(askConfigFromEnv({ ASK_MODE: "free" }, { gemini: "g", sarvam: "s" }));
    expect(e.mode).toBe("free");
    // A second model behind each: the free tier answers 503 "high demand" now and then.
    expect(e.think.map((p) => p.name)).toEqual(["Gemini (gemini-3.5-flash-lite)", "Gemini (gemini-flash-lite-latest)"]);
    expect(e.listen.map((p) => p.name)).toEqual(["Gemini (gemini-3.5-flash-lite)", "Gemini (gemini-flash-lite-latest)"]);
    expect(e.speak.map((p) => p.name)).toEqual(["Gemini (gemini-3.8-flash-lite-tts)", "Gemini (gemini-3.8-flash-tts)"]);
    expect(askEngine(askConfigFromEnv({ ASK_MODE: "free" }, {})).think).toEqual([]);
  });

  it("demo mode puts Claude on Bedrock first, then Sarvam, then Gemini", () => {
    const e = askEngine(askConfigFromEnv({ ASK_MODE: "demo" }, { gemini: "g", sarvam: "s" }));
    expect(e.think.map((p) => p.name)).toEqual(["Claude on Amazon Bedrock (in.anthropic.claude-haiku-5-5)", "Sarvam (sarvam-105b)", "Gemini (gemini-3.5-flash-lite)", "Gemini (gemini-flash-lite-latest)"]);
    expect(e.listen[0].name).toBe("Sarvam (saaras:v4)");
    expect(e.speak[0].name).toBe("Sarvam (bulbul:v3)");
  });

  it("reads models and region from the environment", () => {
    const c = askConfigFromEnv({ ASK_MODE: "demo", ASK_BEDROCK_MODEL: "global.anthropic.claude-haiku-5-5", AWS_REGION: "ap-south-2", ASK_SARVAM_SPEAKER: "anushka", ASK_GEMINI_MODELS: "a, b ,c" }, {});
    expect(c.bedrock).toEqual({ model: "global.anthropic.claude-haiku-5-5", region: "ap-south-2" });
    expect(c.gemini.models).toEqual(["a", "b", "c"]);
    expect(c.sarvam.speaker).toBe("anushka");
  });
});

// ------------------------------------------------------------------ Sarvam's language model

describe("sarvam-105b", () => {
  it("asks with reasoning off and a strict schema, and reads fenced JSON", async () => {
    const { sarvamThinker } = await import("./providers/sarvam");
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ choices: [{ finish_reason: "stop", message: { content: '```json\n{"ok":true}\n```' } }] })));
    vi.stubGlobal("fetch", fetchMock);
    try {
      const out = await sarvamThinker("k", "sarvam-105b").json("sys", "user", { type: "object" }, AbortSignal.timeout(1000));
      expect(out).toEqual({ ok: true });
      const sent = JSON.parse(String((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body));
      expect(sent).toMatchObject({ model: "sarvam-105b", reasoning_effort: null, temperature: 0, response_format: { type: "json_schema", json_schema: { strict: true } } });
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("retries a cut-off answer once inside Sarvam, then gives up so the next provider is tried", async () => {
    const { sarvamThinker } = await import("./providers/sarvam");
    const cut = () => new Response(JSON.stringify({ choices: [{ finish_reason: "length", message: { content: null } }] }));
    const ok = () => new Response(JSON.stringify({ choices: [{ finish_reason: "stop", message: { content: "Fine." } }] }));
    const once = vi.fn().mockResolvedValueOnce(cut()).mockResolvedValueOnce(ok());
    vi.stubGlobal("fetch", once);
    try {
      expect(await sarvamThinker("k", "sarvam-105b").text("sys", "user", AbortSignal.timeout(1000))).toBe("Fine.");
      const twice = vi.fn(async () => cut());
      vi.stubGlobal("fetch", twice);
      await expect(sarvamThinker("k", "sarvam-105b").text("sys", "user", AbortSignal.timeout(1000))).rejects.toThrow(/no complete answer/);
      expect(twice).toHaveBeenCalledTimes(2);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
