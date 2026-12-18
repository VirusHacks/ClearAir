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
