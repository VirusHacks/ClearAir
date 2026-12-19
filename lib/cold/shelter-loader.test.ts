import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { createShelterLoader } from "./shelter-loader";
import type { ShelterData } from "./shelters";

const html = readFileSync(join(__dirname, "fixtures/dusib-index.html"), "utf8");
const page = () => new Response(html, { status: 200 });
const cached = (fetchedAt: string): ShelterData => ({ reportedAt: "2026-12-17T03:00:00.000Z", fetchedAt, shelters: [] });
const now = new Date("2026-12-19T04:00:00Z");

function loader(stored: ShelterData | null, fetchFn: typeof fetch) {
  const write = vi.fn<(d: ShelterData) => Promise<void>>(async () => undefined);
  return { write, load: createShelterLoader({ read: async () => stored, write, fetchFn, locations: { 1: { lat: 28.642, lon: 77.239 } } }) };
}

describe("shelter loader", () => {
  it("serves a copy read in the last 24 hours without asking DUSIB again", async () => {
    const fetchFn = vi.fn(async () => page()) as unknown as typeof fetch;
    const { load } = loader(cached("2026-12-19T01:00:00.000Z"), fetchFn);
    expect((await load(now))?.fetchedAt).toBe("2026-12-19T01:00:00.000Z");
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it("refreshes an older copy once and stores it", async () => {
    const fetchFn = vi.fn(async () => page()) as unknown as typeof fetch;
    const { load, write } = loader(cached("2026-12-17T01:00:00.000Z"), fetchFn);
    const data = await load(now);
    expect(data?.fetchedAt).toBe(now.toISOString());
    expect(data?.shelters.length).toBe(12);
    expect(data?.shelters[0].location).toEqual({ lat: 28.642, lon: 77.239 });
    expect(write).toHaveBeenCalledOnce();
    expect(fetchFn).toHaveBeenCalledOnce();
  });

  it("keeps serving the last good copy when DUSIB is down or changes its page", async () => {
    for (const fail of [async () => new Response("", { status: 503 }), async () => new Response("<html>Maintenance</html>")]) {
      const { load, write } = loader(cached("2026-12-17T01:00:00.000Z"), fail as unknown as typeof fetch);
      expect((await load(now))?.fetchedAt).toBe("2026-12-17T01:00:00.000Z");
      expect(write).not.toHaveBeenCalled();
    }
  });

  it("has nothing, rather than an empty list, when there was never a copy", async () => {
    const { load } = loader(null, (async () => new Response("", { status: 503 })) as unknown as typeof fetch);
    expect(await load(now)).toBeNull();
  });
});
