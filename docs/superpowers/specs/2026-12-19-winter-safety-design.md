# ClearAir winter safety: design

**Date:** 19 December 2026 · **Status:** approved 19 December 2026 (defaults accepted) · **Builds as:** Stages 9–11 in [implementation plan](../../IMPLEMENTATION_PLAN.md)

## Why

Delhi winters kill people through cold as well as air. Anyone outside at night is at risk: commuters, delivery riders, night guards, older people, and homeless people, many of whom carry a phone. Delhi already runs about 197 night shelters, winter tents, a 24×7 helpline (14461) and nightly rescue teams, but people don't know where the nearest one is, how full it is, or how to ask for help for someone else.

ClearAir adds **the cold** next to air and fog, and answers three questions in under ten seconds:

1. **How cold is it where I am, tonight?**
2. **Where is the nearest warm place, and can I get in?**
3. **How do I get help for someone, or for myself if I can't answer?**

## Who it's for

- **Anyone travelling outside:** cold on the trip, layers, warm places on the way.
- **Volunteers and passersby:** find the nearest shelter and call for rescue for someone else.
- **Homeless people with a phone:** the nearest shelter, beds used last night, call and directions.
- **Watch wearers:** a cold check-in that alerts their chosen contacts if they stop answering.

## Goals

- Live data: DUSIB shelter occupancy (daily), cold forecast (hourly), official helplines.
- **Simple to use:** one question per screen, one main button, big targets, Hindi and English for the winter screens, works on cheap Android phones and without 3D.
- All of Delhi: a light city overview divided into districts, then 3D detail streamed per district on demand.
- A watch cold check-in that alerts the wearer's chosen contacts through AWS (push and email).

## Non-goals

- Building our own rescue service. We hand off to DUSIB's helpline, WhatsApp and Rain Basera app.
- Medical diagnosis. No body-temperature or hypothermia claims, no SpO₂ or wrist temperature.
- Street-level cold maps. The forecast is per point, not per street.
- Web push, family accounts, child tracking.

## Anti-goals (a failure even if it works)

- **Mapping where people sleep outside**, or any photo or location of a homeless person stored by us.
- Showing "beds free now". We only know last night's count, and we say so.
- An alert that fires without first asking the wearer, or that goes to anyone the wearer didn't confirm.
- Showing caretakers' personal phone numbers from DUSIB pages. Only official helplines.
- A screen that needs the 3D map to work.

## Data (all free; the user handles permissions with DUSIB and IMD)

| Data | Source | Freshness | How |
|---|---|---|---|
| Shelters: code, name, type (building, porta cabin, tent, special drive), capacity, last 7 nights' day and night occupancy | DUSIB [occupancy report](https://www.delhishelterboard.in/occupancy-report/) | Updated about 08:30 IST daily | Backend fetches **one** index page daily, parses it, keeps the last good copy with its date |
| Shelter locations and district | DUSIB detail pages (map pin), then manual check | One-off, refreshed when a new code appears | Build script, 1 request/second, cached; the curated file is committed with a `verified` flag |
| Cold: temperature, feels like (apparent temperature), wind, overnight minimum | Open-Meteo (already used) | Hourly forecast | One multi-point request: a point per district plus the trip and user points |
| Cold-wave level | Our forecast with IMD's absolute criteria (minimum ≤ 4 °C cold wave, ≤ 2 °C severe) | Hourly | Labelled "forecast · IMD criteria"; IMD bulletins linked; official API applied for |
| Warm public places: 24-hour hospitals, metro and railway stations, gurdwaras | OpenStreetMap (Overpass) | Rarely changes | Fetched like `data/delhi-metro.json`, monthly; "check opening hours" |
| District boundaries | OpenStreetMap | Static | Simplified once, committed |
| Help | DUSIB 14461, WhatsApp, Rain Basera app | Static | Links only |

## Approaches considered

- **A. Simple cold screen with a light 2D map; 3D only for trips.** Fast everywhere, but two map styles.
- **B. Everything in the 3D map.** Impressive, but only central Delhi, and slow on the phones that need it most.
- **C (chosen, as refined by the user). One city map at two levels.** Open on a light all-Delhi overview divided into districts, adapted from Aura's whole-city map (`/map`). Tap a district to fly in, and its 3D streets stream in tile by tile. The geography pipeline already builds detail tiles loaded on demand, so each district becomes its own pack built by the same tool, with central Delhi as the first. A **Find a warm place near me** button and list stay on top and work without 3D.

## Design decisions

### Backend (Stage 9)

