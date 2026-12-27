# ClearAir Build Progress

Each stage appends one entry when it finishes: what was done, what changed from the plan and why, known issues, and what the next stage must know. Newest last. See the [current release](RELEASE.md) for deployment status.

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

## Stage 3: Real 3D Delhi (done, 2026-12-18)

**Pilot area** (`lib/cities/delhi-bounds.ts`): 28.585–28.675 N, 77.180–77.282 E, 9.95 × 9.97 km. Origin 28.630 N, 77.231 E. It covers Connaught Place, Mandi House, ITO, India Gate, Karol Bagh (west edge), Khan Market and Lodhi Garden (south) and the Yamuna (east). Metro: the Yellow line (Rajiv Chowk, Patel Chowk, Central Secretariat), the Blue line (Rajiv Chowk, Barakhamba, Mandi House, Pragati Maidan) and the Violet line (Mandi House, ITO, Janpath, Khan Market).

**Live stations inside the box** (local pipeline, 2026-12-18 16:08 IST; 10 feeds, 8 sites):
- CPCB: ITO, New Delhi (28.629, 77.241)
- DPCC: Mandir Marg (28.636, 77.201)
- DPCC: Major Dhyan Chand National Stadium (28.611, 77.238)
- DPCC: Talkatora Garden (28.622, 77.195)
- DPCC: Commonwealth Sports Complex (28.616, 77.272)
- IITM: Chandni Chowk (28.657, 77.227)
- OpenAQ "New Delhi" (28.636, 77.225)
- Lodhi Road: three feeds from about the same site (IMD and IITM, via OpenAQ and data.gov.in)

**What was done**
- **Projection:** `lib/cities/projection.ts` holds the one projection every city uses. `mumbai-bounds.ts` now builds its exports from it, and a test proves the numbers are bit-identical to the old formula.
- **Pipeline:**
  - `scripts/mumbai/` moved to `scripts/geo/`. Every city-specific constant now lives in `scripts/geo/cities/<city>.ts`: bounds, origin, folders, Overpass layers, and the optional features (coast, maritime, landmarks, transit routes, special lighting, zones, trees, rooftop tanks).
  - Usage: `node scripts/geo/fetch-sources.ts <city>`, then `node scripts/geo/build-assets.ts <city>`.
  - `cities/mumbai-before.json` was extracted mechanically from the old scripts at the previous commit, and `cities.test.ts` checks the Mumbai config against it: bounds, folders, raster and tile sizes, every Overpass query character for character, routes, landmarks, ferries, Queen's Necklace patterns and attribution.
  - Mumbai was not re-downloaded or rebuilt, so `public/geo/mumbai/` is untouched.
  - `build-assets.ts` now refuses to run if the city's cache is missing. Before, it deleted the output folder first.
- **Delhi build:**
  - Download: 8 Overpass layers, 9 building tiles and 4 terrain tiles, cached in `.cache/geo/delhi/`.
  - Contents: 20,423 buildings, of which 388 schools and 177 offices are highlighted. Roads: 2,808 major, 6,757 minor. 362 rail ways, 30 of them underground metro, drawn dashed at street level. 36 metro stations. 39 lakes, and the Yamuna painted as water.
  - Terrain is measured from the lowest point (197.7 m above sea level), with 58 m of relief.
  - Size: **4.20 MB** on disk (4,197,460 bytes; `du -sh` shows 4.3M).
  - The build takes about 5 s.
- **Renderer:**
  - `components/world/mumbai/` moved to `components/world/geo/`, with `MumbaiCanvas` → `GeoCanvas` and `MumbaiScene` → `GeoScene`.
  - The city (`components/world/geo/city.ts`: assets, projection, home view, features, frame loop) and its store are props of `GeoCanvas`, passed down by context inside the Canvas.
  - The scene's state types moved to `store/geo-scene.ts`. Mumbai keeps its store, and Delhi has `store/delhi-map-store.ts`, so the two cities never share state.
  - Delhi turns off the sea, shore, coast walls, traffic, trains, ferries, aircraft, clouds, rain, Mumbai landmarks, the zone heatmap and live pins. It uses `frameloop="demand"` and keeps the DPR cap, `PerformanceMonitor` and the "3D view unavailable" fallback.
- **`/app`:** the Delhi scene full screen, with the OSM credit always visible. `/map` and `/map/mumbai` still work.

**Changed from the plan, and why**
- **5 MB budget:**
  - Delhi's binaries ship gzip-compressed (`*.bin.gz`), unpacked in the browser with `DecompressionStream`.
  - Indices are 16-bit wherever a mesh has fewer than 65,536 vertices.
  - Tiles are 2 km. The whole area is shown at once (`nearDistance: Infinity`), so there is no overview building layer.
  - Uncompressed, the same data was 9.3 MB. Every one of these is a config switch, off for Mumbai.
- **Lines are clipped to the box** (`clipLinesToBounds`, Delhi only), so roads and rails crossing the edge no longer hang off the map.
- **Highlights:** schools are school, college and university buildings, plus any building on a school or college campus (`amenity=school|college|university|kindergarten`). Offices are `building=office`, government buildings and anything tagged `office=*`. They are told apart by tone and window pattern, not hue: near-white schools, slate offices. DESIGN_SYSTEM.md reserves colour for air quality.
- **Metro:** the metro is drawn neutral (no line colours) for the same reason. Underground lines are an 8 m dashed band, so they can be followed from the overview.
- **Colours:** Delhi's ground colours are desaturated to 55% and its everyday buildings to 45%, so the air drawn in Stage 4 stands out.
- **User agent:** the Overpass client now identifies as `clearair-geo-preprocess/1.0`.
- **`demand` mode fixes:** a finished tile download, or a skipped tile check, now asks for the next frame. Without that, tiles never loaded.

**Evidence**
- **Performance:** at 390 × 844, DPR 3 (capped to 1.5 on mobile), with 4× CPU slowdown, continuous camera motion rendered 924 frames in 8 s: **115.7 fps**, median 8.3 ms, 95th percentile 10.0 ms, worst 35 ms, 51 draw calls per frame. The GPU is this Mac's (DevTools throttles only the CPU). Idle, it issued 0 draw calls in 4 s.
- **Mumbai before and after** (1440 × 900, day lighting, same camera actions): screenshots in `.cache/screenshots/stage3/` (git-ignored):
  - `mumbai-before-*.png` and `mumbai-after-*.png`
  - `mumbai-side-by-side-*.png`
  - `mumbai-diff-*.png`
  The pixel diff is confined to time-varying content: animated sea and foam, drifting clouds, live AQI numbers, and the weather and snapshot time. Land, buildings, roads and landmarks are identical.
- **Delhi** at phone size: `delhi-app-phone-overview.png` and `delhi-app-phone-closeup-v1.png`.

**Known issues**
- 96% of Delhi building heights are estimated (OSM rarely tags them).
- Station markers have no name labels yet (Stage 5 UI).
- Central Delhi's metro runs mostly underground, so its lines are dashed. Where OSM leaves out tunnel geometry, a line has gaps.
- `Landmarks.tsx` still holds Mumbai coordinates: it is Mumbai's landmark models and only renders where a city turns landmarks on.
- `DecompressionStream` needs Safari 16.4+ or Chrome 80+. Older browsers get the "3D view unavailable" fallback.

**What the next stage must know**
- **Projecting points:** `delhiToWorld(lat, lon)` gives world units (1 unit = 10 m, x east, −z north). Use it for pins, the route and stations.
- **Terrain height:** `groundY(assets.terrain, x, z)` (`components/world/geo/geo.ts`).
- **Adding to the scene:** inside `<GeoProvider>`, `useGeoCity()` and `useGeoStore()` give the city and its store. New Delhi layers mount in `GeoScene` behind a city feature flag.
- **Rendering on demand:** call `invalidate()` after changing anything that isn't React props, such as uniforms or the camera in effects.
- **Shared shader uniforms:** `shared` in `shaders.ts` (`uTime`, `uNight`, `uSaturation`…) is how per-frame values reach the materials.
- **Rebuilding Delhi:** `node --no-warnings scripts/geo/build-assets.ts delhi` (cache in `.cache/geo/delhi/`, about 5 s).

