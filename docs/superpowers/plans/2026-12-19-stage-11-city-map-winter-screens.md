# Stage 11 · City map and winter screens: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Anyone, on any phone, sees tonight's cold and reaches the nearest warm place or help in two taps. The map opens on all of Delhi and drills into districts.

**Architecture:**
- Pure helpers in `lib/cold/winter-ui.ts`, with bilingual copy in `winterCopy(lang)` in `lib/cold/copy.ts`.
- A client store `store/winter.ts` fetches `/api/winter…`.
- New planner components in `components/plan/winter/`.
- The all-Delhi overview is a light SVG built from `data/delhi-districts.json` (no WebGL needed).
- District 3D packs use the existing geo pipeline with one config per district (`scripts/geo/cities/delhi-district.ts`) and load only when opened.

**Tech Stack:** Next.js 16 and React 19, zustand, Vitest, the existing react-three-fiber geo renderer, and the Node geo scripts.

**Spec:** [winter safety design](../specs/2026-12-19-winter-safety-design.md) · [implementation plan](../../IMPLEMENTATION_PLAN.md) · [DESIGN_SYSTEM.md](../../DESIGN_SYSTEM.md)

## Global Constraints

- Two taps from first open to the nearest shelter's **Call** button, with location allowed or denied (the denied path uses a district picker that opens on the second tap).
- Cold has no colour scale: number, snowflake icon and words. Targets are at least 44 px. Every winter screen works without WebGL.
- Location is opt-in and rounded to 3 decimals before any request. The district fallback uses a fixed point inside each district.
- **Directions** opens Google Maps with only the destination (never `origin`), and only for located places.
- Helplines: tel `14461`, WhatsApp `https://wa.me/919871013284`, the Rain Basera store link, and `112`. Nothing about a person is stored.
- Hindi and English for the winter screens. The language choice lives on the device (`localStorage`). All copy goes through `winterCopy(lang)`.
- Shelter text: "N of M beds used on the night of <date> (DUSIB)". A report older than 36 h shows its age.
- The overview transfers under 3 MB. A district pack (≤ 5 MB) downloads only after its district is opened.

## Review Focus

1. **The winter API fails or is offline:** the helplines and Help screen still work, and the list says it can't load with Retry.
2. **No location and no district chosen:** the list asks for a district; it never shows Delhi-wide "nearest".
3. **No located shelters near an outer point:** the shelters section says so and keeps the helplines and warm places.
4. **The contacts screen when signed out or the API is unconfigured:** sign-in prompt or a plain "not set up" message; never a crash.
5. **Switching language mid-flow:** the open sheet re-renders in the new language without losing its list.

---

### Task 1: Winter UI helpers and copy
**Files:** `lib/cold/winter-ui.ts`, `lib/cold/copy.ts` (`winterCopy`), with the existing `lib/cold/winter-ui.test.ts`.
- `winterQuery(point, fixture?)` returns `/api/winter?at=…` or null.
- `districtPoint(id)`, `directions(point|null)`, `forecastAge(iso, now)` (minutes, null after 12 h), `tripSummary(cold, now, lang)`.
- `winterCopy(lang)` provides `districtName`, `oldReport`, `audience`, `section`, and the screen strings.
- [ ] Make the existing tests pass, then commit.

### Task 2: Winter store
**Files:** `store/winter.ts`, `store/winter.test.ts`.
- `useWinter` holds `{ lang, answer, status: idle|loading|ready|error|offline, source: "location"|"district"|null, district }`, with `loadAt(point)`, `loadDistrict(id)` and `setLang(lang)`.
- Language persists. Points are never persisted. A late answer is ignored. A failure keeps the helplines.
- [ ] Tests: rounding in the request, a stale response ignored, the language persisted without the point, the error state. Then commit.

### Task 3: Winter home card and trip cold line
**Files:** `components/plan/winter/ColdCard.tsx`, `components/plan/Home.tsx`, `components/plan/AnswerCard.tsx`, `components/plan/winter/winter.css`.
- The card shows the level, feels-like, tonight's minimum, layers advice, source and age, plus the buttons **Find a warm place near me** and **Help someone in the cold**, and an EN/हिंदी toggle.
- The trip card shows `tripSummary`.
- [ ] Browser check, then commit.

### Task 4: Warm places and Help sheets
**Files:** `components/plan/winter/WarmPlaces.tsx`, `components/plan/winter/HelpSomeone.tsx`, and wiring in `TripControls.tsx` and `useNavigation.ts` (panels `warm` and `help`).
- **Warm places:** first open asks "Use my location" or offers the district list. Results show located shelters (Call 14461, Directions), then warm places (Directions), then the helplines.
- **Help:** Call 14461, WhatsApp, Rain Basera, Call 112, and what to say.
- [ ] Two-tap check in the browser, then commit.

### Task 5: Emergency contacts
**Files:** `components/plan/winter/Contacts.tsx`, plus the Me page wiring.
- Reuse `WatchPairing`'s auth and `LiveApi` to list, add (`ownerName`), remove, and create an invite code, with the status labels pending, confirmed and stopped.
- [ ] Browser check against the local API, then commit.

### Task 6: All-Delhi overview map
**Files:** `components/plan/winter/CityOverview.tsx`, `lib/cold/overview.ts` (with a test).
- An SVG of the 13 districts, projected to a viewBox from `data/delhi-districts.json`, with the Yamuna from `data/delhi-yamuna.json`, extracted once by a script.
- Labels: name, tonight's minimum, shelters, beds used.
- Tapping a district selects it and shows the summary with **Open in 3D** (when a pack exists) and **Warm places here**.
- Shown in the Explore tab above the 3D view, and fully usable without WebGL.
- [ ] Commit.

### Task 7: District 3D packs
**Files:** `scripts/geo/cities/delhi-district.ts`, `lib/cities/district-packs.ts`, `public/geo/delhi-<id>/`, and scene loading in `components/world/geo/`.
- A city config per district (bounds = district bbox, origin = centroid, the same features as Delhi).
- A pack index lists which packs exist. **Open in 3D** loads that pack only. Central Delhi maps to the existing pack.
- Build as many packs as Overpass allows, each under 5 MB, and record the sizes.
- [ ] Commit.

### Task 8: Verify and record
- [ ] Checks:
  - Fast 3G at 390 × 844: two taps to **Call**, with location allowed and denied
  - transfer sizes for the overview and a pack
  - no-WebGL run
  - Lighthouse
  - lint, typecheck, tests and the Webpack build
- [ ] Add the PROGRESS entry, then commit.
