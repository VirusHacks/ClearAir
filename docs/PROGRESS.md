# ClearAir Build Progress

Each stage appends one entry when it finishes: what was done, what changed from the plan and why, known issues, and what the next stage must know. Newest last.

## Stage 1: Separate ClearAir from Aura in AWS (done, 2026-12-18)

- Every deployed AWS name comes from `PROJECT` in `cloud/lib/config.ts`: `ClearAir-<stage>-*` stacks; `clearair-<stage>-*` tables, functions, alarms, Cognito clients and buckets; `CLEARAIR/<stage>` metrics; `/clearair/<stage>/*` SSM keys; the `clearair-cdk/` asset prefix. The CDK entry point is `cloud/bin/clearair.ts`.
- `cdk synth` (with `AWS_ACCOUNT_ID` set) produces only `ClearAir-prod-Data` and `ClearAir-prod-App`; Web appears once the website bundle exists. 113/113 cloud tests pass.
- **Unchanged on purpose (wire names):** the `x-aeroscope-client` header, the `aeroscope` AppSync namespace, the `aeroscopeAlert` push key, the `AeroScope.*` event names and the `AEROSCOPE_*` env vars. Changing them would break the watch and the website; revisit in Stage 6.
- `.env.local` and `cloud/.deploy.env` were copied from Aura (both git-ignored). `AEROSCOPE_API_URL` is commented out because it pointed at Aura's live API; ClearAir runs its own pipeline locally.
- **Before the first deploy (Stage 7):** create the S3 bucket `clearair-assets-<account>-ap-south-1`, put the three API keys in SSM under `/clearair/prod/`, and set `webUrl` in `cloud/cdk.json` (it is `http://localhost:3000` until the website exists).

## Stage 2: Fog and trip data (done, 2026-12-18)

