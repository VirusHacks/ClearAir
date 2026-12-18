import { describe, expect, it, vi } from "vitest";
import { NOW, snapshot } from "./fixtures";
import { tripResponse } from "./handler";
import { DELHI_METRO } from "./metro";
import type { TripAnswer } from "./types";

const query = { from: "28.567,77.243", to: "28.632,77.219", mode: "auto" };
const road = { provider: "amazon-location" as const, path: [{ lat: 28.567, lon: 77.243 }, { lat: 28.632, lon: 77.219 }], distanceKm: 9.9, minutes: 33 };

describe("tripResponse", () => {
  it("answers a valid trip from the snapshot", async () => {
    const res = await tripResponse(query, { now: NOW, snapshot: async () => snapshot() });
    expect(res.status).toBe(200);
    expect((res.body as TripAnswer).headline).toBe("Very Poor on your trip");
  });

  it("rejects bad input with 400 and loads nothing", async () => {
    const load = vi.fn(async () => snapshot());
    const res = await tripResponse({ ...query, from: "28.5671,77.243" }, { now: NOW, snapshot: load });
    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({ error: expect.stringMatching(/3 decimal/) });
    expect(load).not.toHaveBeenCalled();
  });

  it("a failed snapshot load is an Unavailable answer, not an error; the failure is reported without the trip", async () => {
    const onError = vi.fn();
    const res = await tripResponse(query, { now: NOW, snapshot: async () => Promise.reject(new Error("timeout")), onError });
    expect(res.status).toBe(200);
    expect((res.body as TripAnswer).evidence.level).toBe("unavailable");
    expect(onError).toHaveBeenCalledWith("snapshot", expect.any(Error));
    expect(JSON.stringify(onError.mock.calls)).not.toMatch(/28\.56|77\.24/);
  });

  it("asks the router for road modes and falls back to a straight line when it fails", async () => {
    const router = vi.fn(async () => road);
    const ok = (await tripResponse(query, { now: NOW, snapshot: async () => snapshot(), road: router })).body as TripAnswer;
    expect(ok.trip.route).toBe("amazon-location");
    expect(router).toHaveBeenCalledWith({ lat: 28.567, lon: 77.243 }, { lat: 28.632, lon: 77.219 }, "auto");

    const failed = (await tripResponse(query, { now: NOW, snapshot: async () => snapshot(), road: async () => Promise.reject(new Error("throttled")) })).body as TripAnswer;
    expect(failed.trip.route).toBe("straight-line");
  });

  it("does not route metro trips by road", async () => {
    const router = vi.fn(async () => road);
    await tripResponse({ ...query, mode: "metro" }, { now: NOW, snapshot: async () => snapshot(), road: router });
    expect(router).not.toHaveBeenCalled();
  });

  it("uses the bundled Delhi metro stations", () => {
    expect(DELHI_METRO.length).toBeGreaterThan(200);
    expect(DELHI_METRO.some((s) => s.name === "Rajiv Chowk")).toBe(true);
  });
});

it("passes school purpose to the planner and rejects unknown purposes", async () => {
  const deps = { now: NOW, snapshot: async () => snapshot() };
  const res = await tripResponse({ ...query, purpose: "school" }, deps);
  expect(res.body).toMatchObject({ school: { activity: "all-indoors" } });
  expect((await tripResponse({ ...query, purpose: "park" }, deps)).status).toBe(400);
});

it("serializes the same glance as the phone including school and unavailable data", async () => {
  for (const purpose of [undefined,"school"]) {
    const r = await tripResponse({...query,purpose}, { now: NOW, snapshot: async () => snapshot() });
    if (r.status !== 200) throw new Error("Expected trip");
    const a=r.body;
    expect(a.glance).toMatchObject({title: a.school?.text ?? a.headline, actions:a.school?[]:a.actions.map(action=>action.text),fog:a.fog.text});
  }
});

it("forwards only valid planner fields to the same backend used by the watch", async () => {
  const { backendTripQuery } = await import("./handler");
  expect(backendTripQuery({...query, from:"28.5671,77.243"}, NOW)).toBeNull();
  expect(backendTripQuery({...query, privateField:"omit"}, NOW)?.toString()).toBe(new URLSearchParams(query).toString());
});
