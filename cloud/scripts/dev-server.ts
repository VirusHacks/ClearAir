/**
 * Local AEROSCOPE API: the same routes and services as the Lambdas, with
 * in-memory storage. For the web dashboard (`AEROSCOPE_API_URL=http://localhost:8787`)
 * and the watch/iPhone simulators.
 *
 * Differences from AWS, local only:
 * - identity is `Authorization: Bearer dev.<userId>` (get one from POST /dev/sign-in);
 * - real-time events stream as Server-Sent Events from GET /v1/dev/stream?token=…;
 * - an approved watch pairing returns a `devToken` instead of a Cognito sign-in.
 *
 *   npm run dev            # http://localhost:8787
 *
 * Station API keys (OPENAQ_API_KEY, DATA_GOV_IN_API_KEY, FIRMS_MAP_KEY) are read
 * from the repo's .env.local when present, like the website; variables already
 * set in the shell win.
 */
import { devFixture } from "../../lib/plan/dev-fixture";
import { tripResponse } from "../../lib/plan/handler";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import sheltersFile from "../../data/delhi-shelter-locations.json";
import { createShelterLoader } from "../../lib/cold/shelter-loader";
import { winterFixture } from "../../lib/cold/dev-fixture";
import { cityWinterResponse, sheltersResponse, winterResponse } from "../../lib/cold/handler";
import { WARM_PLACES } from "../../lib/cold/warm";
const SHELTER_CACHE = resolve(import.meta.dirname, "../../.cache/winter/shelters.json");
import { existsSync } from "node:fs";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { resolve } from "node:path";
import { randomUUID } from "node:crypto";
import { alertRoutes } from "../functions/app/alerts";
import { askRoutes } from "../functions/app/ask";
import { type AppContext, configFromEnv, defaultIds } from "../functions/app/context";
import { type ApiRequest, compile, dispatch } from "../functions/app/http";
import { publicRoutes } from "../functions/app/public";
import { routeRoutes } from "../functions/app/routes";
import { settingsRoutes } from "../functions/app/settings";
import { tripRoutes } from "../functions/app/trips";
import { normalizeScenario } from "../functions/domain/city";
import { ZoneGraphRoutingProvider } from "../functions/domain/routing/zone-graph";
import {
  MemoryAirRepo,
  MemoryAlertsRepo,
  MemoryCityRepo,
  MemoryIdempotencyRepo,
  MemoryPairingRepo,
  MemorySafetyRepo,
  MemoryTripsRepo,
  MemoryUsersRepo,
} from "../functions/repo/memory";
import { type DomainEvent, MemoryEventPublisher } from "../functions/services/events";
import { RecordingMessenger } from "../functions/services/messenger";

// Check-in alerts and contact emails are recorded, never sent: GET /v1/dev/outbox shows them.
const outbox = new RecordingMessenger();
import { buildLiveSnapshot } from "../../lib/live-data/snapshot";
import { CITY_IDS, type CityId } from "../../lib/cities/registry";
import { CITY_CONFIGS } from "../../lib/live-data/city";

// Same keys as the website: load the repo's .env.local (run from cloud/ or the repo root).
for (const file of [resolve(process.cwd(), "../.env.local"), resolve(process.cwd(), ".env.local")]) {
  if (existsSync(file)) {
    process.loadEnvFile(file);
    break;
  }
}

process.env.METRICS_DISABLED = "1";
process.env.AEROSCOPE_DEV_MODE = "1";
const PORT = Number(process.env.PORT ?? 8787);
const DEV_TOKEN = /^dev\.([A-Za-z0-9-]{1,50})$/;

const streams = new Map<string, Set<ServerResponse>>();
const forward = (e: DomainEvent) => {
  for (const res of streams.get(e.detail.userId) ?? []) res.write(`data: ${JSON.stringify(e.detail.envelope)}\n\n`);
};

