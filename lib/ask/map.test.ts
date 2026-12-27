import { describe, expect, it, vi } from "vitest";
import { winterResponse } from "../cold/handler";
import type { ShelterData } from "../cold/shelters";
import { WARM_PLACES } from "../cold/warm";
import { askResponse, type AskDeps } from "./handler";
import { MAP_INTENT_SCHEMA, validateIntent } from "./intent";
import { findOnMap, mapAround, mapCamera, mapCleanest, mapGo, mapShow, mapStay, parseMapView, type MapView } from "./map";
import type { Thinker } from "./providers/types";
import type { AskAnswer } from "./types";
import { SOUTH_VIEW } from "./eval/views";

const view = parseMapView(SOUTH_VIEW) as MapView;

describe("the screen's map context", () => {
  it("is accepted when complete and sorted nearest first", () => {
    expect(typeof parseMapView(SOUTH_VIEW)).toBe("object");
    expect(view.places[0].name).toBe("District Park Nanakpura");
  });

  it.each([
    ["an unrounded point", { point: { lat: 28.5781, lon: 77.177 } }],
    ["a point outside Delhi", { point: { lat: 19.076, lon: 72.877 } }],
    ["too many places", { places: Array.from({ length: 21 }, () => SOUTH_VIEW.places[0]) }],
    ["an unknown kind", { places: [{ ...SOUTH_VIEW.places[0], kind: "casino" }] }],
    ["an impossible AQI", { places: [{ ...SOUTH_VIEW.places[0], aqi: 5000 }] }],
    ["a place id with spaces", { places: [{ ...SOUTH_VIEW.places[0], id: "bad id" }] }],
    ["no district", { district: undefined }],
  ])("is refused with %s", (_label, over) => {
    expect(typeof parseMapView({ ...SOUTH_VIEW, ...over })).toBe("string");
  });
});