## Stage 4 — The air you can see (2026-12-18)

- The Delhi map frames a trip and shows a route coloured by sampled AQI, From and To pins, and station readings with ages. Tap a station label to see its AQI. Labels yield to the endpoints and panels when space is tight.
- Route-weighted PM2.5 drives warm haze and one instanced particle draw. The separate cool fog layer uses a single city-wide visibility forecast. The slider steps through forecast hours or compares today with an AQI 50 illustration that keeps today's visibility. Missing readings use grey dashes and disable the illustration. After-midnight hours say tomorrow.
- Stage 5 can replace the URL input in DelhiMap with usePlanStore.setTrip and load. The store remembers only the rounded manual trip, mode and leave time. Keep raw device location out of persistence. The scene reads answer.timeline and slider. The answer's air.forecastIssuedAt is the snapshot collection time, separate from fog.issuedAt. Failed and superseded requests clear the old answer.
- Development example: `/app?from=28.606,77.236&to=28.642,77.210&mode=metro&fixture=very-poor-fog`. Other fixtures are `clean`, `poor` and `very-poor`. These are labelled synthetic snapshots from fixtures.ts using public station sites. Archived observations remain Stage 7 work. Production rejects the fixture parameter. Next development logs exclude both trip URL entry points.
- Switched Tailwind to PostCSS because the Turbopack-only loader left the production Webpack bundle without layout utilities. Verified the emitted CSS and both colour schemes.
- Chrome at 390 × 844, DPR 3 capped to 1.5. In `.cache/screenshots/stage4/` (ignored), `clean.png`, `moderate.png`, `very-poor.png` show worst AQI 48, 186 and 392. `dense-fog.png` changes visibility from 8 km to 100 m at the same 392. `later.png` shows 450, `comparison.png` shows 50. The camera stayed fixed.
- At 4× CPU slowdown Chrome drew 771 particle frames at 118.8 fps, p95 10 ms, on the Mac GPU. No idle particle draws under reduced motion. Simulated document visibility gave 30 draws before hiding, zero during a hidden second and 31 after returning. Switching automated tabs did not itself change document.hidden. Physical phone performance remains unverified.
- Web lint, typecheck, 279 tests and Webpack build passed. Cloud typecheck and 126 tests passed. No deployment.

## Stage 5 — The phone screen (2026-12-18)

- Both `/` and `/app` show the ClearAir planner. The previous landing page and dashboards remain in the repository outside the planner navigation. The map has a keyboard-accessible alternative with eight pilot landmarks. The place list, saved places and card work independently of WebGL.
- The first map tap sets the destination with GPS, or the origin without it. Manual pins, Office, School, transport and leave time persist locally. A device fix is rounded before use and never persisted. Reopening a GPS trip reacquires the origin. A remembered time that has passed rolls forward to the next occurrence in India.
- The card shows the trip answer, actions, fog, patterned evidence, mode and leave-time controls. Why opens the station distances, ages, forecast sources, reasoning and credits. Compare opens the Stage 4 slider. The camera accounts for the card height.
- Both trip endpoints accept `purpose=school`. The school heading refers to tomorrow after 2 pm IST. The air is the worst school-hours AQI at the destination. Fog and evidence still describe the journey. For Stage 6, use the same TripAnswer fields and keep the existing wire names.
- Chrome at 390 × 844 on the development very-poor-fog fixture, measured from the destination tap to the card's Why control. GPS granted took 101 ms with one tap, denied took 74 ms after the second tap. These timings exclude live provider latency. Reopening restored the school trip. Keyboard-only selection with WebGL disabled produced a card. Lighthouse accessibility was 100/100. A separate visible-label warning on station buttons prompted an accessible-name fix.
- Screenshots under `.cache/screenshots/stage5/` (ignored): `allowed-start.png`, `allowed.png`, `denied-start.png`, `denied.png`, `school.png`, `reopened.png`, `why.png`, `modes.png`, `walk.png`, `no-webgl-keyboard.png`. Lighthouse JSON is in `.cache/stage5-a11y.json`.
- Lint, web and cloud typechecks, 286 web tests, 127 cloud tests and the Webpack production build passed. No watch or AWS changes were deployed.

## Stage 5.5 — Street journey preview (2026-12-18)

- Added at the user's request before the watch. Choose Preview my journey on the trip card to descend from the Delhi overview. Street, Follow and Aerial share playback, seek, replay and 1×–32× speed controls. Reduced motion enters paused without a flight. Back or Escape restores the planner.
- Walking uses the footpath. Car, auto, bus and two-wheeler use different camera heights and vehicle frames. Metro shows the walks and a schematic overhead transfer between stations. The street meshes, traffic, trees, lamps, facades and shadows are illustrative. This is not a surveyed street reconstruction or a navigation route.
- The Delhi geography build now generates streets.bin.gz from cached OSM ways. To regenerate only the graph run `node scripts/delhi/build-streets.ts` from the repo root with the Stage 3 cache. The preview loads the 336 KiB graph on demand and searches locally. Disconnected streets can prevent a preview. The planner still estimates its route independently. No trip API, persistence, watch or AWS changes.
- Air opens the Stage 4 time and clean-day comparisons. The nearest planner sample within 500 m supplies AQI, PM-based haze and particles. Farther away the label switches to Trip worst. Missing values remain unknown. Forecast visibility affects fog independently. Particle size and haze are illustrative.
- Checked Chrome at 390 × 844 with synthetic very-poor data from India Gate to Connaught Place. Local captures in `.cache/screenshots/journey/` include `car-street.png`, `car-clean.png`, `walk-street.png`, `walk-clean.png`, `walk-follow.png` and `walk-back.png`. Motion and reduced motion were exercised on desktop Chrome. Physical phone performance is unverified.
- Web lint, typecheck, 293 tests and Webpack production build passed. Cloud typecheck and 127 tests passed. No deployment.

## Stage 5.5 — Winter journey update (2026-12-18)

- A low sun, cool shadows, depth-based mist, lamp and vehicle halos, road sheen and illuminated particles now follow the moving view. The sun is composed relative to the initial bearing for the illustration. The optional Winter mist control illustrates 100 m visibility without changing measured or forecast AQI. The moving inset uses the same local street graph.
- Checked Chrome at 390 × 844. See `.cache/screenshots/journey/winter-car-street.png`, `winter-car-mist.png` and `winter-car-clean.png`. Web lint, typecheck, 295 tests and the Webpack build passed. The shader is illustrative. On-device GPU performance remains unverified.

## Stage 6 — Pairing decision before implementation (2026-12-18)

- Keep the existing watch-generated code and authenticated web claim. Include the manually saved, rounded trip in the existing conditional approval. Only the watch holding the pairing secret can read it during the approved, unexpired window. Remove it on consumption, retain the saved plan on the watch and clear it on sign-out. GPS origins require a manually selected pin first.
- This avoids another user record, sync service or new auth route. Pair again to replace the plan. The watch requests a fresh answer from /v1/trip. Keep x-aeroscope-client and aeroscopeAlert compatible. Local notifications only.

## Stage 6 — Apple Watch (2026-12-19)

- Implemented the pairing decision above. The watch generates the code and the phone's **Connect your watch** sheet approves it. GPS starts need a manual pin first. Only a validated trip is attached to the short-lived approval. Tests cover excessive precision, unexpected fields, wrong secrets, expiry and reusing a code. The local server consumes a trip approval on delivery. Cognito consumes it on proof verification.
- The phone forwards validated requests to the configured ClearAir /v1/trip API, avoiding the old discrepancy between a locally estimated road and a server route. The API emits glance copy including the school and unavailable cases. The watch retains its local plan across launches and deletes it on disconnect or API change. Re-pair to replace the plan.
- Reused the watch pairing client, model, Trip page, time-weighted exposure and pause/resume/end logic. Watch GPS fixes select nearby planner samples on-device, with no location upload or replay queue. The other two pages are the glance and minimal settings. The companion only gives pairing instructions. The default URL and team are empty and the bundle prefix is app.clearair. The wire names x-aeroscope-client and aeroscopeAlert remain unchanged for compatibility.
- Local reminders use a rolling 28-day schedule. Opening the app or receiving background refresh replenishes it. A dated answer older than an hour at delivery is replaced with a neutral prompt. No remote push registration. For local setup, see watch/README.md.
- Verified Chrome at 390 × 844 and the watchOS 27 Series 12 simulator against the same local API. India Gate to Connaught Place, walk, synthetic very-poor-fog. The phone and watch matched on “Very Poor on your trip”, “Mask on (N95) for the 40-min walk” and the dense fog line. Local screenshots in `.cache/screenshots/stage6/` include phone.png, approval.png, glance.png, trip-summary.png, settings.png, reminder.png, reminder-off.png and cold-launch.png. The simulator ran start, pause, resume and end, showed average and peak AQI 390, delivered the scheduled notification at 00:42 and retained the plan on relaunch. The test reminder was turned off.
- Web lint, typecheck, 297 tests and Webpack build passed. Cloud typecheck and 128 tests passed. Swift passed 94 tests including the local HTTP contract. Both watch and companion simulator builds succeeded. Hardware GPS, battery use, long-term refresh scheduling and deployed Cognito remain unverified. No AWS actions or deployment. Stage 7 will need explicit approval before each AWS action.

