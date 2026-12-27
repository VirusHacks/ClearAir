import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/server", () => ({ connection: async () => {} }));

// The route reads data/ under the working directory: point it at a throwaway one.
let dir = "";
const reviewsIn = () => JSON.parse(readFileSync(join(dir, "data/shelter-location-reviews.json"), "utf8")).reviews;
const suggestion = { nsid: 540, code: "540", name: "Jama Masjid Meena Bazar 1 (2 Tents)", section: "tent", capacity: 20, point: { lat: 28.651, lon: 77.233 }, method: "map-search", confidence: "high", reason: "Same mosque.", evidence: {}, district: "old-delhi" };

async function route() {
  vi.resetModules();
  return import("./route");
}
const post = (body: unknown) => new Request("http://x/api/dev/shelters", { method: "POST", body: JSON.stringify(body) });

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "shelter-review-"));
  mkdirSync(join(dir, "data"));
  writeFileSync(join(dir, "data/shelter-location-suggestions.json"), JSON.stringify({ generatedAt: "2026-12-27", report: "2026-12-26", suggestions: [suggestion], unresolved: [] }));
  writeFileSync(join(dir, "data/shelter-location-reviews.json"), JSON.stringify({ about: "x", reviews: {} }));
  vi.spyOn(process, "cwd").mockReturnValue(dir);
  vi.stubEnv("NODE_ENV", "development");
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe("the shelter review route", () => {
  it("records a decision with the suggestion's own pin and the date, and undoes it", async () => {
    const { POST } = await route();
    expect((await POST(post({ nsid: 540, decision: "approved" }))).status).toBe(200);
    expect(reviewsIn()["540"]).toMatchObject({ decision: "approved", point: { lat: 28.651, lon: 77.233 }, method: "map-search", reason: "Same mosque.", decidedAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) });
    await POST(post({ nsid: 540, decision: "undo" }));
    expect(reviewsIn()).toEqual({});
  });

  it("refuses a bad request or a shelter it didn't suggest", async () => {
    const { POST } = await route();
    expect((await POST(post({ nsid: "540", decision: "approved" }))).status).toBe(400);
    expect((await POST(post({ nsid: 540, decision: "maybe" }))).status).toBe(400);
    expect((await POST(post({ nsid: 1, decision: "approved" }))).status).toBe(404);
    expect(reviewsIn()).toEqual({});
  });

  it("doesn't exist outside development", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const { GET, POST } = await route();
    expect((await GET()).status).toBe(404);
    expect((await POST(post({ nsid: 540, decision: "approved" }))).status).toBe(404);
  });
});
