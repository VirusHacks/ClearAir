# Stage 9 · Live winter data: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The backend knows tonight's cold for every Delhi district, every DUSIB shelter with last night's occupancy and a location when DUSIB publishes one, warm public places and the helplines. It serves them from `/v1/winter`, `/v1/winter/city` and `/v1/winter/shelters` (cloud) and matching `/api/winter…` routes (Next.js).

**Architecture:**
- Pure rules and parsers live in `lib/cold/`.
- The cold forecast is fetched **per district centroid** by the existing snapshot pipeline (`LiveSnapshot.cold`), so no user coordinates ever reach a third party.
- Shelter occupancy is parsed from DUSIB's single index page once a day and merged with locations taken once from DUSIB detail pages (`data/delhi-shelter-locations.json`).
- One handler (`lib/cold/handler.ts`) serves both Lambda and Next.js, like `lib/plan/handler.ts`.

**Tech Stack:** TypeScript, Vitest, Next.js 16 route handlers, AWS CDK (Lambda, EventBridge schedule, S3), Open-Meteo, OpenStreetMap Overpass.

**Spec:** [winter safety design](../specs/2026-12-19-winter-safety-design.md), [implementation plan](../../IMPLEMENTATION_PLAN.md), "Winter safety rules" in [EXPERIENCE.md](../../EXPERIENCE.md).

## Global Constraints

- Coordinates in requests: at most 3 decimals, inside `DELHI.bbox` (`lib/live-data/city.ts`). Never log coordinates.
- Every user-facing sentence lives in `lib/cold/copy.ts`, with English and Hindi.
- Cold levels use IMD absolute criteria: overnight minimum ≤ 4 °C is a cold wave, ≤ 2 °C a severe cold wave; feels-like ≤ 10 °C triggers the layers advice. These are named constants in `lib/cold/config.ts`. Without data the level is `"unknown"`, never mild.
- Cold never changes an AQI value or a fog level.
- Shelter text: "N of M beds used on the night of <date> (DUSIB)". Never "free" or "available now". Never store or return names or phone numbers of caretakers or officials.
- A shelter is pinned (`location` set) only when DUSIB's own map gives a point inside Delhi that isn't shared by more than 3 shelters. Otherwise it is listed under its district with `location: null` and no distance.
- DUSIB is fetched once a day, with a generic user agent. On failure, serve the last good copy with `reportedAt` and an `ageHours`, never blank.
- Deployed names come from `PROJECT` (`cloud/lib/config.ts`). No AWS actions.
- Helplines: DUSIB 14461 (toll-free, 24×7), WhatsApp 9871013284, Rain Basera app.

## Review Focus

1. **DUSIB changes its table layout:** the parser throws a named error, and the loader keeps serving the last good copy with its age. Test: an HTML fragment missing the header dates → `DusibFormatError`.
2. **A shelter has no report for 7 nights** (all "NA", e.g. summer shelters): `lastNight` is null and the text says "No report this week", never "0 used". Test in Task 4.
3. **A point outside every district polygon but inside the bbox** (a border or gap): use the nearest district centroid, still answering. Test in Task 3.
4. **The snapshot has no `cold`** (an old snapshot or an Open-Meteo failure): the level is `"unknown"` and there's no layers advice. The response still lists shelters and helplines. Test in Task 7.
5. **Two shelters share a DUSIB code across sections, or codes have leading zeros** ("001" vs "1"): codes stay strings as printed, and the merge keys on `nsid`. Test in Task 6.

---

### Task 1: Cold rules and copy

**Files:** Create `lib/cold/config.ts`, `lib/cold/level.ts`, `lib/cold/copy.ts`, `lib/cold/level.test.ts`