## Product planning handoff after Stage 6 (2026-12-19)

- **Next session** — Read [PRODUCT_ROADMAP.md](PRODUCT_ROADMAP.md) for the first-visit and returning-trip flows, acceptance criteria and walkthrough. Complete one stage at a time.
- Stages 6.5–6.9 are proposed work before the existing Stage 7 deployment. Stage 8 covers usability and release checks. The first priorities are Home and navigation, then search, saves and comparison. The existing planner, winter scene and watch are the starting point.
- Local development can proxy trips to a separate API. Synthetic fixtures and live station coverage are different. Check data provenance before diagnosing an outage. The last local development ports were 3001 for the web app and 8787 for the API. These are machine-specific observations, not deployment settings.
- Documentation only. No application changes, service restarts or AWS actions. The new screens and proposed device checks have not been implemented or run.

## Stage 6.5 — Home and navigation (2026-12-19)

Home now opens with a central Delhi trip picker or a refreshed trip brief. The brief leads with the destination, mode and departure, then the planner’s answer, actions, visibility forecast, evidence and Why. Reading ages are relative to the displayed IST check time. The three outlook cells use the first three timeline entries, including gaps. Each opens the original slider at that index. The decorative skyline on first visit conveys no air or weather data.

Explore uses the existing Delhi scene, station evidence, recenter control and landmark list. WebGL failure puts the list directly on screen. Trips shows a plan and Office and School shortcuts. Me explains storage, confirms local removal and opens the existing watch sheet. The planner owns navigation and mounts one scene only for map interactions, comparison or journey preview. Browser history holds view choices without trip inputs. Direct links import manual pins once and remove trip parameters from the current address so edits and removal survive reload.

### Evidence

Local captures are in `.cache/screenshots/stage65/` (ignored). Checked in Chrome at 390 × 844 in light and dark themes.

- **First visit and keyboard** — Zero location calls on entry, one on explicit request. After denial, Tab and Enter selected India Gate and Connaught Place. Simulated timeout and out-of-area results kept the list available. A delayed fix did not replace a manual choice. See `first.png`, `denied.png`, `outside.png` and `answer.png`.
- **Return and privacy** — Reload made a new trip request and restored the manual route and mode. A granted device fix left the stored origin null. Reload offered both choices with zero permission requests. Confirmed removal deleted the planner storage key. See `restored.png`, `gps-return.png` and `me.png`.
- **Decision at phone size** — The existing service returned HTTP 200 for India Gate to Connaught Place by Metro, with current station basis, Medium evidence, three stations and an oldest reading of about two hours at the check. See `service.png`. The labelled development fixture in `answer.png` shows the headline, mask action, dense fog forecast and station age together without scrolling or a camera. See also `why.png`, `light.png` and `comparison.png`.
- **Navigation and continuity** — Checked zero canvases on Home, one in Explore, Recenter, browser Back across tabs, focus restoration after Why, comparison and journey exit, Office reuse after changing destination, saved School after reload, and the pairing code sheet. With WebGL disabled, selected a different destination from Explore. See `explore.png`, `fallback.png`, `empty.png`, `trips.png`, `school.png`, `journey.png` and `pairing.png`.
- **Recovery** — Held and aborted a request in Chrome, retried successfully, toggled offline and retried after reconnect. A development fixture trip beyond fresh station coverage gave Low evidence, no air advice and hatched gaps. See `loading.png`, `failed.png`, `offline.png`, `retry.png` and `missing.png`.
- **Direct entry** — Both `/` and `/app` opened the linked walking trip with the same labelled fixture answer. See `root-link.png` and `app-link.png`. Store tests also cover linked school purpose and departure, clearing during a request and retry after disconnect.
- **Checks** — Web lint, TypeScript, 301 tests across 33 files and the Webpack production build passed. Cloud TypeScript and 128 tests across seven files passed. No service restart, deployment or AWS change.

### Handoff

Stage 6.6 can extend `TripControls.tsx` and the existing picker in `usePlanner.ts`. Preserve version 1 manual saves, the GPS exclusion in `rememberedPlan`, and request cancellation on removal, disconnect and trip changes. The current comparison only changes the view. There is no alternative-trip engine or new API. Device checks used desktop Chrome phone emulation, including simulated GPS and network failures. Physical phone testing, participant timing and a fresh watch pairing were outside this check. Live provider availability and reading ages vary.

## Stage 6.6 — Find a place and compare a trip (2026-12-19)

One **Plan a trip / Edit trip** sheet now holds both ends, swap, mode, departure, use my location and choose on the map. Search is local only (`lib/plan/places.ts`). It covers the eight landmarks and the 38 in-pilot metro stations from `data/delhi-metro.json`, with aliases (CP, JLN, Red Fort, NZM, Lodi Garden…), punctuation-insensitive matching and kind labels that tell Mandi House the landmark from Mandi House the station and the two Welcome platforms apart. Arrow keys, Enter, Escape-to-clear and a no-results state work. A dashed outline in the map marks the pilot area and the camera frames it while picking. Edits stay in a draft until **Show trip**, so closing the sheet changes nothing.

Saved places gained Home, custom names, rename, remove and a single-step undo. Version 1 Office and School saves load unchanged. Recents hold up to six public catalogue IDs selected on this device, with per-item removal and clear-with-undo. Free-form searches, map pins and GPS never enter recents. Changing the destination recomputes school purpose, and removing or restoring School reloads the trip.

**Compare** on Home opens one alternative, either another mode for the same departure or another departure for the same mode. Both columns show trip time, minutes in the open, trip AQI with basis and age, visibility forecast, evidence and whether the route is an estimate. The alternative lives in a scoped store (`store/comparison.ts`) and only **Apply** writes it, reusing the checked answer without a second request. Cancel, close, a failed request, a superseded or late response, a changed baseline and an expired departure all leave the active plan untouched. An explicit no-reliable-reading answer is shown as such, not as a failure.

### Changed from the plan, and why

- **Expired departures.** Reopening keeps Stage 5's contract: a remembered time that has passed rolls to its next IST occurrence, which suits a daily commute. A departure that passes while the app is open switches to Leave now with a visible notice, because the person is probably about to go. The draft had made reopening use Leave now too. I restored the roll-forward with a test.
- **History after a reload.** A reload kept the old sheet state on the current history entry. Back from the next sheet then reopened a sheet that was no longer showing, and on first visit Show trip appeared to do nothing. On mount, the current entry is now reset to Home.
- **Keyboard focus.** After the second place, focus moves to Show trip instead of the page body. After a location attempt ends without a start, focus moves to the search field.

### Evidence

Chrome at 390 × 844 against the running local services (web 3001, API 8787), live station data (Medium evidence, readings about 2 h 20 min old at the check). Captures in `.cache/screenshots/stage66/` (ignored).