describe("map answers", () => {
  it("finds a place on screen by a loose name, or the nearest of a kind", () => {
    expect(findOnMap(view, "Gurudwara Moti Bagh", "any")?.id).toBe("g-moti-bagh");
    expect(findOnMap(view, "smriti vatika park", "any")?.id).toBe("p-smriti");
    expect(findOnMap(view, "", "park")?.id).toBe("p-smriti"); // the park in view doesn't count as "nearest"
    expect(findOnMap(view, "", "any")).toBeNull();
  });

  it("walks to an on-screen place, with its distance and direction", () => {
    expect(mapGo(view, "Tikona Park", "any", "en")).toEqual({
      reply: "Going to Tikona Park, 710 m ahead right.", action: { type: "visit", id: "p-tikona", name: "Tikona Park" }, places: [],
    });
    expect(mapGo(view, "Tikona Park", "any", "hi").reply).toBe("Tikona Park चल रहे हैं, 710 m आगे दाएँ।");
  });

  it("never 'goes' to the place already in view: it picks the nearest other one of its kind", () => {
    // "Go to the nearest park" read as the park in view.
    expect(mapGo(view, "District Park Nanakpura", "park", "en")).toMatchObject({ action: { type: "visit", id: "p-smriti" }, reply: "Going to Smriti Vatika, 300 m ahead left." });
  });

  it("opens a place elsewhere in Delhi in its own district", () => {
    expect(mapGo(view, "India Gate", "any", "en")).toMatchObject({ action: { type: "goto", name: "India Gate", district: "new-delhi" } });
  });

  it("says when a place isn't on the map, and offers the filter for a missing kind", () => {
    expect(mapGo(view, "Atlantis", "any", "en")).toMatchObject({ action: null, reply: expect.stringContaining(`couldn't find "Atlantis"`) });
    const noShelter = mapGo(view, "", "shelter", "en");
    expect(noShelter).toMatchObject({ action: { type: "filter", filter: "shelters" }, reply: "There's no night shelter on this part of the map." });
  });

  it("shows a kind of place and names the nearest", () => {
    expect(mapShow(view, "park", "en")).toEqual({
      reply: "Showing parks. Nearest: Smriti Vatika, 300 m ahead left.",
      action: { type: "filter", filter: "parks" },
      places: [{ id: "p-smriti", name: "Smriti Vatika" }, { id: "p-tikona", name: "Tikona Park" }],
    });
    expect(mapShow(view, "shelter", "en").reply).toBe("Showing night shelters. None mapped near here.");
  });

  it("changes the camera", () => {
    expect(mapCamera("street", "en")).toEqual({ reply: "Street view.", action: { type: "camera", mode: "street" }, places: [] });
    expect(mapCamera("zoom_out", "hi").reply).toBe("दूर से दिखा रहे हैं।");
  });

  it("reads out what's around, nearest first, without hospitals", () => {
    const a = mapAround(view, "en");
    expect(a.reply).toBe("Around you: District Park Nanakpura, right here; Gurudwara Moti Bagh Sahib, 240 m left; Smriti Vatika, 300 m ahead left; Sir M. Vishweshwaraiah Moti Bagh, 700 m ahead right.");
    expect(a.places).toHaveLength(4);
    expect(mapAround(view, "hi").reply).toMatch(/^आसपास: District Park Nanakpura, यहीं; Gurudwara Moti Bagh Sahib, 240 m बाएँ;/);
  });

  it("says the air is about the same when nearby readings differ by less than 20 AQI", () => {
    const a = mapCleanest(view, "any", "en");
    expect(a.reply).toBe("The air is about the same nearby (AQI 336–355, Very Poor). Nearest: District Park Nanakpura, right here.");
    expect(a.action).toBeNull();
  });

  it("names the cleanest place only when the difference is real", () => {
    const varied = { ...view, places: view.places.map((p) => (p.id === "p-tikona" ? { ...p, aqi: 280 } : p)) };
    const a = mapCleanest(varied, "any", "en");
    expect(a.reply).toBe("Cleanest air nearby: Tikona Park, 710 m ahead right, AQI 280 (Poor). Here it's AQI 349.");
    expect(a.places[0]).toEqual({ id: "p-tikona", name: "Tikona Park" });
    expect(mapCleanest(varied, "sight", "en").reply).toMatch(/^The air is about the same nearby \(AQI 339–355/);
  });

  it("doesn't call a place cleaner when it is barely better than where you are", () => {
    // As seen live: here AQI 342, the best nearby place 326, others up to 349.
    const live = { ...view, here: { ...view.here, aqi: 342 }, places: view.places.map((p) => ({ ...p, aqi: p.id === "p-tikona" ? 326 : 349 })) };
    expect(mapCleanest(live, "any", "en").reply).toMatch(/^The air is about the same nearby \(AQI 326–349, Very Poor\)/);
  });

  it("says when there are no readings to compare", () => {
    const blind = { ...view, places: view.places.map((p) => ({ ...p, aqi: null })) };
    expect(mapCleanest(blind, "any", "en").reply).toBe("There are no recent air readings for places near here.");
  });

  it("answers 'can I stay here' with the mask and layers rules, never 'safe'", () => {
    expect(mapStay(view, "en").reply).toBe("Air at District Park Nanakpura: Very Poor (AQI 349). Wear an N95 mask if you stay outside. Feels like 18°C; tonight's low 15°C.");
    const cold = { ...view, here: { ...view.here, aqi: 150, feelsLikeC: 6 } };
    const reply = mapStay(cold, "en").reply;
    expect(reply).toBe("Air at District Park Nanakpura: Moderate (AQI 150). Feels like 6°C; tonight's low 15°C. Wear layers; cover your head and hands.");
    expect(reply).not.toMatch(/safe|okay|fine/i);
    expect(mapStay(view, "hi").reply).toMatch(/^District Park Nanakpura में हवा बहुत ख़राब है \(AQI 349\)। बाहर रुकें तो N95 मास्क पहनें।/);
  });
});

// ------------------------------------------------------------------ Through the handler

const NOW = new Date("2026-12-19T16:30:00Z");
const shelters: ShelterData = {
  reportedAt: "2026-12-19T03:00:00.000Z", fetchedAt: "2026-12-19T04:00:00.000Z",
  shelters: [{ nsid: 9, code: "009", name: "Sarojini Nagar", section: "building", capacity: 80, for: "general", district: "south-delhi", location: { lat: 28.575, lon: 77.195 }, lastNight: { date: "2026-12-18", used: 40 } }],
};
const intent = (over: Record<string, unknown>) => ({ intent: "around", lang: "en", from: "", to: "", near: "", mode: "any", leave_in_minutes: -1, reason: "none", shelter_for: "any", target: "", kind: "any", camera: "none", ...over });
function thinker(json: unknown): Thinker & { json: ReturnType<typeof vi.fn> } {
  return { name: "Fake", json: vi.fn(async () => json), text: vi.fn(async () => "unused") };
}
function deps(t: Thinker): AskDeps & { winter: ReturnType<typeof vi.fn> } {
  return {
    now: NOW,
    engine: { mode: "standard", listen: [], think: [t], speak: [] },
    trip: vi.fn(),
    winter: vi.fn((q: Record<string, string>) => winterResponse(q, { now: NOW, snapshot: async () => null, shelters: async () => shelters, warm: WARM_PLACES })),
  } as unknown as AskDeps & { winter: ReturnType<typeof vi.fn> };
}
async function ask(text: string, t: Thinker, d = deps(t)): Promise<AskAnswer> {
  const res = await askResponse({ text, speak: false, view: SOUTH_VIEW }, d);
  expect(res.status).toBe(200);
  return res.body as AskAnswer;
}

describe("Ask on the Map tab", () => {
  it("allows the map's jobs only with a map view", () => {
    expect(validateIntent(intent({ intent: "go", target: "Tikona Park" }), true)?.intent).toBe("go");
    expect(validateIntent(intent({ intent: "go", target: "Tikona Park" }), false)).toBeNull();
    expect(MAP_INTENT_SCHEMA.required).toEqual(expect.arrayContaining(["target", "kind", "camera"]));
  });

  it("tells the model the place names on screen, and nothing else about them", async () => {
    const t = thinker(intent({ intent: "go", target: "Tikona Park" }));
    await ask("Tikona Park le chalo", t);
    const system = String(t.json.mock.calls[0][0]);
    expect(system).toContain("3D map of South Delhi, centred on District Park Nanakpura");
    expect(system).toContain("Tikona Park (park)");
    // No readings, distances or coordinates leave in the prompt.
    expect(system).not.toMatch(/349|710|28\.578|77\.177/);
  });

  it("returns a map action the screen carries out", async () => {
    const a = await ask("take me to tikona park", thinker(intent({ intent: "go", target: "Tikona Park" })));
    expect(a.card).toEqual({ kind: "map", action: { type: "visit", id: "p-tikona", name: "Tikona Park" }, places: [] });
    expect(a.replyBy).toBe("rules");
  });

  it("answers cleanest air and 'stay here' from the screen's own values", async () => {
    expect((await ask("where is the air cleanest", thinker(intent({ intent: "cleanest" })))).reply).toMatch(/about the same nearby \(AQI 336–355/);
    expect((await ask("is it okay to sit here for an hour", thinker(intent({ intent: "stay" })))).reply).toMatch(/Wear an N95 mask if you stay outside/);
  });

  it("uses the map's centre as 'here' for a shelter question without a place", async () => {
    const d = deps(thinker(intent({ intent: "shelter" })));
    const a = await ask("nearest night shelter from here", d.engine.think[0], d);
    expect(d.winter).toHaveBeenCalledWith({ at: "28.578,77.177" });
    expect(a.card).toMatchObject({ kind: "winter", near: { kind: "view", name: "District Park Nanakpura" } });
    expect(a.reply).toMatch(/Nearest night shelter to District Park Nanakpura: Sarojini Nagar/);
  });

  it("keeps safety first on the map too", async () => {
    const a = await ask("someone has collapsed near Tikona Park and isn't breathing", thinker(intent({ intent: "go", target: "Tikona Park" })));
    expect(a.intent).toBe("other");
    expect(a.reply).toMatch(/112/);
  });

  it("refuses a malformed view", async () => {
    const res = await askResponse({ text: "x", view: { ...SOUTH_VIEW, point: { lat: 28.5781, lon: 77.177 } } }, deps(thinker(intent({}))));
    expect(res).toEqual({ status: 400, body: { error: "view.point must be rounded to 3 decimal places" } });
  });
});

