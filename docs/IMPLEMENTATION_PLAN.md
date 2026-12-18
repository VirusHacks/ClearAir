# ClearAir Implementation Plan

**Goal:** Deliver one complete Delhi pilot flow that compares real outdoor destinations and recommends the best available activity window with visible evidence quality.


## Deliverable

A phone-friendly ClearAir web app that lets a user select a Delhi area, compare at least three nearby parks/grounds, choose an activity duration, inspect hourly air and visibility forecasts, see station distance/freshness/provenance, and opt into a phone alert that may be forwarded to a paired watch by the operating system.

## Work sequence

### 1. Establish the independent app

- Create a TypeScript React/Vite PWA in the ClearAir root. Keep the Aura copy under reference/aura read-only.
- Add the mobile-first dashboard shell, accessible destination list, loading/error/unavailable states, and source attribution.
- Create a small Delhi pilot scene with WGS84 coordinates and at least three curated destinations.
- **Done when:** the map and list select the same destinations, and the app remains usable without WebGL.

### 2. Prepare real geography and the 3D pilot

- Choose a bounded pilot area around the destinations and fetch a dated OSM extract.
- Convert destination polygons and station points to a shared local scene coordinate system.
- Build a restrained 3D view with park boundaries, a few contextual streets/buildings, and separate station/model layers.
- **Done when:** displayed positions correspond to real geography, selection is reliable on touch, and OpenStreetMap attribution is visible.

### 3. Ingest air and weather data

- Implement server-side CPCB data.gov.in and Open-Meteo adapters with timeouts, response validation, and source timestamps.
- Add OpenAQ v3 only if CPCB station coverage or metadata needs corroboration after the primary flow works.
- Normalize current observations and hourly model forecasts into separate records.
- Schedule ingestion every 30 minutes with EventBridge Scheduler; retain a short history and avoid overwriting good data with failed/empty responses.
- **Done when:** the database has at least one current station, forecasts cover the pilot, and every record can be traced to a source and timestamp.

### 4. Build comparison, evidence, and activity windows

- Query destinations near the selected area and associate each with its nearest eligible station and distance.
- Calculate freshness and High/Medium/Low/Unavailable evidence labels using the initial thresholds in PRODUCT_REQUIREMENTS.md.
- Rank hourly windows over the selected 30-, 60-, or 90-minute duration. Keep visibility/fog separate from AQI and state how it affected ranking.
- Show “no reliable reading available” for unsupported destinations instead of treating missing data as clean.
- **Done when:** the user can compare destinations and windows and can inspect why each option ranked where it did.

### 5. Add scheduled notifications

- Add explicit phone notification opt-in and threshold settings.
- Store a revocable browser push subscription through a server endpoint; protect subscription secrets and validate all inputs.
- Evaluate preferences after a successful forecast update, deduplicate alerts, and apply a cooldown.
- Verify notification forwarding on an available Apple Watch and Wear OS device; document that actual delivery depends on paired-device settings. Do not build a native watch app for the first release.
- **Done when:** one opted-in phone receives one relevant notification and unsubscribe disables future delivery.

### 6. Deploy and launch

- Deploy a preview environment first, then deploy the public version only after checking all data labels, permissions, and source credits.
- Add a CloudWatch alarm for failed or missing ingestion and confirm the health indicator becomes stale when the schedule stops.
- Test the full flow on a phone-sized viewport, keyboard navigation, a no-location-permission path, source outage, stale data, and no-WebGL fallback.
- Publish a short privacy note covering location use, notification data, and how to unsubscribe.
- **Done when:** the public link loads, a real user can complete the end-to-end flow on their own phone, and ingestion health is monitored.

## Scope guardrails

- One city, one bounded geography, one complete user journey.
- CPCB is the primary measured source; model forecasts are visibly separate.
- No login, route planning, native mobile app, or native watch app in the first release.
- If scope needs to shrink, keep the core comparison and provenance flow; postpone extra city coverage, complex 3D detail, OpenAQ, and saved preferences.

## Verification checklist

- Current source timestamp and ingestion timestamp are distinct.
- Station distance is calculated from coordinates and visible in the UI.
- A model value is never shown as a station measurement.
- Stale and missing data cannot produce a “clean” recommendation.
- Forecast windows cover the full activity duration.
- Fog/visibility has its own units and source label.
- Push opt-in and revocation work; phone and watch behavior is described accurately.
- OSM attribution is present in the map and supporting materials.
- The privacy note matches what the app actually collects and stores.
