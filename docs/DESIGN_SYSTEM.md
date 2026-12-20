# ClearAir Design System

> Historical visual design brief. Some proposed features and labels changed during development. See the [current city walkthrough](../README.md#explore-delhi-in-3d) and [release limits](RELEASE.md).

**Builds on:** Aura's tokens in [app/globals.css](../app/globals.css) and [lib/aqi.ts](../lib/aqi.ts), and its components in [components/ui/](../components/ui/)

Three kinds of information appear on every ClearAir screen: **the air**, **the fog** and **how sure we are**. The design system keeps them visually separate so they can never be mistaken for one another. A decision (Go, Wait, Relocate) is a fourth thing and gets no colour of its own.

## Proposed winter finish for Stage 6.5

Lead with the trip answer on an opaque, readable surface. Keep the winter scene visible around the card. Use compact labels, a clear headline, one primary action and a quieter link to the evidence. Avoid text over moving fog. Keep the controls reachable above phone safe areas and usable at 200% zoom.

| Proposed token role | Value | Use |
|---|---|---|
| Midnight navy | `#07151F` | Dark canvas |
| Deep blue | `#102631` | Cards and navigation |
| Ice | `#72E9DF` | Focus, selected tab and primary control |
| Snow | `#F5F8F7` | Primary text on dark surfaces |
| Mist | `#A8BAC8` | Secondary text on dark surfaces |
| Winter sunlight | `#EEB66D` | Decorative light in the scene |

These are proposed dark-theme values. Check contrast before adoption and preserve a light theme. Keep all category colours, evidence patterns and fog encodings below. Never use the sunlight tint as an AQI or warning label. Use text alongside icons, visible keyboard focus and touch targets of at least 44 × 44 CSS pixels.

## 1. One source of truth for tokens

Create `lib/design/tokens.ts`. It exports plain values used in two places:

- **The UI:** written into CSS custom properties in `app/globals.css` (same names, `--ca-…`), so Tailwind classes and components read them.
- **The 3D scene:** imported directly by the scene's materials and shaders, so a park drawn in the map has exactly the colour of its badge in the list.

Nothing else hard-codes a colour. Aura's AQI colours move from `lib/aqi.ts` into this file; `lib/aqi.ts` keeps the thresholds and wording and imports the colours.

## 2. Tokens

### Air: colour is reserved for air quality

The six CPCB categories and their colours, unchanged from Aura:

| Category | AQI | Colour | Text on colour |
|---|---|---|---|
| Good | 0–50 | `#2f9e44` | white |
| Satisfactory | 51–100 | `#94c947` | dark |
| Moderate | 101–200 | `#f5c518` | dark |
| Poor | 201–300 | `#f08c00` | white |
| Very Poor | 301–400 | `#e03131` | white |
| Severe | 401–500 | `#7d1d2f` | white |

Every category colour is always paired with its **word**. Colour alone never carries meaning.

### Decisions: icon and word, never colour

Go now, Wait and Relocate do **not** get green, amber and red. "Go" in green would read as "the air is good" when it may be Poor. The recommended option is marked by position (first), weight and the accent outline (`--accent`); the air colour inside it still shows how good or bad the air is.

| Decision | Icon (lucide) | Word |
|---|---|---|
| Go now | `footprints` | Go now |
| Wait | `clock` | Wait until … |
| Relocate | `map-pin` | Go to … |
| No good window | `circle-slash` | No good window |
| Not enough evidence | `circle-help` | Not enough evidence |
| Data unavailable | `cloud-off` | Data unavailable |

### Trust: line pattern, not colour

| Evidence | UI badge | Map |
|---|---|---|
| High | solid outline, "High" | solid outline |
| Medium | dashed outline, "Medium" | dashed outline |
| Low | dotted outline, "Low · model" | dotted outline |
| Unavailable | grey hatching, "No reliable reading" | grey hatching, never an air colour |

### Fog: one cool grey-blue scale, separate from air

Five steps from Clear to Very dense fog (bands in [EXPERIENCE.md](EXPERIENCE.md) §3), from transparent to an opaque grey-blue (`#9fb3c8` at increasing strength). Always paired with the word and the `cloud-fog` icon. Fog never tints an AQI badge.

### Everything else: keep Aura's

Ink, muted, panel, line, accent, radius (`14px`), shadow and the `data-lighting` light/dark switch all stay as they are in `app/globals.css`. Dark mode follows the system setting; winter mornings are dark, so check every component in both modes.

**Type:** Geist Sans (already loaded). Three sizes are enough:
- Recommendation sentence: 22px, semibold
- Body: 15px
- Labels and evidence: 13px

Numbers use tabular figures. Minimum touch target: 44 × 44 px.

## 3. Components

New components go in `components/plan/`; shared pieces stay in `components/ui/`.

| Component | Shows | Notes |
|---|---|---|
| `AnswerCard` | Decision word + icon, place, time, air now → air then, fog, evidence, what it means for you | Pinned to the bottom of the full-screen map |
| `Chips` | Walk / Run / Play and 30 min / 1 hr / 2 hr | The only inputs; remembered |
| `WhySheet` | Hour strip, the other two options, the evidence | Opens from "Why?" |
| `OptionRow` | One alternative option with its reason ("no place clearly better") | Two of these in `WhySheet` |
| `HourStrip` | Hourly cells until 9 pm: air row (colour + value) above a fog row; the chosen window outlined | Selecting an hour updates the map |
| `AqiBadge` | Category colour + word + value | Reuse `components/ui/Aqi.tsx` |
| `TrustBadge` | Evidence pattern + word, e.g. "High · 0.8 km · 20 min ago" | Opens `WhySheet` |
| `FogChip` | Fog icon + label + "forecast" | |
| `Evidence` | Stations used, distances, reading times, model and its grid size, sources and attribution | Inside `WhySheet`; one tap from any `TrustBadge` |
| `StateMessage` | No good window / Not enough evidence / Data unavailable, each with what we *can* say | Never a blank screen |

Aura's dashboard pieces (KPI cards, layer menu, scenario timeline, search) are not used in the prototype.

**Watch:** the same words, icons and AQI colours, through Aura's `AQIStyle.swift`. Decision words and copy come from the `/v1/plan` response, not from Swift, so the phone and the watch say exactly the same thing.

## 4. Writing rules

All user-facing sentences live in `lib/plan/copy.ts`, never inline in components, so they can be reviewed in one place and translated to Hindi.

- **Speak to the person:** "your walk", "you'll breathe in less".
- **Sentence first, number second:** "Wait until 2 pm. About 40% less PM2.5 during your walk."
- **Name the basis:** "(forecast)", "(station 0.8 km away)", "(model, ~45 km grid)".
- **Times:** India time, 12-hour, "2:00 pm". Distances in km to one decimal.
- **Never:** "safe", "healthy", "clean air"; cigarette equivalents; advice not attributed to CPCB or official guidance.
- **When unsure, say what we know:** "We can't compare these parks: the nearest station is 7 km away. Across Delhi, the air usually improves after noon today (forecast)."

## 5. Accessibility

- Every colour is paired with a word, icon or pattern (air, decisions, trust, fog).
- Text contrast at least 4.5:1 on all panels in both modes. Check the Satisfactory and Moderate badges, which use dark text.
- The full journey works without the map: the map is `aria-hidden`, and everything it shows is in the card and `WhySheet`.
- Respect `prefers-reduced-motion`: no camera flights or animated transitions.
- Usable with a keyboard and a screen reader. The recommendation sentence is the first heading.
