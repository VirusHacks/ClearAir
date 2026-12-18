import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { CP, LAJPAT, METRO, NOW, snapshot } from "../lib/plan/fixtures";
import { planTrip } from "../lib/plan/trip";
import type { TripMode } from "../lib/plan/config";
import { usePlanStore } from "./plan-store";
import { createWhatIf } from "./whatif";

const trip = { from: LAJPAT, to: CP, mode: "walk" as const, leaveAt: null };
const input = { ...trip, metro: METRO, snapshot: snapshot(), now: NOW };
const answerFor = (url: string) => {
  const q = new URL(url, "http://x").searchParams;
  const leave = q.get("leave");
  return planTrip({ ...input, mode: q.get("mode") as TripMode, leaveAt: leave ? new Date(leave) : null });
};
const active = () => usePlanStore.getState();

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  active().setTrip(trip);
  vi.stubGlobal("fetch", async (url: string) => Response.json(answerFor(url)));
  await active().load();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it("checks every other mode at the same departure and keeps the current plan as the first row", async () => {
  const w = createWhatIf();
  const calls: string[] = [];
  vi.stubGlobal("fetch", async (url: string) => {
    calls.push(url);
    return Response.json(answerFor(url));
  });
  await w.getState().run("mode");
  const { options } = w.getState();
  expect(options.map((o) => o.mode)).toEqual(["walk", "metro", "bus", "auto", "twowheeler", "car"]);
  expect(options[0].answer).toBe(active().answer);
  expect(calls).toHaveLength(5);
  expect(options.every((o) => o.status === "ready")).toBe(true);
  expect(active().trip.mode).toBe("walk");
});

it("checks the same mode one to three hours later and can add another time", async () => {
  const w = createWhatIf();
  await w.getState().run("time");
  const times = w.getState().options.map((o) => o.leaveAt);
  expect(times[0]).toBeNull();
  expect(times.slice(1).map((t) => (Date.parse(t!) - NOW.getTime()) / 3600_000)).toEqual([1, 2, 3]);
  await w.getState().add("2026-12-19T08:00:00.000Z");
  expect(w.getState().options.at(-1)).toMatchObject({ leaveAt: "2026-12-19T08:00:00.000Z", status: "ready" });
});

it("applies the selected option exactly as checked and never before", async () => {
  const w = createWhatIf();
  await w.getState().run("mode");
  const metro = w.getState().options.findIndex((o) => o.mode === "metro");
  w.getState().select(metro);
  expect(active().trip.mode).toBe("walk");
  const checked = w.getState().options[metro].answer;
  expect(w.getState().apply()).toBe(true);
  expect(active().trip.mode).toBe("metro");
  expect(active().answer).toBe(checked);
});

it("cancels in-flight checks, ignores late answers and refuses to apply over a changed plan", async () => {
  const w = createWhatIf();
  const pending = Promise.withResolvers<Response>();
  const signals: AbortSignal[] = [];
  vi.stubGlobal("fetch", (_: string, init: RequestInit) => {
    signals.push(init.signal!);
    return pending.promise;
  });
  const run = w.getState().run("mode");
  w.getState().cancel();
  pending.resolve(Response.json(answerFor("/api/trip?mode=metro")));
  await run;
  expect(signals.every((s) => s.aborted)).toBe(true);
  expect(w.getState().options).toEqual([]);

  vi.stubGlobal("fetch", async (url: string) => Response.json(answerFor(url)));
  await w.getState().run("mode");
  w.getState().select(1);
  active().setTrip({ to: null });
  expect(w.getState().apply()).toBe(false);
});

it("marks a failed option without touching the rest or the plan", async () => {
  const w = createWhatIf();
  vi.stubGlobal("fetch", async (url: string) =>
    url.includes("mode=bus") ? Response.json({ error: "x" }, { status: 503 }) : Response.json(answerFor(url)),
  );
  await w.getState().run("mode");
  const bus = w.getState().options.find((o) => o.mode === "bus")!;
  expect(bus.status).toBe("error");
  expect(w.getState().options.filter((o) => o.status === "ready")).toHaveLength(5);
  expect(active().status).toBe("ready");
});