- **Walkthrough, location denied, keyboard only.** Use my location was denied and focus went to search. `India Gate` + Enter, then `CP` + Enter, focused Show trip. Enter showed the card: “Very Poor on your trip”, AQI 350, N95 for the 22-min walk to and from the metro, 6.9 km forecast visibility, 8 stations. See `first.png`, `search-alias.png`, `empty-search.png` (`zzqx`) and `answer.png`.
- **Save and reopen.** Reload restored India Gate → Connaught Place by Metro and made one fresh request.
- **Compare walking with metro.** Metro 36 min with 22 min in the open, AQI 350, versus Walk 40/40 min, AQI 352, 6.2 km. See `compare-walk.png`. Cancel left storage byte-identical and made no request. Apply set mode walk, showed the 40-min walk card with no new request and returned focus to Compare. The street preview then followed the footpath (`applied-preview.png`).
- **Failed alternative.** A 503 for Bus showed the retry message with Apply disabled and the plan still Walk (`compare-failed.png`). Departure 8:30 am came back as a labelled forecast with source and age (`compare-time.png`).
- **Expired departure.** A stored time an hour in the past reopened as “tomorrow 12:55 am”. A time 8 s ahead switched to Leave now with the notice while open (`expired.png` shows the notice).
- **GPS privacy.** With a stubbed granted fix (the isolated browser's permission prompt can't be answered by automation), storage kept `from: null`. Swap gave From Connaught Place, an empty To, the privacy notice and a disabled Show trip, and storage was unchanged. After choosing India Gate, storage held only the two catalogue points with `gps: false`. Local storage, session storage and history state contained no trace of the fix (`gps-swap.png`).
- **Saves.** A Stage 6.5-shaped record with Office and School loaded both and kept school purpose. Saved a custom “Gym”, rejected the duplicate “office”, renamed it “Morning gym”, removed School (purpose cleared, trip reloaded) and undid it (purpose and the outdoor PE card restored). Clear recents and undo worked. See `manage.png` and `trips.png`.
- **Map pick.** Choose on the map showed the pilot outline (`map-pick.png`). A canvas tap set From to Map pin in the draft, and closing kept the old plan.
- **Checks.** Web lint, typecheck, 312 tests across 35 files and the Webpack production build passed. Cloud typecheck and 128 tests passed. No API, service, deployment or AWS change.

### Known issues and handoff

- Search covers only the pilot catalogue (landmarks and metro stations). Anything else needs a map pin, named “Map pin”. No geocoder by design.
- The comparison varies one thing at a time. Stage 6.7 can extend `createComparison` (`store/comparison.ts`) to more scenarios. Keep its rule: nothing touches `usePlanStore` before apply, and apply re-checks the baseline and expiry.
- The new components (`TripEditor`, `SavedPlaces`, `CompareTrips`, `trips.css`) are written compactly and aren't Prettier-formatted. There's no formatter in the repo.
- Physical phones, screen readers other than the accessibility tree, and a real browser location grant were not tested here.

## Stages 6.7–6.9 and Stage 8 — What if, journey layers, school and sharing, release polish (2026-12-19)

Done in one session at the user's request ("continue with all the UI stages"). Stage 7 (AWS) was skipped: it needs approval for each AWS action.

### 6.7 What if, and completed trips

- **Compare options** (Home → Compare) checks every mode at the same departure, or the same mode now and 1–3 h later. It can also check one other time. The current plan is row 0 and is never requested again. Requests run three at a time, can be cancelled, ignore late answers, and write nothing until **Use this option**. Each row shows AQI with its basis, evidence pattern, minutes outdoors, total minutes and a separate visibility line.
- `lib/plan/whatif.ts` names a winner only when the current plan and the option are both station-based (High or Medium) and any forecast is under 12 h old. An option wins if it is a better AQI category without more time outdoors, or the same category with at least 5 fewer minutes outdoors (`WHATIF_MIN_OPEN_SAVING_MIN`). Mode ties are reported as ties, and later times pick the earliest. Unreliable or failed options can't win, and the verdict says so ("partial", "unreliable"). No percentages, dose or health claims.
- **Completed trips** live where they are recorded: the watch. Pairing doesn't sync history, so the phone's Trips tab explains that and links to pairing. Plans never count. The watch keeps finished-trip summaries for 8 days (at most 60, previously the last 10). The new **This week** page (Trip → This week) is opt-in and shows trips, time on trips, time with readings, and time at Poor or worse, plus a 7-day strip where empty days are gaps. It lists coverage gaps, offers **Delete trip history**, and counts live trips only. Older summaries without reading time leave those totals unknown.

### 6.8 Journey layers

- Layers **Natural** (haze from PM2.5), **Particles** (illustrative, the default as before) and **AQI** (the preview path coloured by the nearest planner sample for the hour on screen, grey where no sample is within 500 m). A legend explains the current layer. Particles never change haze, mist or AQI (tested).
- The air panel names its basis: nearest trip sample, trip worst (the street is away from the planned line), or "No reliable reading here". A labelled **Back to trip** replaces the icon-only exit. Changing the hour kept progress at 40% on Ashoka Road.

### 6.9 School, sharing, watch

- **School card:** **At school** (the PE answer, school window in IST, school-hours worst AQI, forecast source, GRAP note and "not an official closure notice") sits above a separate **On the way** block with the trip headline, actions and fog. The watch glance text is unchanged, so phone and watch still match.
- **Share:** composed on the device by `lib/plan/share.ts` and shown in full first. **Share** uses the system share sheet where available; **Copy** and **Cancel** work everywhere. It names only public catalogue places. GPS starts, pins and any endpoint matching a saved place become "A start/place in central Delhi", so a school on a public landmark isn't revealed. No coordinates, links or pairing details (tested).
- **Watch:** Settings shows the paired trip (mode, school run), **Replace trip** (disconnect, then pair again) and **Disconnect** (with confirmation), and both stop reminders. The reminder explains it turns neutral when advice is over an hour old. Pairing text points to Me → Connect your watch. The phone's pairing sheet lists the steps and where reminders and disconnect live.

### Stage 8 polish

- Installable: `app/manifest.ts`, new ClearAir icons (`app/icon.svg`, `apple-icon.png`, a regenerated `favicon.ico`, 192/512 any and maskable PNGs in `public/icons/`), a per-scheme theme colour and `viewport-fit=cover`. No service worker on purpose: trip answers must never be served from a cache.
- Freshness: coming back online, returning to the tab, or a one-minute check refreshes advice older than 10 minutes, or after an offline or error state (`needsRefresh`, tested).
- No layout shift: Home holds its space until the saved trip is read, and saved places appear after the answer settles. CLS went from 0.34 to 0.
- `app/error.tsx` (retry without logging, since errors can carry trip URLs) and `app/not-found.tsx` in the planner's style.
- At 200% zoom (195 CSS px) and narrow phones, the header and route wrap instead of overlapping, and place names no longer break mid-word.

### Evidence

- Chrome at 390 × 844, dark and light, plus 1280 × 800 and 195 px. Captures in `.cache/screenshots/stage67/`, `stage68/`, `stage69/` and `stage8/` (ignored). Lighthouse (mobile, fixture trip): Accessibility, Best Practices, SEO and Agentic Browsing all 100, no failed audits. Report in `.cache/stage8-lighthouse/`.
- End-to-end on a fresh profile with location denied: welcome, denied notice, India Gate and CP by search, card, Why, Compare verdict, Apply, Trips history notice, share preview (public names only), and storage with no GPS.
- The local 3001 web server and 8787 API had stopped during the session. Browser checks used a separate `next dev -p 3002` without the API proxy, so trips came from the local pipeline and labelled fixtures. Live-provider answers for these stages were not re-checked.
- Web lint, typecheck, 333 tests across 38 files and the Webpack build pass. Cloud typecheck and 128 tests pass. Swift: 100 tests (1 skipped, as before) and the watch app builds for the watchOS 27 simulator.

### Known gaps