**What was done**
- **Fog in the data.** The Open-Meteo weather request (`fetchWeatherAndFog` in `lib/live-data/sources/open-meteo.ts`, still one call) now also asks the forecast API for hourly `visibility`, `relative_humidity_2m` and `weather_code`. The snapshot carries them as the optional `fog` field (`FogForecast` in `types/live.ts`): `kind: "forecast"`, a label, `issuedAt` (the time we pulled it, because Open-Meteo doesn't publish the model run time) and up to 25 hours. Snapshots without the field still parse. A missing value is `null`, never "clear". Fog is not used anywhere in the zone or AQI code.
- **Metro stations.** `scripts/delhi/fetch-metro.ts` (run with `node scripts/delhi/fetch-metro.ts`) queries Overpass once inside `DELHI.bbox`, caches the raw response in `.cache/delhi/` and writes `data/delhi-metro.json`: 262 stations with the source, the download date (2026-12-18) and "© OpenStreetMap contributors (ODbL)". Interchanges appear once per line (e.g. "Anand Vihar (Blue Line)", "Anand Vihar (Pink Line)"). The few Gurugram Rapid Metro stations inside the box are included; they are enclosed too.
- **`lib/plan/`.** Pure functions, with 125 tests:
  - `config.ts` holds every threshold.
  - `sampling.ts`, `point.ts` (value and evidence per point), `route.ts` (legs per mode) and `trip-air.ts` (worst, time-weighted average, open minutes).
  - `actions.ts`, `fog.ts` and `school.ts` hold the rules.
  - `copy.ts` holds every sentence.
  - `request.ts` parses and validates the query.
  - `trip.ts` produces the `TripAnswer`.
  - `handler.ts` is the endpoint logic that both servers call.
- **Endpoints.**
  - `GET /api/trip` (Next.js) uses the local pipeline's snapshot, or `AEROSCOPE_API_URL` when it is set, and a straight-line route.
  - `GET /v1/trip` (cloud) is public. It reads the stored Delhi snapshot and routes road modes with Amazon Location when `routing` is `"amazon-location"`, falling back to a straight line on any error.
  - Both return the same JSON from the same `lib/plan` code.

**Changed from the plan, and why**
- **Low evidence gives no advice** (decided by the user on 2026-12-18). EXPERIENCE.md called Low "model only or farther/older readings" and withheld advice only for Unavailable, but the Stage 2 Done-when needs a trip with no nearby fresh station to say "No reliable reading". Actions are now given only on High or Medium. Low and Unavailable both show "No reliable reading". Low keeps the nearest zone value (CAMS model, or stations over 5 km away) as a labelled estimate in `air.estimate` and the reasons, never in the headline.
- **Point values use stations within 5 km read in the last 3 h**, blended by inverse distance squared (nearest 4). A point is High if one of them is within 2 km and read within 90 min. A station's missing PM size is not invented; the AQI uses only the sizes it reports.
- **A metro trip** is a walk to the nearest station, the ride (a straight line between the stations plus 5 min waiting) and a walk from the station nearest the destination. The walks count as open minutes, which matches the card's "Mask on for the 12-min walk to the metro". If both ends share a nearest station, the trip is a walk, and the reasons say so.
- **Bus counts as enclosed** (taken as an AC bus, per EXPERIENCE.md). It uses the car route with times ×1.4.
- **Amazon Location travel modes:** walk → Pedestrian; auto and two-wheeler → Scooter; car and bus → Car. Metro is not routed by road. One route per trip, with no alternatives.
- **A leave time more than 1 h ahead** uses the forecast for that hour, and the headline says "(forecast for 7 pm)". A past leave time is answered for now, with a reason. More than 24 h ahead is a 400.
- **Leave later** tries 1, 2 and 3 h after the leave time and suggests the first one that is a whole AQI category better. The forecast must be at most 12 h old (the snapshot's `generatedAt`). The point forecast is the nearest zone's forecast change applied to the station-based value.
- **School:** `planTrip` takes an optional `purpose: "school"` and returns `school` (worst AQI over 08:00–14:00 IST, or tomorrow's once school is over). Neither endpoint passes it yet. Stage 5 needs to add a query parameter (e.g. `&purpose=school`) to `lib/plan/request.ts`.
- **`/v1/trip` throttle:** 5 requests/s, burst 10 (a per-route setting, like the pairing routes), not the stage default of 25/50, because each request can call Amazon Location, which is billed per request. The public function got `geo-routes:CalculateRoutes`.
- **Dev request log:** `next dev` printed every request URL, coordinates included. `next.config.ts` now ignores `/api/trip` in `logging.incomingRequests` (development only; production builds don't log requests).

**Known issues**
- Port 3000 was in use by another local app during testing, so the dev server ran on 3001. The curl checks used `localhost:3001`.
- The fog limits (500 m and 200 m) and the school hours (08:00–14:00) are starting values in `config.ts`. Check IMD's exact limits before launch, as EXPERIENCE.md says.
- The fog forecast is taken at the city centre only (one point), so it is the same for every trip.
- The OpenAQ and CPCB feeds sometimes list the same site twice under different names (e.g. "Lodhi Road, New Delhi - IMD" and "IMD Lodhi Road, Delhi - IITM"), so a station count can include near-duplicates. This comes from the pipeline's 0.4 km dedupe; not changed in this stage.
- Amazon Location routing is covered by unit tests with a fake client only. It runs for real only once deployed (Stage 7).

**What the next stage must know**
- `TripAnswer` (`lib/plan/types.ts`) is the contract for the card, the 3D route and the watch:
  - `headline`, `actions[]` (at most 2, each with `kind` and `text`), `fog.text`, `evidence.text` and `reasons[]` are ready to show as they are.
  - `samples[]` gives the air every 500 m (`lat`, `lon`, `aqi` or `null`, `evidence`) for colouring the route.
  - `stations[]` has each station's distance and reading age for the pins and "Why?".
  - `sources[]` holds the attributions.
- Never compute advice in the UI. Show `actions` as given. A `null` `air.worst` means "No reliable reading", never good air.
- `fog` is separate from `air`. Draw it from `fog.level` and `fog.minVisibilityM`, never from the AQI.
- The snapshot's `fog.hourly` gives visibility per hour for the Stage 4 fog layer and slider.
- Coordinates must reach the API already rounded to 3 decimals, or the request is refused with a 400.
