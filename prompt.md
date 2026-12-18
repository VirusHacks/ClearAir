# ClearAir Stage Prompts

Paste one stage prompt into a **fresh** Claude Code session opened in this folder. Run them in order, one at a time. After each stage, paste the **review prompt** at the bottom into another fresh session before moving on.

Stage 1 (separating ClearAir from Aura in AWS) is done; see `docs/PROGRESS.md`.

---

## Rules for every stage

Every stage prompt below says "Follow the rules in prompt.md". These are those rules.

**Where things are**
- Repository: `/Users/dakshjain/Desktop/Hackathons/aws-wemakedevs/clearair` (git, branch `main`).
- `../Aura` is the project ClearAir was built from. It is read-only reference: never modify it.

**Read before writing any code**
- `docs/IMPLEMENTATION_PLAN.md`: the seven stages and what is not in the prototype.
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
- Smog and fog stay separate, and fog never changes an AQI value.
- User-facing sentences live only in `lib/plan/copy.ts`.

**Privacy and secrets**
- A user's location is rounded to 3 decimal places (about 100 m) before it leaves the device. It is never stored and never logged.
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

## Stage 7: Demo-proof and deploy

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

## Review prompt (after each stage)

```text
Review ClearAir Stage <N> in this repository. Read prompt.md (the rules and the Stage <N> prompt), docs/IMPLEMENTATION_PLAN.md, docs/EXPERIENCE.md and the newest docs/PROGRESS.md entry. Then check the stage's work against its "Done when" list, one item at a time, by running the commands and looking at the result yourself. Don't trust the PROGRESS entry.

Also check for:
- scope creep beyond the stage
- product-rule violations ("safe", unlabelled forecasts, missing data shown as good air, fog changing AQI)
- coordinates logged or stored
- secrets committed
- weakened or deleted tests

Report three lists: passed (with evidence), failed (with what to fix), and risks for the next stage. Don't fix anything yourself unless I ask.
```