**Interfaces:**
- Produces:
  - `type ColdLevel = "severe-cold-wave" | "cold-wave" | "cold" | "cool" | "unknown"`
  - `coldLevel(minC: number | null, feelsLikeC: number | null): ColdLevel`
  - `layersAdvice(feelsLikeC: number | null): boolean`
  - `COLD_TEXT` (`level(l, lang)`, `layers(lang)`, `source`, `bedsLastNight(used, capacity, dateIso, lang)`, `noReport(lang)`)
  - `HELPLINES`
  - `type Lang = "en" | "hi"`

- [ ] Test `level.test.ts`:
  - `coldLevel(2, 0)` → `"severe-cold-wave"`; `coldLevel(4, 3)` → `"cold-wave"`; `coldLevel(8, 6)` → `"cold"` (`COLD_MAX_MIN_C = 10`); `coldLevel(14, 13)` → `"cool"`
  - `coldLevel(null, null)` → `"unknown"`
  - `layersAdvice(10)` true, `layersAdvice(10.5)` false, `layersAdvice(null)` false
  - `COLD_TEXT.bedsLastNight(27, 110, "2026-12-18", "en")` contains "27 of 110 beds used last night" and "18 Dec"
  - no text in either language matches `/free|available now|safe|healthy/i`
- [ ] Run `npx vitest run lib/cold/level.test.ts`. It fails.
- [ ] Implement it. `config.ts` holds `SEVERE_COLD_WAVE_MIN_C = 2`, `COLD_WAVE_MIN_C = 4`, `COLD_MAX_MIN_C = 10`, `LAYERS_FEELS_LIKE_C = 10`, each with an IMD and source comment. The level uses the lower of the minimum and feels-like for the "cold" band, and the minimum only for the cold-wave bands.
- [ ] The tests pass. Commit `feat(cold): cold levels, layers advice and bilingual copy`.

### Task 2: Districts

**Files:**
- Create `scripts/delhi/fetch-districts.ts`, `scripts/delhi/lib/districts.ts`, `scripts/delhi/lib/districts.test.ts`, `data/delhi-districts.json`
- Create `lib/cold/districts.ts`, `lib/cold/districts.test.ts`

**Interfaces:**
- Produces:
  - `interface District { id: string; name: string; centroid: GeoPoint; rings: [number, number][][] }` (lon, lat; simplified)
  - `DISTRICTS: District[]`
  - `districtAt(p: GeoPoint): District` (contains the point, else nearest centroid)

- [ ] Tests:
  - `districtAt({lat:28.613, lon:77.229})` → name matches /New Delhi/
  - a point in Dwarka → /South West/
  - a point inside the bbox but in no polygon → the nearest centroid's district
  - the script's `toDistrictFile` keeps source "OpenStreetMap", the download date, "© OpenStreetMap contributors (ODbL)", and every ring at ≤ 200 points
- [ ] Implement it.
  - Overpass query: `relation["boundary"="administrative"]["admin_level"="5"](area of Delhi NCT)`, `out geom`. Cache in `.cache/delhi/districts-overpass.json`, same endpoints and user agent as `fetch-metro.ts`.
  - Assemble the outer ways into rings and simplify with Douglas–Peucker at about 50 m. `id` is a slug of the name.
- [ ] Run `node scripts/delhi/fetch-districts.ts` once and commit the JSON. Commit `feat(cold): Delhi district boundaries`.

### Task 3: Cold forecast in the snapshot

**Files:**
- Modify `lib/live-data/sources/open-meteo.ts`, `lib/live-data/snapshot.ts`, `types/live.ts`
- Create `lib/live-data/sources/open-meteo-cold.test.ts`

**Interfaces:**
- Consumes: `DISTRICTS` centroids (Task 2).
- Produces:
  - `interface ColdPoint { id: string; at: GeoPoint; hourly: { time: string; tempC: number | null; feelsLikeC: number | null; windMs: number | null }[]; minTonightC: number | null }`
  - `interface ColdForecast { kind: "forecast"; source: "open-meteo"; issuedAt: string; points: ColdPoint[] }`
  - `LiveSnapshot.cold?: ColdForecast | null`
  - `fetchColdForecast(points: {id: string; at: GeoPoint}[], fetchFn, now): Promise<ColdForecast>`
  - `parseColdForecast(body, points, now): ColdForecast`

