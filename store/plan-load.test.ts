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
