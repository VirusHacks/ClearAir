import { afterEach, describe, expect, it, vi } from "vitest";
import { CP, LAJPAT, METRO, NOW, snapshot } from "../lib/plan/fixtures";
import { planTrip } from "../lib/plan/trip";

const trip = { from: LAJPAT, to: CP, mode: "auto" as const, leaveAt: null };
const answer = planTrip({ ...trip, now: NOW, snapshot: snapshot(), metro: METRO });

async function readyStore() {
  vi.stubGlobal("window", { localStorage: { getItem: () => null, setItem: vi.fn() } });
  vi.resetModules();
  const { usePlanStore } = await import("./plan-store");
  usePlanStore.setState({ trip, answer, status: "ready" });
  return usePlanStore;
}

afterEach(() => vi.unstubAllGlobals());

describe("changing trips", () => {
  it("clears the previous answer when a new request fails", async () => {
    const store = await readyStore();
    vi.stubGlobal("fetch", async () => Response.json({ error: "unavailable" }, { status: 503 }));
    store.getState().setTrip({ mode: "walk" });
    await store.getState().load();
    expect(store.getState().status).toBe("error");
    expect(store.getState().answer).toBeNull();
  });

  it("a late response cannot restore a cleared trip", async () => {
    const store = await readyStore();
    const pending = Promise.withResolvers<Response>();
    vi.stubGlobal("fetch", () => pending.promise);
    const first = store.getState().load();
    store.getState().setTrip({ to: null });
    await store.getState().load();
    pending.resolve(Response.json(answer));
    await first;
    expect(store.getState().status).toBe("empty");
    expect(store.getState().answer).toBeNull();
  });
});

it("keeps GPS out of storage and remembers rounded manual places and school purpose", async () => {
  const store = await readyStore();
  const p = { lat: 28.63187, lon: 77.21896 };
  store.getState().setTrip({ from: p, gps: true, to: p });
  store.getState().savePlace("school");
  const saved = JSON.parse(vi.mocked(window.localStorage.setItem).mock.calls.at(-1)![1]).state;
  expect(saved.trip.from).toBeNull();
  expect(saved.places.school).toEqual(CP);
  expect(saved.trip.purpose).toBe("school");
  expect(saved.answer).toBeUndefined();
  store.getState().setTrip({ from: p, to: LAJPAT });
  expect(store.getState().trip.gps).toBe(false);
  expect(store.getState().trip.purpose).toBeUndefined();
});

it("opens the map at the forecast hour used by a future departure", async () => {
  const store = await readyStore();
  const leaveAt = "2026-12-19T05:15:00.000Z";
  const future = planTrip({ ...trip, leaveAt: new Date(leaveAt), now: NOW, snapshot: snapshot(), metro: METRO });
  vi.stubGlobal("fetch", async () => Response.json(future));
  store.getState().setTrip({ leaveAt });
  await store.getState().load();
  const { slider } = store.getState();
  expect(future.timeline[slider.index].time).toBe("2026-12-19T05:00:00.000Z");
});

it("retains version 1 Office and School, saves only manual pins, and undoes removal", async () => {
  const old = {state:{trip,places:{office:CP,school:LAJPAT}},version:1};
  vi.stubGlobal("window", {localStorage:{getItem:()=>JSON.stringify(old),setItem:vi.fn()}});
  vi.resetModules();
  const {usePlanStore:store}=await import("./plan-store");
  const s=store.getState();
  expect(s.places).toEqual(old.state.places);
  s.setTrip({from:{lat:28.62512,lon:77.23456},gps:true});
  s.savePlace("home","from");
  expect(store.getState().places.home).toBeUndefined();
  s.setTrip({from:{lat:28.62512,lon:77.23456}});
  s.savePlace("home","from");
  s.savePlace("custom-gym","to","Gym");
  s.renamePlace("custom-gym","Training");
  expect(store.getState().places.home).toEqual({lat:28.625,lon:77.235});
  s.removePlace("custom-gym");
  expect(store.getState().places["custom-gym"]).toBeUndefined();
  expect(vi.mocked(window.localStorage.setItem).mock.calls.at(-1)![1]).not.toContain("Training");
  s.undoRemoval();
  expect(store.getState().labels["custom-gym"]).toBe("Training");
  expect(store.getState().places["custom-gym"]).toEqual(CP);
  s.setTrip({to:LAJPAT});
  expect(store.getState().trip.purpose).toBe("school");
  s.removePlace("school");
  expect(store.getState().trip.purpose).toBeUndefined();
  s.undoRemoval();
  expect(store.getState().trip.purpose).toBe("school");
});

it("only remembers selected catalogue IDs, with individual removal, clear, undo and full erasure",async()=>{
  const store=await readyStore();
  const {catalogue}=await import("../lib/plan/places");
  const [a,b]=catalogue;
  const s=store.getState();
  for(const id of [a.id,b.id,"arbitrary search",a.id]) s.rememberPublic(id);
  expect(store.getState().recent).toEqual([a.id,b.id]);
  s.forgetRecent(a.id);
  expect(store.getState().recent).toEqual([b.id]);
  s.forgetRecent();
  expect(store.getState().recent).toEqual([]);
  s.undoRemoval();
  expect(store.getState().recent).toEqual([b.id]);
  s.clearPlan();
  s.undoRemoval();
  expect(store.getState()).toMatchObject({recent:[],labels:{},places:{}});
});

it("rolls a remembered departure that has passed to the same IST time next, without a notice", async () => {
  const store = await readyStore();
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-19T04:00:00.000Z")); // 9:30 am IST
  try {
    // Yesterday's 9:00 am IST commute becomes tomorrow's: 9:00 has already passed today.
    store.setState({ trip: { ...trip, leaveAt: "2026-12-18T03:30:00.000Z" } });
    store.getState().rollDeparture();
    expect(store.getState().trip.leaveAt).toBe("2026-12-20T03:30:00.000Z");
    expect(store.getState().expiredDeparture).toBe(false);
    // Yesterday's 6:00 pm IST commute is still ahead today.
    store.setState({ trip: { ...trip, leaveAt: "2026-12-18T12:30:00.000Z" } });
    store.getState().rollDeparture();
    expect(store.getState().trip.leaveAt).toBe("2026-12-19T12:30:00.000Z");
    store.setState({ trip: { ...trip, leaveAt: null } });
    store.getState().rollDeparture();
    expect(store.getState().trip.leaveAt).toBeNull();
  } finally {
    vi.useRealTimers();
  }
});

it("treats an answer older than ten minutes, or none after going offline, as needing a refresh", async () => {
  const { needsRefresh } = await import("./plan-store");
  const now = Date.parse(answer.generatedAt);
  expect(needsRefresh({ status: "ready", answer }, now + 5 * 60_000)).toBe(false);
  expect(needsRefresh({ status: "ready", answer }, now + 11 * 60_000)).toBe(true);
  expect(needsRefresh({ status: "offline", answer: null }, now)).toBe(true);
  expect(needsRefresh({ status: "loading", answer: null }, now)).toBe(false);
  expect(needsRefresh({ status: "empty", answer: null }, now)).toBe(false);
});
