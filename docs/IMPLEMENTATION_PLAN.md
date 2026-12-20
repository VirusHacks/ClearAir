# ClearAir Prototype Plan

> **Historical plan, December 2026.** The Delhi map, trip planner and winter stages 9–11 have shipped as a web prototype with companion Watch source. The proposed screens and acceptance criteria below record the original design. See [release status](RELEASE.md) for what works today and [progress](PROGRESS.md) for the implementation history.

**Goal:** A working Delhi prototype, good enough to pitch to investors, where a commuter, a parent or a school can see the air on their trip in 3D and know the one or two things that help them breathe in less. From Stage 9 it also helps anyone outside in the winter cold find warmth and get help: shelters, warm places, cold forecasts and a watch check-in. Built on Aura's code, running on AWS.

**Rule:** If it doesn't help someone see the air or the cold and act on it, or make the demo reliable, it's not in the prototype.

Product rules: [EXPERIENCE.md](EXPERIENCE.md) · Look and components: [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md) · 3D: [3D_SCENE.md](3D_SCENE.md)

## Build steps

### 1. Separate ClearAir from Aura in AWS
- Rename the CDK stacks (`Aeroscope-*` → `ClearAir-*`), the asset prefix, and the SSM parameter names in [cloud/](../cloud/).
- **Done when:** `cdk synth` produces only ClearAir-named resources, and the tests pass.

### 2. Fog and trip data
- Add hourly visibility, relative humidity and weather code to [open-meteo.ts](../lib/live-data/sources/open-meteo.ts), and carry them into the snapshot.
- `lib/plan/`: trip sampling, evidence, actions, fog and school rules, with unit tests ([EXPERIENCE.md](EXPERIENCE.md) "Rules").
- `GET /v1/trip?from=&to=&mode=&leave=` (cloud) and the same route in Next.js for local use. Route from Amazon Location; straight line as fallback.
- **Done when:** `/v1/trip` returns a correct, explained answer for test trips in the pilot area, including "No reliable reading".

### 3. Real 3D Delhi
- Make the geography pipeline and renderer city-agnostic; Mumbai must still build unchanged.
- Build the pilot area: central Delhi offices (Connaught Place, ITO, Mandi House), schools, metro lines and stations, after checking the live CPCB stations cover it.
- **Done when:** `/` shows real Delhi streets, buildings, metro and schools in 3D, smoothly on a mid-range phone, with geography under 5 MB.

### 4. The air you can see
- Haze and particles driven by the real PM2.5; fog driven by the visibility forecast, drawn separately.
- Your From, To and route line; station pins with reading age.
- A contrast slider: now vs later today, and today vs a clean day.
- **Done when:** the same AQI always looks the same, and changing the slider visibly changes the air on your route.

### 5. The phone screen
- Full-screen 3D map, the trip card, the mode and time chips, "Why?", and the school card.
- **Done when:** a first-time user gets a trip answer in under 3 seconds after choosing a destination, with no other input.

### 6. The watch
Re-skin Aura's watch app:
- **Glance:** today's trip line, e.g. "Very Poor · mask on · dense fog until 9".
- **Reminder:** a local notification at the user's leave time (set once, optional).
- **Trip page:** tracks the commute; it already records time, average and peak.

Hide the Routes and Alerts-list pages. Keep pairing.
- **Done when:** the watch shows the same answer as the phone and tracks a trip end to end.

### 6.5–6.9. Make the planner useful every day

The [product roadmap](PRODUCT_ROADMAP.md) defines the proposed stages and acceptance criteria. Check [progress](PROGRESS.md) before beginning.

| Stage | Deliverable |
|---|---|
| 6.5 | First visit, daily trip brief, opt-in location and working navigation |
| 6.6 | Local place search, saved places and one alternative trip |
| 6.7 | Time and mode comparisons, optional summaries of completed trips |
| 6.8 | Explain air and visibility along the existing winter journey |
| 6.9 | Separate school and travel answers, private sharing and watch setup |

### 9–11. Winter safety

Design: [winter safety design](superpowers/specs/2026-12-19-winter-safety-design.md). Acceptance criteria: [PRODUCT_ROADMAP.md](PRODUCT_ROADMAP.md#winter-safety--stages-911).

| Stage | Deliverable |
|---|---|
| 9 | Live winter data: shelters, cold, warm places, districts, `/v1/winter`, `/v1/winter/city`, `/v1/winter/shelters` |
| 10 | Watch cold glance, cold minutes, check-in, and alerts to confirmed contacts by SES email and SNS push |
| 11 | All-Delhi district map with 3D drill-down, winter home, shelter popups, emergency contacts, Hindi |

### 7. Demo-proof and deploy (runs after Stage 11)
- Recorded mornings: load a real archived snapshot from S3, always labelled "Recorded: [date, time]".
- Deploy to `ap-south-1`; test on an Android phone, an iPhone and the watch.
- **Done when:** the full journey works live and on a recorded morning, twice in a row with no fixes.

### 8. Finish and validate

Stage 8 covers accessibility, performance, offline recovery and the [review walkthrough](PRODUCT_ROADMAP.md#walkthrough-for-a-review-or-demo). Record physical-device and participant checks separately from simulations.

## Not in the prototype

Street-level "cleaner routes", street-level cold maps, web push, SMS (until TRAI DLT registration is done), accounts beyond watch pairing and confirmed emergency contacts, Hindi outside the winter screens, group or family features, tracking or photographing people, mapping where people sleep outside, medical or body-temperature claims, sensors, a standalone Explore analytics dashboard (the Explore tab reuses the Delhi map), the Android app, a custom domain, and new Mumbai work.

## Checks before every demo

- Every number shows its source and age; a forecast is never shown as a measurement.
- Missing or old data never looks like good air.
- Phone and watch give the same answer.
- OpenStreetMap credit is visible on the map.
- Shelter numbers say "last night" with their date and DUSIB as the source; never "beds free now".
- Every winter screen works without the 3D map.