- [ ] Test, using a recorded two-location Open-Meteo response in `lib/live-data/sources/fixtures/cold.json`:
  - `parseColdForecast` gives 2 points, each with ≤ 25 hourly entries starting from the current hour
  - `minTonightC` is the minimum `temperature_2m` between 18:00 and 08:00 IST of the coming night
  - a missing hourly array → null values, never 0
  - a snapshot without `cold` still parses
- [ ] Run it. It fails.
- [ ] Implement it. One request:
  - `latitude=a,b,…&longitude=…`
  - `hourly=temperature_2m,apparent_temperature,wind_speed_10m`
  - `forecast_days=2`, `wind_speed_unit=ms`, `timezone=GMT`
  Call it from `buildLiveSnapshot` for Delhi only, with `settle()` so a failure gives `cold: null` and doesn't fail the snapshot.
- [ ] Web tests pass. Commit `feat(live): district cold forecast in the snapshot`.

### Task 4: DUSIB occupancy parser

**Files:** Create `lib/cold/dusib.ts`, `lib/cold/dusib.test.ts`, `lib/cold/fixtures/dusib-index.html` (a trimmed, redacted copy)

**Interfaces:**
- Produces:
  - `type ShelterSection = "building" | "porta-cabin" | "special-drive" | "temporary" | "tent" | "summer"`
  - `interface ShelterReport { reportedAt: string; dates: string[]; shelters: { nsid: number; code: string; name: string; section: ShelterSection; capacity: number; nights: { date: string; day: number | null; night: number | null }[] }[] }`
  - `parseOccupancyReport(html: string): ShelterReport`
  - `parseDetailLocation(html: string): GeoPoint | null`
  - `class DusibFormatError extends Error`

- [ ] Fixture: from `.cache/dusib/index.html`, keep the header and 2 rows from each section, including an all-"NA" row. Replace every 10-digit number and every "Sh./Smt." name in the popups with `X`. Add `lib/cold/fixtures/dusib-detail.html`, trimmed to the map script (the swapped `lng = 28.64…`, `lat = 77.23…`).
- [ ] Tests:
  - `reportedAt` = "2026-12-19T03:12:20.000Z" (08:42:20 IST)
  - `dates` = the 7 header dates as ISO dates
  - the first shelter is `{nsid:1, code:"001", section:"building", capacity:150}`, with `nights[0]` = `{day:40, night:66}`
  - "NA" → null
  - `JSON.stringify(report)` matches neither `/\d{10}/` nor `/Sh\.|Smt\./`
  - a fragment without dates → `DusibFormatError`
  - `parseDetailLocation` → `{lat:28.642, lon:77.239}`, choosing by value range (lat 28–29.1, lon 76.7–77.6) and rounding to 3 decimals; no coordinates → null
- [ ] Implement it.
  1. Remove the popup blocks `<div id="sp\d+">…</div>` before reading cells.
  2. Read `nsid` from the popup's `ns-detail.php?nsid=` link first, mapped by row order.
  3. The section comes from the `<td colspan="18">` row before each shelter.
  Use string and regex parsing; no new dependency.
- [ ] The tests pass. Commit `feat(cold): parse DUSIB occupancy and detail locations without personal data`.

### Task 5: Shelter locations and warm places (data scripts)

**Files:**
- Create `scripts/delhi/fetch-shelters.ts`, `data/delhi-shelter-locations.json`
- Create `scripts/delhi/fetch-warm-places.ts`, `scripts/delhi/lib/warm.ts`, `scripts/delhi/lib/warm.test.ts`, `data/delhi-warm-places.json`