- The watch's This week, Replace trip and settings screens were build-verified only. Simulator UI navigation wasn't automated this session. Check them on the simulator and a real watch.
- No physical phone, screen-reader session or participant walkthrough (Stage 8's user research) was done. Those need people and devices.
- Desktop is a centred phone column, not a two-pane layout.
- Stage 7 (deploy, recorded mornings) is still to do, with approval for every AWS action.

## Stage 9 — Live winter data (2026-12-19)

The backend now answers for winter cold across all of Delhi. Plan: `docs/superpowers/plans/2026-12-19-stage-9-live-winter-data.md`. Design: `docs/superpowers/specs/2026-12-19-winter-safety-design.md`.

- **Cold.** `LiveSnapshot.cold` holds an hourly forecast (temperature, feels-like, wind) and tonight's minimum, 18:00–08:00 IST, for each of Delhi's 13 districts. It comes from one Open-Meteo request per snapshot, at district centres only, so no person's location reaches a third party. Levels in `lib/cold/level.ts` use IMD's absolute criteria (≤ 4 °C cold wave, ≤ 2 °C severe), "cold" at or below 10 °C, and "unknown" without data. Cold never changes AQI or fog (tested).
- **Districts.** `data/delhi-districts.json` holds 13 districts (OSM admin level 5, simplified, 30 KB), from `scripts/delhi/fetch-districts.ts`. `districtAt` falls back to the nearest centre for border gaps.
- **Shelters.** `lib/cold/dusib.ts` parses DUSIB's single occupancy page: 383 shelters in six sections, capacity, and 7 days of day and night counts. The popups holding officials' names and phone numbers are cut out before parsing (tested). Locations come once from each detail page (`scripts/delhi/fetch-shelters.ts`, one page per second, cached). DUSIB's map variables are swapped, so values are chosen by range.
  - **Located: 170 of 383.** Buildings 78/82, porta cabins 92/98, temporary 4/7, tents 9/173. DUSIB publishes blank or 0,0 coordinates for most winter tents. 13 points shared by more than 3 shelters were dropped as placeholders.
  - Unlocated shelters appear in `/winter/shelters` but are never pinned or offered as "nearest". **Ask DUSIB for tent locations** when arranging permission.
  - Counts read "N of M beds used on the night of <date> (DUSIB)". DUSIB's 08:30 update usually lacks the previous night, so "last night" would be wrong.
- **Warm places.** `data/delhi-warm-places.json` holds 422 places: 241 metro, 50 railway, 47 emergency or 24-hour hospitals, 84 gurdwaras (OSM). They are labelled "Public place · check opening hours".
- **Endpoints**, one handler (`lib/cold/handler.ts`) for both servers:
  - `/v1/winter?at=` and `/api/winter?at=`: district, cold, nearest 5 located shelters and 5 warm places, helplines (14461, DUSIB WhatsApp, Rain Basera, 112), English and Hindi text, sources
  - `/winter/city`: every district's minimum, level, shelters, capacity and beds used
  - `/winter/shelters`: all shelters
  Rounding and Delhi checks match `/v1/trip`, winter URLs are excluded from Next's dev logs (tested), and `?fixture=cold-wave` (or any air fixture) works in development only.
  - **Naming change from the plan:** `/v1/city` already existed, so the routes are `/v1/winter/city` and `/v1/winter/shelters`. The docs are updated.
- **Shelter refresh.** `createShelterLoader` reads DUSIB at most once a day and otherwise serves the last good copy with its age. With no copy ever, it returns null (tested). Locally the copy lives in `.cache/winter/shelters.json`. In AWS, a new `ShelterIngest` Lambda runs `cron(30 3 * * ? *)` (09:00 IST) and writes `winter/shelters.json` to the archive bucket (outside the snapshot lifecycle). The public function reads it with a 10-minute cache.
- **Trip.** `TripAnswer.cold` holds the feels-like range over the trip's hours in the end districts, cold minutes outdoors when layers are advised, the level and text. All other fields are deep-equal with and without cold (tested), so the glance and watch are unchanged.

### Evidence (live, 19 Dec 2026, ~09:05 IST)

- `curl /api/winter?at=28.613,77.229` through the website, proxied to the local API:
  - New Delhi, "Cold tonight", now 10.6 °C, feels like 8.9 °C, tonight's minimum 10.7 °C, layers advised
  - nearest shelters: Bangla Sahib porta cabins 2.5 km ("36 of 50 beds used on the night of 17 Dec"), Nizamuddin Basti 2.6 km, Lodhi Road 2.6 km
  - nearest warm place: Khan Market metro, 1.2 km
  - no personal data
- `at=28.85,77.09` (Narela): Outer North Delhi, minimum 9.5 °C, nearest located shelter Bawana 6.2 km. Outer districts are thinly covered.
- `/api/winter/city`: 13 districts, minimums 9.5–10.9 °C. Old Delhi has 48 located shelters with 1,431 of 5,780 beds used.
- `/api/winter/shelters`: 383, with 170 located.
- `/api/trip` walk from India Gate to CP: `cold` = feels like 8.9–11.8 °C, 40 cold minutes, layers.
- 4-decimal `at` → 400.
- When DUSIB is down or its page changes, the last good copy is kept. This is covered by the loader and ingest tests, not simulated live.
- Web lint (0 warnings), typecheck, 385 tests in 51 files and the Webpack build pass. Cloud typecheck and 134 tests pass. `cdk synth` (local, dummy account id, no AWS calls) shows the three routes, the 09:00 IST rule, `ShelterIngest`, and S3 permissions scoped to `winter/*`.

### Next stage must know

- Use `/winter` for the watch glance, `cold` on the trip answer for nudges, and `/winter/city` plus `/winter/shelters` for the map.
- Text comes in `{ en, hi }` pairs, so render the language from the response.
- `sheltersAgeHours` is from DUSIB's own update time. Show it when it's over 36 h (`SHELTER_STALE_HOURS`).
- Deploying needs nothing new beyond Stage 7's list. The ingest uses the existing archive bucket.

## Stage 10 — Watch cold check-in and alerts (2026-12-19)

Plan: `docs/superpowers/plans/2026-12-19-stage-10-watch-check-in.md`. API notes: `watch/docs/API.md` ("Winter safety"). Watch behaviour: `watch/README.md` ("Cold check-in").

- **Backend.**
  - `cloud/functions/domain/safety.ts` covers contact tokens (only a sha256 of each link secret is stored), the rate limit (1 per 10 min, 6 per 24 h) and factual alert text. No medical claims, the helplines are 14461 and 112, there's a stop link, and an unnamed wearer is "A ClearAir user".
  - Routes in `functions/app/safety.ts`, on the settings function:
    - signed in: `GET/POST /v1/contacts`, `DELETE /v1/contacts/{id}`, `POST /v1/contacts/invite`, `POST /v1/contacts/join`, `POST /v1/checkin/alert`
    - public: `GET /v1/contacts/confirm|stop`
    Contacts receive nothing until confirmed. Each message carries a fresh stop link, and a contact keeps its last 10 valid.
  - A new `Safety` DynamoDB table holds contacts, alerts and invites. Alerts expire through `expiresAt` after 24 h and carry the full location.
  - `SesMessenger` sends SES email and SNS text push; `RecordingMessenger` serves development, at `GET /v1/dev/outbox`.
  - Stack: `ses:SendEmail` is scoped to the configured sender (`alertFromEmail` in `cdk.json`, or `CLEARAIR_ALERT_FROM_EMAIL`). Without one, the contact and alert routes answer 503 with the helplines. Tight per-route throttles and DELETE in CORS. The `@aws-sdk/client-sesv2` dependency was added.
- **Watch.**
  - `CommuteAnswer.cold`, `WinterAnswer`, `ColdTracker` (cold minutes and a nudge after 20, then at most every 30), and `CheckInMachine` (stillness ≥ 20 min in the cold on an active trip, 60 s countdown, one alert per episode, I'm OK snoozes 20 min, a pause cancels, a failure retries).
  - `SafetyAPI` uses the same injected HTTP as the trip fetch, which is now injectable too. The fix stays in memory. It goes to `/v1/winter` rounded to 3 decimals, and in full only in an alert.
  - When the question goes up, the watch requests a fresh fix.
  - Screens: the cold card on Home, cold minutes, the nudge and Send help on the Trip page, the full-screen check-in (closing it counts as I'm OK), and Safety first in Settings (toggle, name, heart-rate opt-in, confirmed count).
  - Adapters: motion (optional), HealthKit heart rate (opt-in from Settings, never asked at launch), and fall detection behind `ClearAirFallDetection = false`.
- **Weekly summary.** Trips keep `exposure.coldSeconds`, and `WeeklySummary.coldSeconds` sums it (nil for older records).

### Evidence

watchOS 27 Series 12 simulator, locally signed debug build, against the local API (`cloud && npm run dev`). Paired account `asha`, plan India Gate → CP walk on labelled test data, one contact confirmed through the outbox link. Screenshots in `.cache/screenshots/stage10/` (ignored): `pairing.png`, `glance.png` ("Cold wave tonight · Feels 3° · Tonight 3°"), `unanswered-start.png` (the countdown), `unanswered.png` ("1 contact alerted"), `nudge.png` ("Warm up nearby? Khan Market · 1.2 km"), `settings.png`, `imok.png`, `denied.png`.

1. **Unanswered check-in:** exactly **one** alert to the confirmed contact. Subject "ClearAir: A ClearAir user didn't answer a check-in", with the time and the last location (maps link, ~5 m).
2. **I'm OK** (debug mode answering through the same model call as the button): **zero** alerts.
3. **Location revoked, Health never granted, Send help:** **one** alert, "asked for help", "Location unavailable".

The sign-in token survived a relaunch with the signed build.

Checks: web lint, 387 tests and the build pass. Cloud typecheck and 155 tests pass. Swift: 118 tests pass (1 skipped as before), and the app builds.

### Known issues and limits

- Nothing reaches real SES or SNS until Stage 7 sets up a verified sender and the APNs platform app. SMS waits for TRAI DLT.
- Check-ins run while the app runs. The existing background location mode keeps trips alive, but that's unverified on hardware with the screen off.
- Fall detection needs Apple's entitlement. Taps in the simulator can't be automated, so the I'm OK and Get help buttons were exercised through the model and debug modes, not physical taps.
- The repo's untracked `lib/cold/winter-ui.test.ts` (a pending Stage 11 test with no module yet) makes `npm run typecheck` and one test file fail. It isn't part of this stage, so I left it untouched.

### Stage 11 needs

The phone's **Me → Emergency contacts** uses the contact routes above with the planner's signed-in session: add with `ownerName`, list the status, remove, and show the invite code. The watch shows the confirmed count.

## Stage 11 — City map and winter screens (2026-12-19)

Plan: `docs/superpowers/plans/2026-12-19-stage-11-city-map-winter-screens.md`. Commits `be0f8a1..c7853f5`.

- **Home.** A cold card shows tonight's level, the low and the feels-like for the trip's start (or New Delhi), with its source and age. It has two big buttons, "Find a warm place near me" and "Help someone in the cold", plus an EN/हिंदी toggle. Only the language is stored (`clearair-winter` holds `{lang}`).
- **Warm places.** "Use my location" sends the location rounded to 3 decimals and never saves it. A district grid stays one tap away and opens by itself when location fails. Located shelters show "N of M beds used on the night of <date> (DUSIB)" with Call 14461 and Directions (destination only). Public warm places say "check opening hours". The helplines (14461, DUSIB WhatsApp, 112) are always shown.
- **Help someone.** The steps, the helplines and a link to warm places.
- **Me → Emergency contacts.** Add a contact (with your name), see its status ("Waiting to confirm" / confirmed), remove it, and get an invite code for the watch. This uses the Stage 10 routes.
- **Trips.** A trip's answer carries a cold line (`ColdLine`) when cold applies. Cold never changes an AQI value or colour.
- **Explore = all-Delhi overview.** An SVG map of the 13 districts (Yamuna and main roads from `data/delhi-overview.json`, 48 KB) that needs no WebGL. Each district has tonight's low and its shelter pins. A district card offers "Warm places here" and, where a pack exists, "Open in 3D". A text list of the districts sits under the map.
- **District 3D packs.** `scripts/geo/cities/delhi.ts` builds any area with one shared projection (`delhiArea`). `lib/cities/district-packs.ts` maps districts to packs, and `store/geo-pack.ts` loads a pack only when it's opened. **East Delhi** is built (`public/geo/delhi-east-delhi`, 4.9 MB, 36 tiles) with its own header (`DistrictExplore`: name, Recenter, source note, All districts, Warm places here). The central pilot outline is hidden in other packs.
- **Adopted test.** The untracked `lib/cold/winter-ui.test.ts` from before this stage (author unknown) became the spec for `lib/cold/winter-ui.ts`, and it now passes.

### Evidence

Chrome at 390×844, dark mode, `?fixture=cold-wave` (labelled test data). Screenshots are in `.cache/screenshots/stage11/` (ignored).

1. **Two taps to Call on Fast 3G, location allowed** (`warm-allowed-3g.png`): Find a warm place → Use my location. "Near you" shelters with Call 14461 appeared **0.9 s** after the second tap. The headless browser can't answer the permission prompt, so the position came from a stub that grants it.
2. **Location denied, Fast 3G** (`warm-denied-3g.png`): the note reads "We couldn't get your location. Pick your district below." Choosing South Delhi showed Call 14461 **0.6 s** later.
3. **Overview size:** **1.46 MB** in total from a cold cache, measured on the dev build with unminified JavaScript (the budget is under 3 MB). It made no `/geo/` requests and drew 0 canvases.
4. **Packs load on demand:** opening East Delhi fetched only `delhi-east-delhi` assets (about 4.96 MB transferred), and nothing before that (`east-3d.png`).
5. **WebGL disabled** (`no-webgl-overview.png`): Help, Warm places → Old Delhi → Call, and the overview with its district cards all work. The district card says "This phone can't show the 3D map…" instead of offering 3D.
6. **Lighthouse accessibility 100** on the overview and on the warm-places sheet.
7. **Checks:** lint, typecheck, 402 web tests, `npm run build -- --webpack`, cloud typecheck and 155 cloud tests all pass.

### Known issues and limits

- Only East Delhi has a 3D pack. Bigger districts (Outer North ~748 km², South West ~575 km²) would go over the 5 MB pack budget at today's detail. They need coarser ground or split packs. Until then their card says 3D isn't available yet.
- 170 of 383 DUSIB shelters have a location. The rest are counted in district totals but not pinned.
- Hindi covers the winter screens and alerts only, as agreed.
- The district card's bed counts come from the latest reported night, which can be a day or two old. The card says so.

### Next

Stage 7 (deploy) runs next. It needs a yes from you before it touches AWS.

## Stages 10 and 11 follow-up · 19 December 2026

### Check-in consent and pairing

Commits `a307b9f` and `25640b4` finish the consent and paired-client requirements in the winter design. These supersede the earlier implementation plan's immediate confirmation for device invitations.

- Me → Emergency contacts now lets someone enter a six-character invitation and request confirmation, in Hindi or English. Both kinds of contact must open an emailed link. The watch counts confirmed people. A confirmed device contact receives email plus a short push, counted once. The invite owner cannot read the joiner's confirmation address through the email field. Old device entries with no confirmation address require a new invitation.
- The alert route checks the authenticated watch client ID. A local watch gets its own session during approved pairing. Pair again after restarting the local API. Conditional writes prevent a stale confirmation or a delivery in progress from undoing an opt-out or restoring a deleted contact. The local API also allows the contact removal request through browser CORS.
- Verified in Chrome at 390 × 844 with WebGL off, using the local development server and a test account. An invite submitted through the phone form stayed pending. Web alert submission returned 403. After opening the recorded email link, a paired API session reported one confirmed contact. An unanswered check-in request recorded one recipient across email and push. The immediate repeat returned 429. See `.cache/screenshots/city/join.png`. Automated tests cover unconfirmed contacts, stops before and during delivery, old links, alert wording and rate limits.
- The preceding Stage 10 simulator run remains the evidence for one unanswered alert, zero after I'm OK, and one manual request with Health and location unavailable. See `.cache/screenshots/stage10/{glance,nudge,checkin,unanswered,imok,denied,settings}.png`. This follow-up retested Swift and the local API, without another simulator UI run. Physical watch background operation, Apple's fall entitlement and production delivery are still unverified. No email or push was sent externally.

### Explore Delhi

Commits `189e366`, `33dfa74`, `34caa41` and `56e9327` replace the earlier East-only limit. Open Explore → Open in 3D for India Gate. Choose any district, then use Places to search street names or tap the district map. Switch between Aerial and Street, adjust the camera, toggle day/night or open a nearby warm place. The previous detailed pilot maps remain available under Area map. The trip planner still uses its existing routing coverage.

- The overview includes district polygons, relief, arterial roads, the Yamuna, forecast age, tonight's lows, shelter counts, dated occupancy and a keyboard-accessible list. Bed counts use matching reports from one night. Only places with known positions get pins. Directions for fixture shelters are suppressed. Cold stays separate from AQI.
- Each district streams a single gzip file of local metre coordinates. The browser builds an 800 m square around the selected feature and renders on demand. This keeps the largest district inside the mobile budget. Pick another location to move farther. Roads, footprints, green space, water and rail come from OpenStreetMap. Coverage varies. Heights, missing buildings, street detail, vehicles and the custom India Gate model are illustrative. This is a visual aid, without street-level air readings or live traffic.
- Rebuild with Python, osmium, shapely 2 and numpy. Place the Geofabrik Northern Zone OSM extract in `.cache/delhi/north.osm.pbf` and run `python scripts/geo/build-streets.py` at the repository root. The checked-in extract date is 18 December 2026. Data © OpenStreetMap contributors, ODbL, via Geofabrik. The India Gate reference is documented in `data/delhi-india-gate.json`. Run `node --experimental-strip-types scripts/geo/overview-terrain.ts` for the overview relief from AWS Terrain Tiles.
- The separate `showcase/city/index.html` implements the procedural grid in the city brief and opens directly with a WebGL2 browser and internet access for the pinned Three.js modules. Rebuild with `node scripts/geo/build-city-lab.mjs` after installing root and cloud packages. Seed 4242 gave 439 buildings and 10 draw calls. Seed 501 gave 450 buildings. Restoring 4242 gave byte-identical default screenshots. A block size of 48 produced 1,206 buildings in 10 draws across repeated regenerations. The generator disposes old geometry, textures and instance buffers. No long-duration memory profile was taken.

### Verification

- Chrome at 390 × 844 transferred 1,665 KB from cold cache through opening Explore in development. No street pack was requested until opening 3D. All 13 districts rendered, one pack each, with no page errors. Pack sizes in decimal KB, rounded to nearest KB, are Central 458, Central North 714, East 595, New Delhi 815, North 569, North East 370, North West 580, Old Delhi 257, Outer North 752, South 1,483, South East 911, South West 1,184 and West 766. The largest is 1,482,538 bytes against a 5 MB budget.
- At 390 × 844 with WebGL disabled and Fast 3G applied after Home loaded, Find a warm place → Use my location (simulated grant) or Find a warm place → South Delhi (permission already denied) reached a shelter's Call action in two taps on labelled test data. Help, language switching, overview and contact invitations worked without WebGL. Denied location uses a district reference point. A browser permission prompt may add its own interaction.
- Lighthouse accessibility snapshots scored 100 on Explore, the 3D district view and the warm places sheet. Evidence in `.cache/screenshots/city/` includes `*-a11y.json`, `3g-allowed.png`, `3g-denied.png`, `no-webgl.png`, `hi.png`, `live.png`, `aerial.png`, `street.png`, `night.png`, `picker.png`, `pin.png`, `east.png`, `east-street.png`, `janpath.png`, `desktop.png` and `lab-dense.png`. Browser evidence is local and ignored by Git.
- Web lint and typecheck passed. All 410 tests across 58 files passed, and `npm run build -- --webpack` generated all 19 pages. Cloud typecheck and 156 tests across 12 files passed. `swift test` ran 119 tests with one skipped and zero failures.
- Stage 7 deployment still needs explicit approval. No AWS resources changed.

## Task navigation and responsive layouts (2026-12-19)

- Continued from the five UX releases on `ux-redesign`. Start puts Shelter, Trip and Map together, with the shelter board phone number always available. A fresh cold-wave notice expands to show the affected districts and links directly to their shelter results. The India Gate preview still waits for idle time. No GPS request is made at launch.
- Added a Start tab on phones and a home link on the desktop wordmark. The phone tab is a change from the original four-link design because Map and Settings had no obvious route back to Start.
- Trip now uses the existing editor on the first page. A new trip takes three choices after entering Trip when using suggestions. Pick the start, pick the destination and check the trip. A private draft survives a detour into the map picker. The answer keeps Compare prominent, moves the destination preview alongside it on desktop and groups saved and recent places in a disclosure. The existing edit sheet, trip store and renderer are retained.
- Shelter pairs manual district search with optional location and shows one DUSIB WhatsApp link for the results. Occupancy is historical. The map opens with temperature, offers shelter and public-place markers on request, keeps the selected district on Back and places the full directory behind All districts. No geometry or simulation changes.
- Chrome at 390 × 844 and 1440 × 900 covered Start, routing by keyboard, returning from the map picker, a trip answer, map search, district 3D, shelter results, denied location, empty search, Hindi district selection, Settings and returning to Start. Additional phone checks covered a labelled cold-wave fixture, blocked WebGL, duplicate endpoints, loading, injected failures and retries for Trip and Shelter, saved trip reload, Edit and Compare. Screenshots are local in `.cache/screenshots/ux/` (start, trip, answer, map, streets, results and failure states).
- Lint and typecheck passed. All 420 tests in 60 source files passed. The webpack production build generated all 19 pages. Vitest now ignores generated copies under `.next/` that previously produced duplicate cloud and watch suites after a standalone build.
- Mobile checks used Chrome emulation. Physical-device and screen-reader testing and sessions with Delhi residents are still outstanding. Trip planning remains limited to central Delhi and parts of Trip and Settings remain English-only. No deployment or cloud changes.

## Production preflight (2026-12-19)

- Published the current ClearAir work to the private `VirusHacks/ClearAir` repository. The default branch is `main`. The untracked city brief stays local.
- Checked the existing Aura Web stack in Mumbai. ClearAir follows its Lambda function URL and S3 static asset pattern with separate stack, bucket and parameter names. See `cloud/README.md`.
- The original package contained two public asset trees, source directories, a local cache and the showcase, bringing the uncompressed bundle to 282.0 MiB. Packaging the standalone Webpack runtime and a single asset tree reduced it to 142.6 MiB. The packaging check fails on duplicate assets, missing runtime files and excessive uncompressed size. Uploads preserve the Lambda cache symlink.
- The Cloud typecheck and 156 tests passed. Local CDK synthesis produced Data (29 resources), App (190) and Web (8). The packaged server served the page, 21 static asset references, the New Delhi street pack and working city, shelter and trip responses with the local backend. AWS costs depend on requests, routing, scheduled ingestion, data transfer, storage, alarms and logs.

## Production deployment (2026-12-19)

- Deployed the Data, App and Web stacks in `ap-south-1` alongside Aura. The deployed stack counts were Data (29 resources), App (191) and Web (8). The public site is `https://amt4kvaeemjik7bmrwd4oy5e740badkt.lambda-url.ap-south-1.on.aws/`; the API serves `/v1/health` on its API Gateway origin.
- Set the API's allowed origin to the published site and updated `WEB_URL` on the seven ClearAir link-generating and notification functions. The synthesized App template produced a change set with broad unrelated API updates, so the origin and function settings were applied directly and checked in AWS; the full App stack was not redeployed for this small change. `cloud/cdk.json` now records the production URL for future plans.
- Ran first live air and shelter refreshes: Delhi returned 22 stations and 16 zones; shelter ingestion returned 383 shelters. The health endpoint reported healthy in production. The public website, city, shelter and trip flows, and 21 static asset references were smoke-tested before the final origin update. A final shell-side HTTP retest could not resolve the public host in this execution environment; the in-browser access host was unavailable. API CORS and all seven ClearAir function update states were confirmed through AWS APIs.
- The existing `$10` and `$5` AWS budgets were left unchanged. The CloudWatch alarm email subscription is pending recipient confirmation. Push delivery is not configured because no mobile SNS platform application is present. Physical Android, iPhone and Apple Watch run-throughs, and the full recorded-morning journey, were not part of this deployment verification.
- To remove the deployment, delete the `ClearAir-prod-Web`, `ClearAir-prod-App` and `ClearAir-prod-Data` stacks in dependency order (Web, App, Data), then review and remove the separate private staging bucket and `/clearair/prod/` SecureString parameters if they are no longer needed. Keep Aura's `Aeroscope-*` stacks and resources untouched.

## Animated district streets (2026-12-20)

- Continued the district map work on `ux-redesign`. Explore Delhi opens on a named street while shelter data loads independently. Select South West Delhi and search for the lowercase `shahi road` entry to revisit the large junction. The street search keeps the chosen district.
- Vehicles and walkers follow mapped roads and pavements. This is simulated movement. The weather display uses the air snapshot, with separate precipitation previews. Play and Pause control the animation independently of the camera. Reduced motion starts paused.
- Updated only the web code in `ClearAir-prod-Web` in Mumbai using change sets `clearair-motion-20261220042008` and `clearair-motion-20261220042518`. The second update skips footprints that intrude into moving lanes in the 3D view, including one that blocked the Shahi Road camera. It also separates the weather and street controls on tablets. The existing Lambda URL stayed the same. The website loads static assets through the same S3 bucket's dual-stack endpoint because the IPv4-only endpoint timed out on the deployment network. The App and Data stacks were unchanged.
- Typecheck, lint, 424 tests and the production build passed. The Lambda package was 142.7 MiB uncompressed. All 79 uploaded static files matched the build. The production smoke test verified 22 page assets, the New Delhi street pack, 13 district forecasts, 383 shelter records and a trip response. Desktop Chrome confirmed moving geometry on the deployed Shahi Road map and zero motion updates while paused. Phone checks used Chrome emulation.

## Exploring the city (2026-12-20)

- Click or tap a location in Aerial to centre the view there. In Street, a tap moves to the closest mapped road. Drag to pan, right-drag to rotate, scroll or pinch to zoom, or use the zoom buttons. WASD and arrow keys move the camera. Shift speeds up travel.
- Crossing a block now replaces the nearby scenery while keeping the camera and its controls active. Coordinates convert between district origins as the viewer crosses a boundary. Open-ground trees use a fixed grid within each district. Traffic and pedestrians are simulated and can change as blocks load.
- Lint, typecheck, all 428 tests and the production build passed locally. Desktop Chrome covered Shahi Road, both zoom limits and continuous travel from New Delhi into South Delhi. Mobile Chrome emulation covered tap, pinch, reduced motion and both camera modes. The production package passed the local smoke test. Published with the Watch pairing update below.

## Backend and Apple Watch verification (2026-12-20)

- Released navigation and the new Watch account setup on the existing ClearAir site in Web change set `clearair-motion-20261220062302`. All 79 static assets matched. Desktop Chrome and phone emulation verified travel, zoom and switching camera modes on the published map. Desktop checks included the lowercase Shahi Road location.
- The live API and web responses agreed on the trip, winter forecast, shelter report and air snapshot. A production refresh stored 17 measured Delhi zones from 20 stations and 51 Mumbai zones from 22 stations. The web app returned 13 district forecasts and 383 shelters.
- Fixed the false stale-data alarm. JSON-formatted Lambda logging wrapped embedded metrics in a string. The shared metric writer now writes a top-level JSON event. App change set `clearair-ingest-emf-20261220062328` updated only the ingestion function code. CloudWatch received a real success measurement, all 15 ClearAir alarms returned OK and the 30-minute schedule stayed enabled. Other Lambda bundles inherit the shared change on their next deployment.
- Debug simulator builds use the local cloud API. Physical-device and release builds use the public API. The browser sent a sample walking trip to a watchOS 27 simulator, which showed the same guidance after reinstall and relaunch. Checked Home, Trip and Settings. The iPhone companion simulator and unsigned Watch release builds compiled. Disconnect clears the previous location and weather. Rejected alerts and zero deliveries no longer show success.
- The public API issued and polled a pending code. The signup and confirmation flow used mocked auth responses in Chrome. No real account signup, signed-in production pairing, physical sensor or emergency delivery test was performed. The deployed Settings function has no alert email sender, SES is in the sandbox with no verified sender in Mumbai and mobile push is disabled. Emergency contact delivery is unavailable.
- Checks passed across 428 web tests, 157 cloud tests, 124 Swift tests and 18 legacy backend tests. See `watch/README.md` for the opt-in read-only Swift contract test.

## Local journey preview (2026-12-20)

- The 3D Delhi map now ranks places across district boundaries by straight-line distance from the aerial centre or street camera. Directions follow the camera heading. Nearby shows the nearest place in each category and more results by distance. A selection starts a camera flight. Arrival is within 35 metres of the mapped point, which may be inside a park rather than at an entrance.
- Rebuild the 1,407 additional named places with `scripts/geo/build-discovery.py` using the same OSM extract and Python environment as the street packs. Of these, 971 are parks, gardens or nature reserves. Paths, walkers, trees and benches are illustrative. This view does not provide road routing, live traffic or confirmation of shelter vacancies.
- Desktop and phone walkthroughs covered a flight to Smriti Vatika. For a recording, start in New Delhi, open Nearby, select the park and wait for Arrived. The development-only `/?fixture=cold-wave` supplies labelled sample cold and shelter data. The air panel still reads the local air API. A scheduled trip showed the countdown changing to Time to leave while the map was open. The Watch uses the jacket prompt only for a fresh trip with layers advised.
- Local frontend and backend checks agreed on 22 stations, 13 district forecasts, 383 shelter records and the walking trip. The Watch simulator build and 124 Swift tests passed. No cloud changes were made for this preview. The production alert and hardware limitations above still apply.

## 20 December 2026 · Winter release

The Data, App and Web updates completed in Mumbai. The [release record](RELEASE.md) lists change sets, public endpoint results, data coverage and Watch limitations. It supersedes earlier pending deployment notes.

## AI: Ask ClearAir, the Map assistant, spoken warnings and the watch (2026-12-26 to 27)

- **Ask ClearAir** on Start and Shelter takes voice or text in Hindi, Hinglish or English. AI understands the question and, for Hindi trip answers only, words the reply; every number must match ClearAir's facts and claims like "free" or "safe" are refused. Shelter, cold, help, medical and emergency answers use fixed wording. The default `standard` mode uses Sarvam (India) first and Gemini as backup; `demo` puts Claude on Bedrock first; `free` is Gemini only. Sarvam's JSON output stalled on a schema key named `for`; renaming it removed the stalls.
- **Map assistant**: the mic on the Map tab goes to places, filters, changes the camera, lists what's around, finds cleaner air (at least 20 AQI cleaner) and answers "can I stay here" from the readings on screen.
- **Offline review**: `npm run ask:review` runs 117 invented questions through the real providers with rule checks and a second-model judge, weekly on GitHub. Baseline: all 116 answered questions understood, every place and language correct, all safety cases passed, 0 misleading, p90 0.8 s; 1 unanswered when both providers were busy.
- **Shelter pins**: `npm run shelters:suggest` produced 93 suggestions (18 high, 75 medium) for 222 unpinned shelters from same-site pins and OpenStreetMap. Confidence is capped in code. A person approves each on `/dev/shelters`; none are approved yet.
- **Listen**: `POST /v1/speak` reads a district's cold warning or a trip warning from fixed English and Hindi templates and never reads caller text. Recordings are cached in memory and in S3 for 7 days; a repeat took 0.016 s instead of 3.5 s. Browser checks played both buttons and caught a fixture mismatch, now fixed.
- **Watch**: Ask ClearAir on Home sends dictated text to `/v1/ask` with the location rounded to about 100 m and only inside Delhi, and plays the answer. Verified in the watchOS 27 simulator in English and Hindi against the local API.
- **Production**: a 24 s budget per answer, throttles, the `AskUnavailable`, `AskBackupUsed` and `SpeakUnavailable` alarms, AI keys stored in SSM, `npm run notifications:check`, and a GitHub deploy with OIDC (roles defined in `infra/github-deploy`, not yet created). The change sets for all three stacks had no removals or replacements and were applied on 27 December; the live API, Ask, Listen and the website were smoke-tested ([release record](RELEASE.md#27-december-2026--ai-release)). The GitHub deploy roles, `production` environment and secrets were created.
- Checks: 584 web tests, 166 cloud tests and 131 Swift tests passed; type checks and lint clean; the watch app built.
- Found: the alarm email subscription from 20 December expired unconfirmed; it was re-subscribed, with a second address, and awaits confirmation. Two SES addresses were created for the contact-alert sender and a test recipient and await verification; SES is in the sandbox. Push is not configured.