- **Pure rules in `lib/cold/`** (tested, no network): cold level from feels-like and overnight minimum, trip cold minutes, shelter ranking (distance, then type, women and families shelters flagged), "beds used last night" text.
- **Shelter ingest:** a parser for DUSIB's index page, with tests against a saved copy. It merges with `data/delhi-shelters.json` (code → lat, lon, district, verified). A daily schedule at 09:00 IST in the cloud and a script locally. On failure it keeps the last good data and shows its age.
- **Unverified locations** (*builder's call*): a shelter whose location hasn't been checked is listed by name under its district, but never pinned on the map or given a distance. A wrong pin must never send someone the wrong way.
- **Endpoints**, public and throttled, cloud plus a matching Next.js route for local use like `/api/trip`:
  - `GET /v1/winter?at=lat,lon`: cold now and tonight at the point, the cold level, nearest shelters and warm places with distance, and helplines.
  - `GET /v1/winter/city`: per district, tonight's minimum, feels-like, cold level, number of shelters, and beds used last night.
  - `GET /v1/winter/shelters`: a compact list of all shelters for the map.
- The trip answer gains `cold` (feels-like range on the trip, cold minutes outdoors, layers advice) without changing existing fields.
- The same privacy rules apply: 3-decimal coordinates, no coordinates in logs, `PROJECT` naming, the existing wire names.

### Watch (Stage 10)

- **Cold glance:** feels like at your location now and tonight, the cold level, and the nearest warm place.
- **During a trip:** time outdoors in the cold. A gentle "Warm up nearby?" nudge suggests the nearest warm place, at most every 30 minutes.
- **Check-in:** only during an active trip and only when cold is at or below the threshold, with any of these triggers:
  - no movement outdoors for 20 minutes or more
  - a fall (Apple's fall-detection permission, applied for and behind a flag until granted)
  - the **Send help** button
  The watch taps the wrist and shows **Are you OK?** with a 60-second countdown, **I'm OK** and **Get help**. No answer, or Get help, sends the alert. Heart rate from the live trip session is recorded only as context in the alert, never as a trigger.
- **Alert backend:**
  - Contacts are added in the phone app (Me → Emergency contacts) as email addresses, or as ClearAir devices joined with an invite code. Each contact confirms once by email before they can receive anything. The SES sandbox requires this anyway.
  - `POST /v1/checkin/alert` from the paired watch sends an SES email and SNS push to confirmed contacts, with the wearer's name as they set it, the time, last location, feels-like, and DUSIB helplines.
  - Rate-limited. Each alert has a "Stop alerts" link.
  - SMS through SNS is added once the user finishes TRAI DLT registration.
- **Weekly summary** adds cold minutes. Same opt-in and deletion as now.
- **Words:** "not a medical device", no claims about body temperature.

### Frontend (Stage 11)

- **Home leads with tonight's cold** (feels like, cold level, source) and two big buttons: **Find a warm place near me** and **Help someone in the cold**. The trip card gains the cold line.
- **City map:**
  - **Level 1:** all of Delhi with district outlines. Each district shows tonight's minimum, its shelter count and beds used last night.
  - **Level 2:** tap a district, fly in, and its 3D pack streams in.
  - Shelter and warm-place pins, with popups: Call 14461, WhatsApp, Directions (opens Google Maps).
  - The overview is under 3 MB and each district pack under 5 MB, loaded on demand.
- **Help someone:**
  - Call 14461, DUSIB WhatsApp and the Rain Basera app link
  - what to tell them: place, landmark, number of people
  - "stay nearby if it's safe"
  Nothing is stored and no photo is taken by us.
- **Me → Emergency contacts** for the watch check-in.
- **Hindi and English** for the winter screens, with all copy in `lib/plan/copy.ts` (or `lib/cold/copy.ts`).
- **Visual encoding:** cold is shown with numbers, a snowflake icon and words. It gets no colour scale, because colour stays reserved for AQI and the grey-blue for fog.

## Constraints

- No AWS changes without the user's yes for each action (the existing rule). SES and SNS setup is part of Stage 7's deployment.
- DUSIB and IMD permissions are handled by the user. Until DUSIB agrees, the daily fetch is one polite request a day with a generic user agent.
- Apple: HealthKit and fall-detection entitlements need Apple's approval. The app must work without them.

## Decisions (the user approved these defaults on 19 December 2026)

1. **Alert location precision.** The product rule rounds location to about 100 m. *Default:* the alert carries the full GPS fix, only to confirmed contacts, only when an alert fires, deleted from our servers after 24 hours, with explicit consent at setup. This is a deliberate exception to the rounding rule.
2. **Stage 7 (deploy) timing.** *Default:* after Stage 11, so the full product deploys once.
3. **Hindi.** *Default:* winter screens and alerts in Hindi and English; the rest of the app stays English.

## Left to the builder

File layout inside `lib/cold/` and `cloud/functions/`, the exact cold thresholds as named constants with sources, the parser's tolerance to layout changes, district pack tiling, and the popup layout within the design system.
