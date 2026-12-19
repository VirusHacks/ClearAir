import { expect, it } from "vitest";
import { winterFixture } from "./dev-fixture";

const now = new Date("2026-12-19T16:30:00Z");

it("serves a labelled cold-wave fixture in development only", () => {
  const f = winterFixture({ fixture: "cold-wave" }, "development", now);
  if (!f || "error" in f) throw new Error("expected a fixture");
  expect(f.test).toEqual({ fixture: "cold-wave", label: "Test data, not a real reading" });
  expect(f.snapshot.cold?.points.every((p) => p.minTonightC === 3)).toBe(true);
  expect(f.shelters.shelters.length).toBe(12);
  expect(winterFixture({ fixture: "cold-wave" }, "production", now)).toEqual({ error: "fixture is available only in development" });
  expect(winterFixture({}, "development", now)).toBeNull();
});

it("accepts the air fixtures too, so a whole test page stays on test data", () => {
  const f = winterFixture({ fixture: "very-poor" }, "development", now);
  if (!f || "error" in f) throw new Error("expected a fixture");
  expect(f.test.fixture).toBe("very-poor");
  expect(winterFixture({ fixture: "nope" }, "development", now)).toMatchObject({ error: expect.stringContaining("cold-wave") });
});
