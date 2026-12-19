import { afterEach, describe, expect, it, vi } from "vitest";

async function fresh() {
  const setItem = vi.fn();
  vi.stubGlobal("window", { localStorage: { getItem: () => null, setItem, removeItem: vi.fn() } });
  vi.resetModules();
  const { useWinter } = await import("./winter");
  return { useWinter, setItem };
}
afterEach(() => vi.unstubAllGlobals());
const answer = (district: string) => Response.json({ version: 1, district: { id: district, name: district }, shelters: [], warmPlaces: [], helplines: [] });

describe("winter store", () => {
  it("asks for a rounded point and remembers only the language", async () => {
    const { useWinter, setItem } = await fresh();
    const urls: string[] = [];
    vi.stubGlobal("fetch", async (u: string) => (urls.push(u), answer("new-delhi")));
    await useWinter.getState().loadAt({ lat: 28.61324, lon: 77.22951 });
    expect(urls[0]).toBe("/api/winter?at=28.613%2C77.23");
    expect(useWinter.getState()).toMatchObject({ status: "ready", area: { kind: "location" } });
    useWinter.getState().setLang("hi");
    const saved = JSON.stringify(setItem.mock.calls);
    expect(JSON.parse(setItem.mock.calls.at(-1)![1]).state).toEqual({ lang: "hi" });
    expect(saved).not.toMatch(/28\.61|77\.22|answer/);
  });

  it("uses a point inside a chosen district and ignores a late answer for an older choice", async () => {
    const { useWinter } = await fresh();
    const slow = Promise.withResolvers<Response>();
    vi.stubGlobal("fetch", vi.fn().mockImplementationOnce(() => slow.promise).mockImplementationOnce(async () => answer("old-delhi")));
    const first = useWinter.getState().loadDistrict("south-delhi");
    await useWinter.getState().loadDistrict("old-delhi");
    slow.resolve(answer("south-delhi"));
    await first;
    expect(useWinter.getState().answer?.district.id).toBe("old-delhi");
    expect(useWinter.getState().area).toEqual({ kind: "district", id: "old-delhi" });
  });

  it("reports a failure without losing the chosen area", async () => {
    const { useWinter } = await fresh();
    vi.stubGlobal("fetch", async () => Response.json({ error: "x" }, { status: 503 }));
    await useWinter.getState().loadDistrict("east-delhi");
    expect(useWinter.getState()).toMatchObject({ status: "error", answer: null, area: { kind: "district", id: "east-delhi" } });
    await useWinter.getState().retry();
    expect(useWinter.getState().status).toBe("error");
  });

  it("labels a trip's start as the trip, never as the person's own location", async () => {
    const { useWinter } = await fresh();
    vi.stubGlobal("fetch", async () => answer("new-delhi"));
    await useWinter.getState().loadTripStart({ lat: 28.61324, lon: 77.22951 });
    expect(useWinter.getState().area).toEqual({ kind: "trip" });
  });
});