**Interfaces:**
- Consumes: `parseOccupancyReport`, `parseDetailLocation`, `districtAt`.
- Produces:
  - `delhi-shelter-locations.json` = `{ source, downloadedAt, locations: Record<nsid, {lat, lon} | null>, unmatched: number[] }`
  - `delhi-warm-places.json` = `{ source, downloadedAt, attribution, places: { id: string; kind: "hospital" | "metro" | "railway" | "gurdwara"; name: string; lat: number; lon: number; hours: string | null }[] }`

- [ ] Warm test: `parseWarmPlaces(elements)` keeps hospitals only with `emergency=yes` or `opening_hours=24/7`, metro and railway stations, and gurdwaras. It drops elements without a name, rounds to 3 decimals and de-duplicates by name within 150 m.
- [ ] Implement both scripts.
  - Shelters: read the cached index, fetch each `ns-detail.php?nsid=N` at most once (1 request/s, cache `.cache/dusib/detail/N.html`). Drop points shared by more than 3 shelters. List the misses in `unmatched`.
  - Warm places: Overpass over `DELHI.bbox`, cached like metro.
- [ ] Run both and commit the data with counts reported. Commit `feat(cold): shelter locations from DUSIB maps and warm public places from OSM`.

### Task 6: Shelter model and local loader

**Files:** Create `lib/cold/shelters.ts`, `lib/cold/shelters.test.ts`, `lib/cold/local-shelters.ts`

**Interfaces:**
- Consumes: `ShelterReport`, the locations file, `districtAt`.
- Produces:
  - `interface Shelter { nsid: number; code: string; name: string; section: ShelterSection; capacity: number; for: "men" | "women" | "family" | "children" | "general"; district: string | null; location: GeoPoint | null; lastNight: { date: string; used: number } | null }`
  - `interface ShelterData { reportedAt: string; fetchedAt: string; shelters: Shelter[] }`
  - `mergeShelters(report, locations): ShelterData`
  - `nearestShelters(p: GeoPoint, data: ShelterData, n: number): (Shelter & { distanceKm: number })[]` (located only)
  - `localShelters(now): Promise<ShelterData | null>` (cache `.cache/winter/shelters.json`, refreshed when older than 24 h, keeping the last good copy on failure)

- [ ] Tests:
  - `lastNight` is the latest date with a non-null night value; all-NA → null
  - `for` comes from name keywords (Women/Mahila → women, Family → family, Children/Bal → children, Men → men)
  - an unlocated shelter has `district: null` and `location: null`
  - `nearestShelters` never returns unlocated ones and sorts by distance
  - "001" and nsid 1 merge correctly
  - the summer section is excluded from `nearestShelters` between 1 Nov and 15 Mar IST
- [ ] Implement it. The local loader shares `fetchShelterReport(fetchFn)` (one GET with the generic UA) with the cloud ingest.
- [ ] The tests pass. Commit `feat(cold): shelters with last night's use, district and nearest search`.

### Task 7: Winter handler and Next.js routes

**Files:** Create `lib/cold/handler.ts`, `lib/cold/handler.test.ts`, `app/api/winter/route.ts`, `app/api/winter/city/route.ts`, `app/api/winter/shelters/route.ts`, `lib/cold/dev-fixture.ts`

**Interfaces:**
- Consumes: Tasks 1–6.
- Produces:
  - `WinterDeps { now: Date; snapshot(): Promise<LiveSnapshot|null>; shelters(): Promise<ShelterData|null>; warm: WarmPlace[] }`
  - `winterResponse(query, deps)` → `{ status, body: WinterAnswer }`
  - `cityWinterResponse(deps)`
  - `sheltersResponse(deps)`
  - `WinterAnswer = { version: 1; generatedAt; district: {id, name}; cold: { level, nowC, feelsLikeC, minTonightC, windMs, layers, issuedAt, source } | null; shelters: (Shelter & {distanceKm})[]; warmPlaces: (WarmPlace & {distanceKm})[]; sheltersReportedAt: string | null; sheltersAgeHours: number | null; helplines; text: {…both languages}; test? }`

