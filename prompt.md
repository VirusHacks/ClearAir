# ClearAir Stage Prompts

Open a fresh coding session in `clearair/` and paste one stage prompt. After each stage, use the [review prompt](#review-prompt-after-each-stage) in another fresh session. Check [the latest progress entry](docs/PROGRESS.md) before starting.

**Next: [Stage 9](#stage-9).** Stages 6.5–8 are done (see [PROGRESS.md](docs/PROGRESS.md)). Stages 9–11 add winter safety, from the [design](docs/superpowers/specs/2026-12-19-winter-safety-design.md) and the [roadmap](docs/PRODUCT_ROADMAP.md#winter-safety--stages-911). Stage 7 deploys everything after Stage 11. Implement only the requested stage, then stop.

Done: 6.5 Home → 6.6 Search and comparison → 6.7 What if → 6.8 Journey → 6.9 School and watch → 8 Final polish
Next: [9 Live winter data](#stage-9) → [10 Watch check-in](#stage-10) → [11 City map and winter screens](#stage-11) → [7 Deployment](#stage-7-demo-proof-and-deploy)

---

## Rules for every stage

Every stage prompt below says "Follow the rules in prompt.md". These are those rules.

**Where things are**
- Repository: `/Users/dakshjain/Desktop/Hackathons/aws-wemakedevs/clearair` (git, branch `main`).
- `../Aura` is the project ClearAir was built from. It is read-only reference: never modify it.

**Read before writing any code**
- `docs/IMPLEMENTATION_PLAN.md` for stage order and scope.
- For Stages 6.5–11, read the matching section and walkthrough in `docs/PRODUCT_ROADMAP.md`. Its “Done when” criteria are part of the stage prompt.
- For Stages 9–11, also read `docs/superpowers/specs/2026-12-19-winter-safety-design.md` and the "Winter safety rules" in `docs/EXPERIENCE.md`.
- `docs/EXPERIENCE.md`: who it's for, the inputs, the card, and the rules.
- `docs/PROGRESS.md`: what earlier stages did and what you need to know.
- `AGENTS.md`: this Next.js version differs from what you know. Read the relevant guide in `node_modules/next/dist/docs/` before writing Next.js code.
- Also `docs/3D_SCENE.md` and `docs/DESIGN_SYSTEM.md` when the stage touches the map or the UI.

**Scope**
- Do only this stage. Nothing from the plan's "Not in the prototype" list.
- If something blocks you, or the plan looks wrong, stop and ask. Don't widen the scope.
- Prefer reusing Aura's code in this repo over writing new code.

**Product rules**
- Never write "safe", "healthy" or "clean air" in anything the user sees.
- Every number shows its source and age, and forecasts are labelled as forecasts.
- Missing or old data never looks like good air.
- Smog, fog and cold stay separate: fog and cold never change an AQI value, and cold has no colour of its own.
- Shelter numbers say "last night" with their date and source, never "beds free now". Never map, photograph or store where a person sleeps.
- No medical or body-temperature claims.
- User-facing sentences live only in `lib/plan/copy.ts`.

**Privacy and secrets**
- Round device location to 3 decimal places (about 100 m) before it leaves the device. Never persist or log a GPS fix, even rounded. Manual pins may be remembered locally at 3 decimals. Never log coordinates or trip URLs.
- `.env.local` and `cloud/.deploy.env` hold real keys: never print their values and never commit them.

**AWS**
- Every deployed name comes from `PROJECT` in `cloud/lib/config.ts`.
- Keep the wire names listed in `docs/PROGRESS.md` (Stage 1) unless your stage says otherwise.
- Never deploy, and never create or change AWS resources, without asking the user first and getting a yes.

**Quality**
- Write the tests first for any logic (TDD).
- Web checks: `npm run lint && npm run typecheck && npm test`. Add `npm run build -- --webpack` when pages or components change.
- Cloud checks: `cd cloud && npm run typecheck && npm test`.
- Check UI in a real browser at a phone size (390 × 844) using the Chrome DevTools tools or the `run` skill. Look at it; don't assume.
- Fix what you break. Don't skip, weaken or delete a test to make it pass.

**Commits**
- Small conventional commits on `main`, one per logical piece, e.g. `feat(plan): fog rules`. Don't push.

**When you finish**
1. Append an entry to `docs/PROGRESS.md`: what was done, what changed from the plan and why, known issues, and what the next stage must know.
2. Commit it.
3. Report to the user: each "Done when" item with the evidence (command output, screenshot paths, sample responses), anything you couldn't do, and any open questions.

---

## Stage 2: Fog and trip data

```text
You are building Stage 2 of ClearAir: fog and trip data. Follow the rules in prompt.md ("Rules for every stage") and read the files listed there first. Read docs/EXPERIENCE.md carefully: its "Rules" section is the spec for this stage.

Goal: given a trip (from, to, travel mode, leave time), the backend returns the air on the trip, at most two actions, fog safety, the evidence level, and the reasons, all following docs/EXPERIENCE.md exactly.

Read first: lib/live-data/sources/open-meteo.ts, lib/live-data/snapshot.ts, lib/live-data/fusion.ts, lib/live-data/city.ts, lib/live-data/local-pipeline.ts, types/live.ts, lib/aqi.ts, cloud/functions/app/public.ts, cloud/functions/domain/routing/ (Amazon Location), cloud/lib/app-stack.ts (how routes are added and throttled), app/api/air-quality/live/route.ts.

Tasks:
1. Fog in the data. Add hourly visibility, relative humidity and weather code for the next 24 h to the Open-Meteo pull. Visibility comes from the weather forecast API, not the air-quality API; check Open-Meteo's docs. Carry it into the snapshot as a new optional field, so older snapshots still parse. Label it as a model forecast.
2. Metro stations. Write a small script, scripts/delhi/fetch-metro.ts, that fetches Delhi Metro stations once from the OpenStreetMap Overpass API:
   - inside the Delhi bounding box in lib/live-data/city.ts
   - with a generic user agent, cached under .cache/
   - written to data/delhi-metro.json with each station's name, lat and lon, plus the source, the download date and "© OpenStreetMap contributors (ODbL)"
   Run it once and commit the JSON.
3. lib/plan/: pure functions, no network, each with tests written first:
   - config.ts: every threshold from EXPERIENCE.md, as named constants
   - route sampling: a point every 500 m along a polyline
   - per-point value: from fresh stations near the point, with the evidence level (High / Medium / Low / Unavailable)
   - trip air: the worst value, the time-weighted average, and the open minutes by mode
   - actions, at most two, strongest first: mask, enclosed mode (a metro station within 1 km of both ends), leave later
   - fog safety, from visibility
   - the school activity rule
   - copy.ts: every user-facing sentence
   - trip.ts: puts it all together into one TripAnswer type
   Cover every case in EXPERIENCE.md "Tests that must exist", plus: a route with one Unavailable point makes the whole trip Unavailable for advice; a 0-length trip; leave time in the past.
4. The endpoint:
   - Cloud: GET /v1/trip?from=lat,lon&to=lat,lon&mode=walk|metro|bus|auto|twowheeler|car&leave=ISO
     - public, throttled like the other public routes, no sign-in
     - reject coordinates with more than 3 decimals and anything outside Delhi
     - route from Amazon Location when config.routing is "amazon-location", otherwise a straight line
     - never log coordinates
   - Next.js: app/api/trip/route.ts, with the same contract, for local development. It uses the local pipeline's snapshot (or AEROSCOPE_API_URL when set) and a straight-line route.
   - Both call the same lib/plan code.

Done when:
- All web and cloud checks pass, with the new tests included.
- With the dev server running, these return correct, explained answers, and you show the JSON in your report:
  - curl "http://localhost:3000/api/trip?from=28.567,77.243&to=28.632,77.219&mode=auto" (roughly Lajpat Nagar to Connaught Place)
  - the same trip with mode=metro
  - a trip with no nearby fresh station, which must say "No reliable reading" and give no advice
- data/delhi-metro.json exists with its source and date.

Not in this stage: any UI, the 3D map, the watch, deploying.
```

---

## Stage 3: Real 3D Delhi

```text
You are building Stage 3 of ClearAir: the real 3D Delhi map. Follow the rules in prompt.md ("Rules for every stage") and read the files listed there first, including docs/3D_SCENE.md.

Goal: a real-geography 3D Delhi pilot area (streets, buildings, metro, schools and offices from OpenStreetMap) rendered with Aura's Mumbai renderer, made city-agnostic.

Read first: scripts/mumbai/ (all of it, especially build-assets.ts and fetch-sources.ts), lib/cities/mumbai-bounds.ts, lib/cities/geo-bin.ts, components/world/mumbai/ (all of it), components/mumbai/MumbaiApp.tsx, store/mumbai-store.ts, app/map/mumbai/page.tsx, docs/mumbai.md.

Tasks:
1. Make the pipeline city-agnostic. Move scripts/mumbai/ to scripts/geo/, with one config file per city:
   - bounds and origin
   - optional features: coast, maritime, landmarks, transit routes, special lighting
   - output and cache folders
   Mumbai's config must reproduce exactly today's constants and behaviour. Don't re-download Mumbai (the .cache isn't in the repo); prove Mumbai is unchanged by tests on the config and by a side-by-side screenshot of /map/mumbai before and after.
2. Choose the pilot area. Check which CPCB/DPCC stations the live pipeline currently reports in central Delhi (run the local pipeline). Pick a bounding box of about 10 × 10 km covering offices (Connaught Place, ITO, Mandi House), schools, and Yellow, Blue and Violet line metro stations, with at least 3 stations inside. Write the box and the station list in your PROGRESS entry.
3. Build Delhi:
   - No coast, sea walls or maritime.
   - The Yamuna as water.
   - Terrain heights rebased to the area's lowest point (Delhi is about 200 m above sea level).
   - No Mumbai landmarks, transit routes or Queen's Necklace.
   - Metro lines and stations; schools (amenity=school) and office buildings tagged, so they can be lightly highlighted.
   - Output to public/geo/delhi/, under 5 MB in total, with OpenStreetMap attribution.
   - Be polite to Overpass: a small box, cached, a few requests.
4. Make the renderer city-agnostic. Move components/world/mumbai/ to components/world/geo/, with the city config passed as a prop (asset path, projection, which features are on). For Delhi:
   - switch off the sea, shore, ferries, aircraft, rain and Mumbai landmarks
   - use frameloop="demand", with invalidate() when something changes
   - keep the DPR cap, PerformanceMonitor and the "3D view unavailable" fallback
5. Add a route at /app that renders the Delhi scene full screen. Nothing else on it yet; that's Stages 4 and 5. Keep /map and /map/mumbai working.

Done when:
- /app shows real Delhi streets, buildings, metro lines and stations, with schools and offices highlighted, and OSM attribution visible.
- It's smooth at phone size with CPU 4× slowdown in Chrome DevTools: report the FPS or a performance trace summary.
- public/geo/delhi/ is under 5 MB: report the size.
- /map/mumbai looks the same as before: report the before and after screenshot paths.
- All checks and the build pass.

Not in this stage: haze, fog, particles, trip pins, the answer card, the watch.
```

---

## Stage 4: The air you can see

```text
You are building Stage 4 of ClearAir: making the air visible in 3D. Follow the rules in prompt.md ("Rules for every stage") and read the files listed there first, including docs/3D_SCENE.md and docs/DESIGN_SYSTEM.md.

Goal: on the /app Delhi scene, the user's trip, with real haze and particles driven by PM2.5 and a separate fog layer driven by visibility, plus a slider to compare now with later today and today with a clean day. Honest, not dramatic.

Read first: components/world/geo/ (from Stage 3), lib/plan/ and /api/trip (from Stage 2), lib/aqi.ts, app/globals.css, components/world/geo/shaders.ts (how Aura writes per-zone data into shaders), components/world/geo/Controls.tsx.

Tasks:
1. Create lib/design/tokens.ts, the single source for these, with tests:
   - the AQI colours (move them from lib/aqi.ts, which then imports them)
   - hazeDensity(pm25) and particleCount(pm25): deterministic and increasing, clamped
   - fogOpacity(visibilityMetres)
   The same AQI must always look the same.
2. Create store/plan-store.ts (zustand): from, to, mode and leave time (persisted to localStorage, with coordinates already rounded to 3 decimals), the TripAnswer from /api/trip, and the slider position. The scene only reads it.
3. Add to components/world/geo/:
   - Smog.tsx: a warm brown-grey haze plus instanced floating particles, from the PM2.5 along the route and its area
   - Fog.tsx: a cool white-grey veil without particles, from the visibility forecast
   - Trip.tsx: the From and To pins, and a route line coloured by the air at each sampled point
   - station pins, showing each station's reading age
   - a small legend telling smog and fog apart
4. The contrast slider (a minimal control under the map):
   - Now ↔ later today: steps through the forecast hours; the haze, fog and route colours change
   - Today ↔ clean day: the same view at AQI 50
5. Camera: frame From, To and the route when the trip changes (setLookAt in Controls.tsx). Under prefers-reduced-motion, cut instead of flying and don't animate particles.
6. For testing only: /app?from=…&to=… loads a trip from the URL (the real input UI is Stage 5).
7. Test air on demand. Live air may be Moderate on the day you work, so add a development-only switch, /api/trip?…&fixture=very-poor, plus one for a clean day. It answers from the recorded snapshots in lib/plan/fixtures.ts. It must be impossible to enable in a production build, and the response must be labelled as test data.
8. The fog forecast is one city-wide series (snapshot fog.hourly, from Stage 2), so the fog layer covers the whole pilot area. Don't vary it by street.

Done when:
- Screenshots at phone size of the same trip at AQI ~50, ~200 and ~400 (using the fixture switch where live air doesn't reach them), and with visibility 100 m vs clear. Smog and fog must be distinguishable. Report the paths.
- Moving the slider visibly changes the air on the route.
- Particles stop when the tab is hidden and under reduced motion.
- Still smooth at phone size with CPU 4× slowdown.
- All checks and the build pass.

Not in this stage: the answer card, chips, the "Why?" sheet, the school card, the watch.
```

---

## Stage 5: The phone screen

```text
You are building Stage 5 of ClearAir: the phone screen around the 3D map. Follow the rules in prompt.md ("Rules for every stage") and read the files listed there first, including docs/DESIGN_SYSTEM.md and docs/EXPERIENCE.md ("Input" and "Output").

Goal: a first-time user opens ClearAir, allows location (or taps the map), taps where they're going, and within 3 seconds sees the trip card over the 3D map of their route. Nothing else to fill in.

Read first: app/page.tsx, app/layout.tsx, components/ui/ (reuse Aqi.tsx and Popover.tsx), store/plan-store.ts, lib/plan/copy.ts, lib/design/tokens.ts, components/world/geo/.

Tasks:
1. Make / the ClearAir app: full-screen 3D map with the trip card at the bottom. Take Aura's landing page and dashboard out of navigation (keep their files). Rebrand the title and metadata to ClearAir.
2. Input:
   - location once; if refused, the first tap on the map sets From
   - tapping the map sets To
   - saved places "Office" and "School" (one tap to save, one tap to use)
   - mode chips: Walk, Metro, Bus, Auto, Two-wheeler, Car (default Metro)
   - an optional "Leave at" control
   All remembered in localStorage, with coordinates rounded to 3 decimals before any request.
3. The trip card, laid out as in EXPERIENCE.md:
   - how bad, in one line
   - at most two actions
   - fog safety
   - how sure (the evidence level, station count and age)
   - the chips and "Why?"
   All text comes from lib/plan/copy.ts.
4. The "Why?" sheet: the stations used with distance and reading age, the forecast notes, sources and attribution.
5. The school card, when the destination is a saved School: the outdoor PE answer, the air over school hours, fog, and how sure. planTrip already supports purpose: "school" (Stage 2), but neither endpoint passes it yet. Add &purpose=school to lib/plan/request.ts and both endpoints, with tests.
6. States that must look deliberate:
   - loading
   - "No reliable reading"
   - data unavailable
   - 3D unavailable: the card still works
7. Follow DESIGN_SYSTEM.md:
   - colour only for air quality
   - decisions shown by icon and word
   - trust shown by pattern
   - 4.5:1 contrast
   - 44 px touch targets
   - keyboard and screen-reader usable
   - the map aria-hidden

Done when (test in a real browser at 390 × 844 and report screenshots; use the Stage 4 fixture switch to show the Very Poor states):
- First run with location allowed: one tap on a destination → card in under 3 seconds.
- First run with location refused: two taps (From, To) → card.
- Reopening the page remembers the trip.
- A school destination shows the school card.
- With WebGL disabled the card still works.
- The keyboard alone can complete the flow.
- A Lighthouse accessibility score is reported.
- All checks and the build pass.

Not in this stage: the watch, deploying, accounts, push notifications.
```

---

## Stage 6: The watch

```text
You are building Stage 6 of ClearAir: the Apple Watch. Follow the rules in prompt.md ("Rules for every stage") and read the files listed there first.

Goal: re-skin Aura's watch app (don't rebuild it):
- a glance with today's trip answer
- a reminder at the user's leave time
- the existing Trip page tracking the commute
It must say exactly what the phone says for the same trip.

Read first: watch/README.md, watch/docs/API.md, watch/AeroscopeKit/ (Domain, Networking, App, Platform), watch/AeroscopeWatch/Views, watch/AeroscopeCompanion, watch/Config/Shared.xcconfig, cloud/functions/app/settings.ts and the pairing flow (cloud/functions/domain/pairing.ts), and /v1/trip from Stage 2.

Tasks:
1. Point the apps at ClearAir. Shared.xcconfig's default API URL is Aura's production API: change it to empty (dev server via Local.xcconfig) and document it. Change the default bundle prefix away from com.aeroscope. Don't commit personal team IDs.
2. Getting the trip onto the watch. Use the existing pairing flow: the web app shows "Connect your watch" with a pairing code; once approved, the watch receives the saved trip (from, to and mode, already rounded) and stores it on the watch. Find the smallest change to the existing flow that does this, and explain your choice in PROGRESS.md before building it.
3. Air page → the glance: it calls /v1/trip and shows the same sentence, action and fog line as the phone card. The text comes from the API response, not from Swift.
4. Reminder: a local notification at the user's optional leave time (set once on the watch), e.g. "Very Poor on your trip · mask on". No server push.
5. Trip page: keep it. It already tracks time, average and peak.
6. Hide the Routes and Alerts-list pages. Keep Settings minimal: leave time, data source, pairing.
7. Rename wire names (x-aeroscope-client, aeroscopeAlert) only if it is cheap and done on both sides with tests; otherwise leave them and say so.

Done when:
- cd watch/AeroscopeKit && swift test passes, with new tests for the trip decoding and the glance text.
- In the watch simulator against the local dev server: pairing works, the glance shows the same text as the phone card for the same trip (screenshots of both), the reminder fires, and a trip runs start to end.
- Web and cloud checks still pass.

Not in this stage: push notifications through SNS or APNs, the iPhone companion beyond what pairing needs, deploying.
```

---

## Stage 6.5

**Home and navigation · Start here after the watch**

```text
Implement only ClearAir Stage 6.5. Follow “Rules for every stage” in prompt.md. Read docs/PRODUCT_ROADMAP.md, especially Stage 6.5 and its acceptance criteria, and the latest docs/PROGRESS.md entries.

Make the first screen answer “What should I do about my trip?” before anyone needs to use the 3D map. Build the first-visit and returning-trip home states, opt-in location, manual fallback, working Home / Explore / Trips / Me navigation, saved shortcuts, refresh, evidence and compact hourly outlook. Reuse the actual planner, answer, map and pairing sheet. Preserve direct trip links, school mode and the journey preview. Keep the useful path available without WebGL.

Start with components/plan/Planner.tsx, usePlanner.ts, AnswerCard.tsx and store/plan-store.ts. Follow docs/DESIGN_SYSTEM.md for the winter palette. Handle loading, unavailable readings and retry. No invented data, new API, comparison engine, deployment or service restart. Use the existing services if available.

Done when every Stage 6.5 check in docs/PRODUCT_ROADMAP.md is met. Record evidence and any gaps in docs/PROGRESS.md. Stop before 6.6.
```

## Stage 6.6

**Search, saved places and trip comparison**

```text
Implement only ClearAir Stage 6.6. Follow prompt.md “Rules for every stage” and docs/PRODUCT_ROADMAP.md Stage 6.6. Check the Stage 6.5 handoff first.

Build local Delhi place search, editable endpoints, swap, saved places and recents with deletion. Preserve Office and School and prevent GPS persistence after swap. Compare the active trip with one alternative departure or mode using existing trip responses. Support Apply, Cancel, failure and late responses. Keep the current trip intact until Apply. No external geocoder, street-level ranking or new routing service.

Done when the Stage 6.6 walkthrough and privacy checks pass. Update docs/PROGRESS.md and stop before 6.7.
```

## Stage 6.7

**What-if comparisons and a weekly trip summary**

```text
Implement only ClearAir Stage 6.7. Follow prompt.md “Rules for every stage” and docs/PRODUCT_ROADMAP.md Stage 6.7. Extend the existing two-option comparison to supported time and mode scenarios. Reuse the planner's evidence, forecast and action rules.

Inspect the watch trip completion model before deciding where to show the opt-in seven-day summary. Use genuine completed sessions on the recording device. No inferred phone history, background tracking, new sync service, AQI percentage savings or medical claims. Explain missing coverage and allow deletion.

Done when all Stage 6.7 criteria pass, including empty and partial history. Record the source and limitations in docs/PROGRESS.md and stop before 6.8.
```

## Stage 6.8

**A 3D journey that explains the choice**

```text
Implement only ClearAir Stage 6.8. Follow prompt.md “Rules for every stage”, docs/PRODUCT_ROADMAP.md Stage 6.8 and docs/3D_SCENE.md. Start with components/journey/JourneyPanel.tsx, components/world/journey/ and store/journey.ts.

Extend the existing winter scene with natural, particle and AQI views, a legend and accessible playback. Keep the same camera and progress when comparing hours. Distinguish nearby readings, trip-wide fallback, unknown data, forecast fog and illustrative effects. Preserve the non-3D path and reduced motion.

Done when the Stage 6.8 checks pass. Record visual evidence and device limitations in docs/PROGRESS.md. Stop before 6.9.
```

## Stage 6.9

**School, sharing and watch**

```text
Implement only ClearAir Stage 6.9. Follow prompt.md “Rules for every stage” and docs/PRODUCT_ROADMAP.md Stage 6.9. Read watch/README.md and watch/docs/API.md before changing pairing or reminders.

Separate travel advice from school-hours guidance. Add a privacy-preserving share preview with copy and cancel. Improve watch setup, plan replacement, local reminder controls and disconnect. Preserve existing wire names and stale-data behavior. No automatic sharing, family accounts, remote push or AWS work.

Done when the Stage 6.9 phone, privacy and watch checks pass. Update docs/PROGRESS.md. Stop before Stage 7. No deployment is authorized.
```

---

## Stage 7: Demo-proof and deploy

Runs after Stage 11.

```text
You are building Stage 7 of ClearAir: making the demo reliable and deploying it to AWS. Follow the rules in prompt.md ("Rules for every stage") and read the files listed there first. This stage creates real AWS resources: ask the user before every AWS action and wait for a yes.

Goal: the full journey (open → trip card → 3D air → watch glance → reminder → trip) works on AWS in ap-south-1, both live and on a recorded morning, twice in a row with no fixes.

Read first: docs/PROGRESS.md (Stage 1's "before the first deploy" list), cloud/README.md, cloud/scripts/deploy.sh, cloud/lib/web-stack.ts, infra/web/build.sh, cloud/functions/handlers/air-ingest.ts (the S3 archive layout).

Tasks:
1. Recorded mornings:
   - a hidden switch (e.g. ?recorded=2026-12-19T07:00) that loads an archived snapshot from S3 through a read-only API endpoint
   - in local development, the same switch loads a snapshot from a fixtures file
   - while active, the UI always shows "Recorded: <date, time>"
   - tests for the label and the loader
2. A local dry run: package the website (infra/web/build.sh) and run cdk synth, then show the user the stacks, resources and estimated monthly cost drivers.
3. With the user's go-ahead, one step at a time:
   - create the assets bucket
   - put the three API keys in SSM under /clearair/prod/ (the user runs the commands, or you run them after they say yes, without printing the keys)
   - set an AWS Budget alert
   - set up SES (verify the sending domain or address, request production access) and the SNS platform application for APNs, for Stage 10's alerts
   - deploy Data, then App, then Web through scripts/deploy.sh's reviewed change sets
   - set webUrl in cdk.json to the real URL and redeploy App for CORS
4. Point the watch at the deployed API (Local.xcconfig) and the website at it (AEROSCOPE_API_URL).
5. A run-through on an Android phone, an iPhone and the watch, live and recorded, twice. Follow the "Checks before every demo" list in docs/IMPLEMENTATION_PLAN.md.

Done when:
- The public URL works on both phones.
- /v1/health is healthy and the ingestion alarm is armed.
- The recorded switch works with its label.
- The run-through passed twice: report it item by item.
- PROGRESS.md lists every AWS resource created and how to tear it down.

Not in this stage: a custom domain, CloudFront, SNS push, new features.
```

---

## Stage 8

**Final polish and usability**

```text
Implement only ClearAir Stage 8. Follow prompt.md “Rules for every stage” and docs/PRODUCT_ROADMAP.md Stage 8. Read the latest handoff for device and deployment gaps.

Finish accessibility, responsive layout, low-power rendering, installability and failure recovery. Keep advice fresh and private. Run the roadmap walkthrough with available devices and record actual observations. Distinguish simulator checks from physical hardware and user research. List anything that needs a participant or a device. Do not fabricate results or make AWS changes.

Done when the Stage 8 acceptance criteria are met. Record evidence and unresolved release risks in docs/PROGRESS.md.
```

---

## Stage 9

**Live winter data: the backend**

```text
Implement only ClearAir Stage 9. Follow prompt.md "Rules for every stage". Read docs/superpowers/specs/2026-12-19-winter-safety-design.md, docs/PRODUCT_ROADMAP.md Stage 9, and "Winter safety rules" in docs/EXPERIENCE.md.

Goal: the backend knows tonight's cold for any point and district in Delhi, every DUSIB shelter with last night's occupancy, warm public places and the helplines, and serves them through /v1/winter, /v1/winter/city and /v1/winter/shelters (cloud) and matching Next.js routes (local).

Read first: lib/live-data/sources/open-meteo.ts, lib/live-data/snapshot.ts, cloud/functions/handlers/air-ingest.ts, cloud/functions/app/public.ts, cloud/lib/app-stack.ts (routes, throttling, schedules), app/api/trip/route.ts, lib/plan/handler.ts, scripts/delhi/fetch-metro.ts.

Tasks (tests first for every rule and parser):
1. lib/cold/: config.ts (thresholds as named constants with sources), level.ts (cold level from overnight minimum and feels-like, "unknown" without data), trip cold (feels-like range and cold minutes outdoors by mode), shelter ranking and copy. All sentences in copy, with Hindi alongside English for winter text.
2. Cold forecast: add temperature_2m, apparent_temperature, wind_speed_10m and the daily minimum to the Open-Meteo pull, as an optional snapshot field (older snapshots still parse), for one point per district plus requested points.
3. Districts: scripts/delhi/fetch-districts.ts. Delhi's revenue district boundaries from OpenStreetMap, simplified, written to data/delhi-districts.json with source, date and ODbL credit.
4. Shelters:
   - lib/cold/dusib.ts parses DUSIB's occupancy index page (code, name, section or type, capacity, last 7 nights' day and night counts, report date). Test it against a saved copy in lib/cold/fixtures/.
   - scripts/delhi/fetch-shelters.ts builds data/delhi-shelters.json (code → lat, lon, district, verified). It reads each detail page's map location at most once (1 request/second, cached under .cache/), never keeps personal phone numbers, and lists unmatched codes for manual review. Shelters without a verified location are listed by district but never pinned or given a distance.
   - A daily ingest (cloud schedule 09:00 IST; a local script for development) merges both, keeps the last good copy, and records its age. One request a day with a generic user agent.
5. Warm places: scripts/delhi/fetch-warm-places.ts. 24-hour hospitals, metro and railway stations, gurdwaras from OpenStreetMap, written to data/delhi-warm-places.json with source and date.
6. Endpoints:
   - GET /v1/winter?at=lat,lon: cold now and tonight, level, nearest 5 shelters and 5 warm places with distance, helplines.
   - GET /v1/winter/city: per district, tonight's minimum, feels-like, level, shelter count, beds used last night.
   - GET /v1/winter/shelters: a compact list.
   All public and throttled like /v1/trip. Reject more than 3 decimals and points outside Delhi. Never log coordinates. Next.js routes with the same contract for local development, and a development-only fixture switch labelled as test data.
7. Add a `cold` block to TripAnswer (feels-like range, cold minutes outdoors, advice) without changing existing fields. The watch and phone keep working.

Done when:
- All web and cloud checks pass with the new tests.
- With the dev server running, show the JSON for /v1/winter at India Gate and at a point in an outer district, /v1/winter/city, and a trip with its cold block.
- Stopping DUSIB access (simulated) still returns the last good shelters with their age.
- data/delhi-districts.json, data/delhi-shelters.json (with the unmatched list) and data/delhi-warm-places.json exist with source and date.

Not in this stage: any UI, the watch, alerts, deploying.
```

## Stage 10

**Watch cold check-in and alerts**

```text
Implement only ClearAir Stage 10. Follow prompt.md "Rules for every stage". Read the winter safety design, docs/PRODUCT_ROADMAP.md Stage 10, watch/README.md, watch/docs/API.md, and Stage 9's PROGRESS entry.

Goal: on the watch, the cold where you are and the nearest warm place. During a trip, a gentle warm-up nudge and a check-in that alerts your confirmed contacts if you don't answer.

Read first: watch/AeroscopeKit (Domain/Trip.swift, App/AeroscopeModel.swift, Networking, Platform), watch/AeroscopeWatch/Views, cloud/functions/services/push.ts, cloud/functions/handlers/notifier.ts, cloud/functions/app/settings.ts, cloud/functions/domain/pairing.ts, cloud/scripts/dev-server.ts.

Tasks (tests first for logic, Swift and TypeScript):
1. Cold glance: decode the trip answer's cold block and /v1/winter. Show feels-like now and tonight, the level, and the nearest warm place, with server text only.
2. Trip cold: track minutes outdoors in the cold on the existing Trip page. "Warm up nearby?" with the nearest place, at most every 30 minutes.
3. Check-in, only during an active trip in the cold:
   - Triggers: no movement for 20 minutes or more (CoreMotion and location), a fall (CMFallDetectionManager behind a flag until Apple grants the entitlement), or the Send help button.
   - Haptic plus "Are you OK?" with a 60-second countdown, I'm OK and Get help.
   - Live heart rate from the trip's workout session is attached as context only, if HealthKit is allowed.
   - Everything works when permissions are denied.
4. Alert backend:
   - Emergency contacts linked to the paired device, from POST /v1/contacts. Each contact is an email address or a ClearAir device joined with an invite code. Each contact confirms by an emailed link before receiving anything.
   - POST /v1/checkin/alert (paired watch only, rate-limited) sends an SES email and SNS push to confirmed contacts. It carries the name the wearer chose, the time, last location (precision per the design's open decision), feels-like, and DUSIB helplines, plus a "Stop alerts" link.
   - Locally, the dev server records sent alerts instead of sending, so they can be inspected.
   - No medical claims. Location is deleted after 24 hours.
5. Weekly summary: add cold minutes. Same opt-in and deletion.
6. Keep the wire names and the stale-advice behaviour.

Done when:
- swift test, web and cloud checks pass with new tests (confirmed vs unconfirmed contacts, rate limit, I'm OK sends nothing, alert text).
- In the simulator against the local server:
  - an unanswered check-in records exactly one alert to a confirmed test contact
  - I'm OK records none
  - denied HealthKit and fall permissions still allow a manual Send help
- Screenshots of the glance, nudge, check-in and settings in .cache/screenshots/stage10/.

Not in this stage: SMS (needs TRAI DLT), real SES or SNS sending, the phone's contacts screen (Stage 11), deploying.
```

## Stage 11

**City map and winter screens: the frontend**

```text
Implement only ClearAir Stage 11. Follow prompt.md "Rules for every stage". Read the winter safety design, docs/PRODUCT_ROADMAP.md Stage 11, docs/DESIGN_SYSTEM.md, docs/3D_SCENE.md, and the Stage 9 and 10 PROGRESS entries.

Goal: anyone, on any phone, sees tonight's cold and reaches the nearest warm place or help in two taps. The map opens on all of Delhi and digs into any district in 3D.

Read first: components/plan/ (Planner, Home, AnswerCard, TripControls), app/map/page.tsx and components/AeroscopeApp.tsx (Aura's whole-city map), data/city-regions.ts, components/world/geo/ (tiles and loading), scripts/geo/ (build-assets.ts, cities/delhi.ts), store/plan-store.ts.

Tasks:
1. Home: tonight's cold (feels like, level, forecast source and age) with two big buttons, Find a warm place near me and Help someone in the cold. The trip card gains the cold line.
2. Warm places list: nearest shelters (type, "N of M beds used on the night of <date>", women and family labels), then public warm places. Call 14461, WhatsApp, Directions (opens Google Maps). Location stays opt-in, with a district picker fallback.
3. Help someone: Call 14461, DUSIB WhatsApp, Rain Basera app, what to say, and stay nearby if safe. Nothing stored.
4. City map:
   - Level 1, all of Delhi: district outlines from data/delhi-districts.json and a light base (major roads, Yamuna, terrain) under 3 MB. Each district shows tonight's minimum, shelter count and beds used last night.
   - Level 2: tap a district to fly in and stream its 3D pack. Extend scripts/geo to build per-district packs with the same pipeline, under 5 MB each, loaded only when opened. Central Delhi's existing pack is the first.
   - Shelter and warm-place pins with popups. Keep the trip planner working on the same map.
5. Me → Emergency contacts: add, confirm status, remove, and send to the paired watch.
6. Hindi and English toggle for the winter screens, with copy in one place.
7. Design system: cold has no colour of its own, 44 px targets, keyboard and screen reader, works with WebGL disabled and on a slow connection.

Done when:
- At 390 × 844 with Fast 3G throttling: a first-time visitor reaches the nearest shelter's Call button in two taps, both with location allowed and denied (screenshots).
- The overview transfers under 3 MB, and a district pack downloads only when opened (report sizes).
- With WebGL disabled every winter screen works. Lighthouse accessibility stays 100.
- All checks and the build pass.

Not in this stage: deploying, SMS, new data sources.
```

---

## Review prompt (after each stage)

```text
Review ClearAir Stage <N> in this repository. Read prompt.md (the rules and the Stage <N> prompt), docs/IMPLEMENTATION_PLAN.md, docs/EXPERIENCE.md and the newest docs/PROGRESS.md entry. For Stages 6.5–8 include the matching docs/PRODUCT_ROADMAP.md section and applicable walkthrough steps. Then check the stage's work against its "Done when" list, one item at a time, by running the commands and looking at the result yourself. Don't trust the PROGRESS entry.

Also check for:
- scope creep beyond the stage
- product-rule violations ("safe", unlabelled forecasts, missing data shown as good air, fog changing AQI)
- coordinates logged, GPS fixes persisted, or manual pins stored with excessive precision
- secrets committed
- weakened or deleted tests

Report three lists: passed (with evidence), failed (with what to fix), and risks for the next stage. Don't fix anything yourself unless I ask.
```