// Live air quality: the same ingestion library the AWS Lambda runs, refreshed every 30 minutes,
// for every supported city (Delhi feeds `air`; each city has its own store, as on AWS).
// Set AEROSCOPE_LIVE=0 to stay on the deterministic scenario model (e.g. for scripted demos).
const airByCity = new Map(CITY_IDS.map((c) => [c, new MemoryAirRepo()] as const));
const air = airByCity.get("delhi")!;
async function ingest() {
  const keys = { openaq: process.env.OPENAQ_API_KEY || undefined, dataGovIn: process.env.DATA_GOV_IN_API_KEY || undefined, firms: process.env.FIRMS_MAP_KEY || undefined };
  await Promise.all(
    CITY_IDS.map(async (cityId) => {
      try {
        const snapshot = await buildLiveSnapshot({ pipeline: "local", keys, city: CITY_CONFIGS[cityId] });
        await airByCity.get(cityId)!.put(snapshot);
        console.log(`live snapshot (${cityId}): ${snapshot.measuredZones}/${snapshot.zones.length} zones measured, ${snapshot.stations.length} stations`);
      } catch (err) {
        console.warn(`live snapshot failed for ${cityId} (Delhi: scenario model stays in use; Mumbai: no readings): ${(err as Error).message}`);
      }
    }),
  );
}
const liveEnabled = process.env.AEROSCOPE_LIVE !== "0";
if (liveEnabled) {
  void ingest();
  setInterval(ingest, 30 * 60_000).unref();
}

// Night shelters: DUSIB read at most once a day into ../.cache/winter (same loader as the website).
const sheltersLoader = createShelterLoader({
  read: async () => JSON.parse(await readFile(SHELTER_CACHE, "utf8")),
  write: async (d) => { await mkdir(dirname(SHELTER_CACHE), { recursive: true }); await writeFile(SHELTER_CACHE, JSON.stringify(d)); },
  fetchFn: fetch,
  locations: sheltersFile.locations as unknown as Parameters<typeof createShelterLoader>[0]["locations"],
});

const watchSessions = new Map<string, string>();
const ctx: AppContext = {
  issueDevWatchToken(userId) {
    const token = `dev.${userId}.${randomUUID()}`;
    watchSessions.set(token, userId);
    return token;
  },
  config: { ...configFromEnv(), devMode: true, realtime: null, webUrl: process.env.WEB_URL ?? "http://localhost:3000" },
  city: new MemoryCityRepo(),
  ...(liveEnabled ? { air, airFor: (c: CityId) => airByCity.get(c)! } : {}),
  trips: new MemoryTripsRepo(),
  alerts: new MemoryAlertsRepo(),
  users: new MemoryUsersRepo(),
  idempotency: new MemoryIdempotencyRepo(),
  pairing: new MemoryPairingRepo(),
  safety: new MemorySafetyRepo(),
  messenger: outbox,
  events: new MemoryEventPublisher(forward),
  routing: (city, aqi) => new ZoneGraphRoutingProvider(city, aqi),
  shelters: () => sheltersLoader(new Date()),
  fallbackRouting: (city, aqi) => new ZoneGraphRoutingProvider(city, aqi),
  ...defaultIds,
};
const routes = compile([...publicRoutes, ...askRoutes, ...tripRoutes, ...alertRoutes, ...routeRoutes, ...settingsRoutes]);

function userFrom(token: string | undefined) {
  const raw = token?.replace(/^Bearer\s+/i, "") ?? "";
  const paired = watchSessions.get(raw);
  if (paired) return { userId: paired, username: paired, clientId: "local-watch" };
  const m = DEV_TOKEN.exec(raw);
  return m ? { userId: m[1], username: m[1], email: `${m[1]}@local.dev` } : null;
}

function cors(res: ServerResponse) {
  res.setHeader("access-control-allow-origin", "*");
  res.setHeader("access-control-allow-headers", "authorization, content-type, idempotency-key, x-correlation-id, x-aeroscope-client, x-pairing-secret");
  res.setHeader("access-control-allow-methods", "GET, POST, PUT, DELETE, OPTIONS");
  res.setHeader("access-control-expose-headers", "x-correlation-id");
}

async function readBody(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  if (!chunks.length) return undefined;
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    return "__invalid__";
  }
}

const send = (res: ServerResponse, status: number, body: unknown) => {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
};

