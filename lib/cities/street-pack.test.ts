import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { gzipSync } from "node:zlib";

const pack = (id: string) => ({ id, origin: { lat: 28.6, lon: 77.2 }, date: "2026-12-18", attribution: "OSM", roads: [[1, "Rajpath", [0, 0, 10, 0]]], buildings: [], green: [], water: [], rail: [] });
const body = (value: unknown) => new Response(gzipSync(JSON.stringify(value)));

let load: typeof import("./street-pack").loadStreetPack;
beforeEach(async () => {
  vi.resetModules();
  ({ loadStreetPack: load } = await import("./street-pack"));
});
afterEach(() => vi.unstubAllGlobals());

it("fetches a district's pack once and shares it", async () => {
  const fetch = vi.fn(async (url: string) => body(pack(url.includes("new-delhi") ? "new-delhi" : "?")));
  vi.stubGlobal("fetch", fetch);
  const [a, b] = await Promise.all([load("new-delhi"), load("new-delhi")]);
  expect(a.id).toBe("new-delhi");
  expect(b).toBe(a);
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(fetch.mock.calls[0][0]).toBe("/geo/streets/new-delhi.bin");
});

it("does not keep a failed or invalid load, so Retry fetches again", async () => {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(new Response("", { status: 503 }))
    .mockResolvedValueOnce(body({ ...pack("old-delhi"), roads: [] }))
    .mockResolvedValueOnce(body(pack("old-delhi")));
  vi.stubGlobal("fetch", fetch);
  await expect(load("old-delhi")).rejects.toThrow();
  await expect(load("old-delhi")).rejects.toThrow();
  await expect(load("old-delhi")).resolves.toMatchObject({ id: "old-delhi" });
  expect(fetch).toHaveBeenCalledTimes(3);
});

it("keeps only the last three districts in memory", async () => {
  const fetch = vi.fn(async (url: string) => body(pack(url.split("/").pop()!.replace(".bin", ""))));
  vi.stubGlobal("fetch", fetch);
  for (const id of ["new-delhi", "old-delhi", "east-delhi", "west-delhi", "new-delhi"]) await load(id);
  expect(fetch).toHaveBeenCalledTimes(5);
  await load("west-delhi");
  expect(fetch).toHaveBeenCalledTimes(5);
});
