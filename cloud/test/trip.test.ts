import { describe, expect, it, vi } from "vitest";
import { NOW, snapshot } from "../../lib/plan/fixtures";
import type { TripAnswer } from "../../lib/plan/types";
import { amazonTripRouter } from "../functions/domain/routing/trip-route";
import type { RouteRequest, RoutingProvider } from "../functions/domain/routing/types";
import { MemoryAirRepo } from "../functions/repo/memory";
import type { Logger } from "../functions/shared/log";
import { makeWorld } from "./support";

const TRIP = "/v1/trip?from=28.567,77.243&to=28.632,77.219&mode=auto";
const road = { provider: "amazon-location" as const, path: [{ lat: 28.567, lon: 77.243 }, { lat: 28.6, lon: 77.235 }, { lat: 28.632, lon: 77.219 }], distanceKm: 9.6, minutes: 34 };

function world(opts: { air?: boolean; router?: (typeof road | Error) } = {}) {
  const w = makeWorld();
  w.ctx.clock = () => NOW;
  if (opts.air !== false) w.ctx.air = new MemoryAirRepo(snapshot());
  if (opts.router) {
    const r = opts.router;
    w.ctx.tripRouter = vi.fn(async () => {
      if (r instanceof Error) throw r;
      return r;
    });
  }
  return w;
}

describe("GET /v1/trip", () => {
  it("is public: answers without sign-in from the live snapshot", async () => {
    const w = world();
    const res = await w.call("GET", TRIP, { user: null });
    expect(res.status).toBe(200);
    const a = res.body as TripAnswer;
    expect(a.headline).toBe("Very Poor on your trip");
    expect(a.actions.map((x) => x.kind)).toEqual(["mask", "enclosed"]);
    expect(a.trip.route).toBe("straight-line");
  });

  it.each([
    ["more than 3 decimals", "/v1/trip?from=28.5671,77.243&to=28.632,77.219&mode=auto", /3 decimal/],
    ["outside Delhi", "/v1/trip?from=19.076,72.877&to=28.632,77.219&mode=auto", /outside Delhi/],
    ["an unknown mode", "/v1/trip?from=28.567,77.243&to=28.632,77.219&mode=cycle", /mode/],
    ["no destination", "/v1/trip?from=28.567,77.243&mode=auto", /to is required/],
  ])("rejects %s with 400", async (_name, path, message) => {
    const res = await world().call("GET", path, { user: null });
    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({ error: expect.stringMatching(message), code: "validation" });
  });

  it("routes road modes with Amazon Location when configured", async () => {
    const w = world({ router: road });
    const a = (await w.call("GET", TRIP, { user: null })).body as TripAnswer;
    expect(a.trip).toMatchObject({ route: "amazon-location", distanceKm: 9.6, minutes: 34 });
    expect(w.ctx.tripRouter).toHaveBeenCalledWith({ lat: 28.567, lon: 77.243 }, { lat: 28.632, lon: 77.219 }, "auto");
  });

  it("falls back to a straight line when routing fails", async () => {
    const a = (await world({ router: new Error("ThrottlingException") }).call("GET", TRIP, { user: null })).body as TripAnswer;
    expect(a.trip.route).toBe("straight-line");
    expect(a.headline).toBe("Very Poor on your trip");
  });

  it("does not route metro trips by road", async () => {
    const w = world({ router: road });
    await w.call("GET", TRIP.replace("mode=auto", "mode=metro"), { user: null });
    expect(w.ctx.tripRouter).not.toHaveBeenCalled();
  });

  it("without live data: 'No reliable reading' and no advice", async () => {
    const a = (await world({ air: false }).call("GET", TRIP, { user: null })).body as TripAnswer;
    expect(a.headline).toBe("No reliable reading");
    expect(a.actions).toEqual([]);
    expect(a.evidence.level).toBe("unavailable");
  });

  it("never logs coordinates, even when everything fails", async () => {
    const lines: string[] = [];
    const capture = (base: Record<string, unknown> = {}): Logger => {
      const write = (level: string) => (message: string, fields?: Record<string, unknown>) => void lines.push(JSON.stringify({ level, message, ...base, ...fields }));
      return { debug: write("debug"), info: write("info"), warn: write("warn"), error: write("error"), child: (f) => capture({ ...base, ...f }) };
    };
    const w = world({ router: new Error("AccessDeniedException") });
    w.ctx.log = capture();
    w.ctx.air = { latest: async () => Promise.reject(new Error("ProvisionedThroughputExceeded")), put: async () => undefined, history: async () => [] };
    await w.call("GET", TRIP, { user: null });
    await w.call("GET", "/v1/trip?from=28.5671,77.2431&to=28.632,77.219", { user: null });
    expect(lines.length).toBeGreaterThan(0);
    expect(lines.join("\n")).not.toMatch(/28\.5|77\.2|28\.6/);
  });
});

describe("amazonTripRouter", () => {
  const provider = (geometry: [number, number][] = [[77.243, 28.567], [77.219, 28.632]]) => {
    const calls: RouteRequest[] = [];
    const p: RoutingProvider = {
      id: "amazon-location",
      candidates: async (req) => {
        calls.push(req);
        return [{ routeId: "r", kind: "fastest", provider: "amazon-location", geometry, distanceMeters: 9600, durationSeconds: 2040, isDemo: false }];
      },
    };
    return { p, calls };
  };

  it("maps ClearAir modes to Amazon Location travel modes", async () => {
    const { p, calls } = provider();
    const route = amazonTripRouter(p);
    for (const mode of ["walk", "auto", "twowheeler", "car", "bus"] as const) await route({ lat: 28.567, lon: 77.243 }, { lat: 28.632, lon: 77.219 }, mode);
    expect(calls.map((c) => c.mode)).toEqual(["walk", "cycle", "cycle", "motor", "motor"]);
    // No zone or trip ids derived from the coordinates.
    expect(calls.every((c) => !/28|77/.test(c.fromZoneId + c.toZoneId))).toBe(true);
  });

  it("turns the first candidate into a route: [lon, lat] → {lat, lon}, metres → km, seconds → minutes", async () => {
    const r = await amazonTripRouter(provider().p)({ lat: 28.567, lon: 77.243 }, { lat: 28.632, lon: 77.219 }, "car");
    expect(r).toEqual({ provider: "amazon-location", path: [{ lat: 28.567, lon: 77.243 }, { lat: 28.632, lon: 77.219 }], distanceKm: 9.6, minutes: 34 });
  });

  it("null when there is no usable route", async () => {
    const empty: RoutingProvider = { id: "amazon-location", candidates: async () => [] };
    expect(await amazonTripRouter(empty)({ lat: 28.567, lon: 77.243 }, { lat: 28.632, lon: 77.219 }, "car")).toBeNull();
  });
});

it("GET /v1/trip returns a school answer only when requested", async () => {
  const w = world();
  const response = await w.call("GET", TRIP + "&purpose=school", { user: null });
  expect(response.body).toMatchObject({ school: { activity: "all-indoors" } });
  expect((await w.call("GET", TRIP, { user: null })).body).toMatchObject({ school: null });
});