createServer(async (req, res) => {
  cors(res);
  const url = new URL(req.url ?? "/", `http://localhost:${PORT}`);
  if (req.method === "OPTIONS") return void res.writeHead(204).end();

  if (req.method === "POST" && url.pathname === "/dev/sign-in") {
    const body = (await readBody(req)) as { email?: string } | undefined;
    const slug = (body?.email ?? "demo").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "demo";
    return send(res, 200, { token: `dev.${slug}`, userId: slug, email: body?.email ?? `${slug}@local.dev`, expiresIn: 86_400 });
  }

  // Stands in for the /infra scenario table locally: the dashboard's scenario drives readings.
  if (req.method === "POST" && url.pathname === "/dev/scenario") {
    const body = (await readBody(req)) as { preset?: string; timeIndex?: number } | undefined;
    (ctx.city as MemoryCityRepo).scenario = { scenario: normalizeScenario((body ?? {}) as Parameters<typeof normalizeScenario>[0]), savedAt: new Date().toISOString() };
    return send(res, 200, (ctx.city as MemoryCityRepo).scenario);
  }

  if (req.method === "GET" && url.pathname === "/v1/dev/outbox") return send(res, 200, { messages: outbox.outbox });

  if (req.method === "GET" && url.pathname === "/v1/dev/stream") {
    const user = userFrom(url.searchParams.get("token") ?? undefined);
    if (!user) return send(res, 401, { error: "token required" });
    res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache", connection: "keep-alive" });
    res.write(": connected\n\n");
    const set = streams.get(user.userId) ?? new Set();
    set.add(res);
    streams.set(user.userId, set);
    const ka = setInterval(() => res.write(": ka\n\n"), 25_000);
    req.on("close", () => {
      clearInterval(ka);
      set.delete(res);
    });
    return;
  }

  const body = await readBody(req);
  const correlationId = (req.headers["x-correlation-id"] as string) ?? randomUUID();
  const apiReq: ApiRequest = {
    method: (req.method ?? "GET").toUpperCase(),
    path: url.pathname.replace(/\/+$/, "") || "/",
    params: {},
    query: Object.fromEntries(url.searchParams),
    headers: Object.fromEntries(Object.entries(req.headers).map(([k, v]) => [k, Array.isArray(v) ? v.join(",") : (v ?? "")])),
    body: body === "__invalid__" ? undefined : body,
    user: userFrom(req.headers.authorization),
    correlationId,
  };
  if (body === "__invalid__") return send(res, 400, { error: "Body must be JSON", code: "validation" });
  res.setHeader("cache-control", "no-store");
  if (apiReq.path === "/v1/trip" && apiReq.method === "GET" && apiReq.query.fixture) {
    const now = ctx.clock();
    const demo = devFixture(apiReq.query, "development", now);
    if (!demo || "error" in demo) return send(res, 400, { error: "Unknown fixture" });
    const result = await tripResponse(apiReq.query, { now, test: demo.test, snapshot: async () => demo.snapshot });
    return send(res, result.status, result.body);
  }
  if (apiReq.path.startsWith("/v1/winter") && apiReq.method === "GET" && apiReq.query.fixture) {
    const now = ctx.clock();
    const demo = winterFixture(apiReq.query, "development", now);
    if (!demo || "error" in demo) return send(res, 400, { error: "Unknown fixture" });
    const deps = { now, test: demo.test, snapshot: async () => demo.snapshot, shelters: async () => demo.shelters, warm: WARM_PLACES };
    if (apiReq.path === "/v1/winter/city") return send(res, 200, await cityWinterResponse(deps));
    if (apiReq.path === "/v1/winter/shelters") return send(res, 200, await sheltersResponse(deps));
    const result = await winterResponse(apiReq.query, deps);
    return send(res, result.status, result.body);
  }
  const out = await dispatch(routes, apiReq, ctx);
  res.setHeader("x-correlation-id", correlationId);
  if (out.html) {
    res.writeHead(out.status, { "content-type": "text/html; charset=utf-8" });
    return void res.end(out.html);
  }
  send(res, out.status, out.body);
}).listen(PORT, () => {
  console.log(`AEROSCOPE dev API on http://localhost:${PORT} (in-memory; dev tokens; SSE at /v1/dev/stream)`);
});
