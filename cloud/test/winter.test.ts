import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { snapshot } from "../../lib/plan/fixtures";
import { DISTRICTS } from "../../lib/cold/districts";
import type { ShelterData } from "../../lib/cold/shelters";
import { MemoryAirRepo } from "../functions/repo/memory";
import { ingestShelters } from "../functions/handlers/shelter-ingest";
import { makeWorld } from "./support";

const NOW = new Date("2026-12-19T16:30:00Z");
const shelters: ShelterData = {
  reportedAt: "2026-12-19T03:12:20.000Z", fetchedAt: "2026-12-19T04:00:00.000Z",
  shelters: [{ nsid: 1, code: "001", name: "Delhi Gate", section: "building", capacity: 150, for: "general", district: "old-delhi", location: { lat: 28.642, lon: 77.239 }, lastNight: { date: "2026-12-18", used: 66 } }],
};

function world() {
  const w = makeWorld();
  w.ctx.clock = () => NOW;
  const snap = snapshot();
  snap.cold = { kind: "forecast", source: "open-meteo", issuedAt: NOW.toISOString(), points: DISTRICTS.map((d) => ({ id: d.id, at: d.centroid, minTonightC: 3.4, hourly: [{ time: "2026-12-19T16:00:00.000Z", tempC: 6, feelsLikeC: 3.5, windMs: 2 }] })) };
  w.ctx.air = new MemoryAirRepo(snap);
  w.ctx.shelters = async () => shelters;
  return w;
}

describe("winter routes", () => {
  it("answers a point publicly with the district's cold, shelters and helplines", async () => {
    const res = await world().call("GET", "/v1/winter?at=28.613,77.229", { user: null });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ district: { id: "new-delhi" }, cold: { level: "cold-wave" }, helplines: expect.any(Array) });
  });

  it("refuses an unrounded point", async () => {
    const res = await world().call("GET", "/v1/winter?at=28.6129,77.2295", { user: null });
    expect(res.status).toBe(400);
  });

  it("summarises every district and lists every shelter", async () => {
    const w = world();
    const city = await w.call("GET", "/v1/winter/city", { user: null });
    expect((city.body as { districts: unknown[] }).districts).toHaveLength(DISTRICTS.length);
    const list = await w.call("GET", "/v1/winter/shelters", { user: null });
    expect((list.body as { shelters: unknown[] }).shelters).toHaveLength(1);
  });

  it("still answers with helplines when shelters aren't configured", async () => {
    const w = world();
    delete w.ctx.shelters;
    const res = await w.call("GET", "/v1/winter?at=28.613,77.229", { user: null });
    expect(res.status).toBe(200);
    expect((res.body as { shelters: unknown[] }).shelters).toEqual([]);
  });
});

describe("daily shelter ingest", () => {
  const html = readFileSync(join(__dirname, "../../lib/cold/fixtures/dusib-index.html"), "utf8");

  it("stores the merged report once", async () => {
    const put = vi.fn<(d: ShelterData) => Promise<void>>(async () => undefined);
    const data = await ingestShelters({ fetchFn: (async () => new Response(html)) as unknown as typeof fetch, put, locations: {}, now: NOW });
    expect(data.shelters).toHaveLength(12);
    expect(put).toHaveBeenCalledOnce();
  });

  it("keeps the previous copy when DUSIB fails", async () => {
    const put = vi.fn<(d: ShelterData) => Promise<void>>(async () => undefined);
    await expect(ingestShelters({ fetchFn: (async () => new Response("", { status: 503 })) as unknown as typeof fetch, put, locations: {}, now: NOW })).rejects.toThrow();
    expect(put).not.toHaveBeenCalled();
  });
});