- [ ] Tests:
  - India Gate → district /New Delhi/, 5 shelters and 5 warm places sorted by distance, every shelter with `lastNight` text including the date
  - `at=28.6129,77.2295` (4 decimals) → 400
  - outside Delhi → 400
  - snapshot without cold → `cold: null`, level unknown, shelters still present
  - shelters loader null → `shelters: []`, `sheltersReportedAt: null`, helplines present
  - `cityWinterResponse` lists every district with shelter count, beds used last night (sum), min tonight and level
  - the fixture `?fixture=cold-wave` works only in development and is labelled test data
- [ ] Implement it. The routes mirror `app/api/trip/route.ts`: `connection()`, no-store, the proxy to `AEROSCOPE_API_URL` when set, otherwise `localSnapshot` plus `localShelters`.
- [ ] Commit `feat(api): winter answer, city summary and shelter list`.

### Task 8: Cloud routes and daily shelter ingest

**Files:**
- Create `cloud/functions/handlers/shelter-ingest.ts`
- Modify `cloud/functions/app/public.ts`, `cloud/functions/app/context.ts`, `cloud/lib/app-stack.ts`, `cloud/lib/data-stack.ts` (if a bucket prefix is needed), `cloud/scripts/dev-server.ts`, `cloud/test/stacks.test.ts`, `cloud/test/api.test.ts`

**Interfaces:**
- Consumes: `winterResponse`, `cityWinterResponse`, `sheltersResponse`, `fetchShelterReport`, `mergeShelters`.
- Produces:
  - routes `GET /v1/winter`, `/v1/winter/city`, `/v1/winter/shelters` (public, throttled like `/v1/trip`)
  - Lambda `ShelterIngest`, scheduled `cron(30 3 * * ? *)` (09:00 IST), writing `winter/shelters.json` to the archive bucket (not lifecycle-expired) and keeping the previous file on failure
  - `ctx.shelters()` reads it, cached for 10 minutes

- [ ] Tests:
  - the stack has the `ShelterIngest` function and the schedule
  - the public function can read `winter/*`
  - `GET /v1/winter?at=28.613,77.229` through `dispatch` returns 200 with in-memory shelters
  - the dev server serves the same three routes
- [ ] Implement it and run `cd cloud && npm run typecheck && npm test`. Commit `feat(cloud): winter routes and daily DUSIB shelter ingest`.

### Task 9: Cold on the trip

**Files:** Modify `lib/plan/types.ts`, `lib/plan/trip.ts`, `lib/plan/trip.test.ts`

**Interfaces:**
- Produces: `TripAnswer.cold?: { feelsLikeMinC: number | null; feelsLikeMaxC: number | null; coldMinutes: number; layers: boolean; level: ColdLevel; text: string } | null`

- [ ] Tests:
  - a snapshot with cold → `cold.level`, feels-like range over the trip window at the districts of from and to, `coldMinutes = openMinutes` when `layers`
  - no cold → `cold: null`
  - AQI, fog and actions are unchanged with or without cold (deep-equal)
- [ ] Implement it, then run the web and cloud checks. Commit `feat(plan): cold on the trip answer`.

### Task 10: Verify and record

- [ ] Run `npm run lint && npm run typecheck && npm test && npm run build -- --webpack`, then `cd cloud && npm run typecheck && npm test`.
- [ ] With the dev servers running, capture JSON for `/api/winter?at=28.613,77.229`, a point in an outer district (Narela 28.85,77.09), `/api/winter/city`, and a trip with `cold`. Simulate DUSIB down by blocking the fetch, and show the last good copy with its age.
- [ ] Update the design, prompt and roadmap endpoint names (`/v1/winter/city`, `/v1/winter/shelters`). Add a PROGRESS entry with counts (shelters, located, unmatched, warm places, districts) and known issues. Commit `docs: record Stage 9`.
