# ClearAir Experience

**Status:** Product rules for the prototype ([IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md))

Opening `/app` starts on the Delhi map. A trip link opens the planner. Location is optional. See the [walkthrough](../README.md#explore-delhi-in-3d) for current controls and [release notes](RELEASE.md) for feature limits.

## The problem

In a Delhi winter, people still have to go out: to the office, to school, to the market. The air is measured, but nobody sees it, so most people ignore the number. ClearAir shows you the air on the trip you have to make, in 3D, and the one or two things that will make you breathe in less.

## Who it is for

| Person | Trip | What they need |
|---|---|---|
| Commuter | Home → office | How bad the trip is, mask or not, metro or auto, fog on the road |
| Parent | The school run | The same, for the kids; whether buses will be slow in fog |
| School | Assembly, PE | Outdoor activity: OK, shorten it, or move it indoors |
| Anyone | Market, errands, a walk | The same trip answer |

## Trip inputs and device memory

| Input | Default |
|---|---|
| From | Choose a place manually or request your location |
| To | Last destination; first time, tap the map or a saved place (Office, School) |
| How you travel | Metro; chips: Walk · Metro · Bus · Auto · Two-wheeler · Car |
| When | Now; optional "Leave at" |

A device fix is rounded to about 100 m before it leaves the phone and is never stored. Only manually selected pins may be remembered locally at three decimals, along with mode and departure preferences.

## Example trip summary

```text
Very Poor on your trip to Connaught Place     how bad
Mask on for the 12-min walk to the metro      action 1
Dense fog until 9 am: take care crossing      fog safety
Leave after 10:30? Air one level better       action 2 (only if useful)
3 stations on your route, read 20 min ago     how sure
[Metro ▾]  [Leave now ▾]              Why? ›
```

When the destination is a school: "Outdoor PE today: move indoors", the air over school hours, fog, and how sure.

## Rules (`lib/plan/`, starting values in `config.ts`)

**Air on the trip.** Route from Amazon Location (straight line if unavailable), sampled every 500 m. Each point takes its station-based value. The trip gets the worst value, the time-weighted average, and the **open minutes** (walk, auto, two-wheeler; metro, AC bus and car count as enclosed).

**Evidence.** High: a reference station within 2 km, read in the last 90 min. Medium: within 5 km and 3 h. Low covers model-only, older or farther readings. Low and unavailable evidence both withhold current advice and show “No reliable reading”. The card shows the weakest level on the route.

**Actions: at most two, strongest first.**
1. **N95 mask** for the open parts: trip worst is Poor (AQI 201+) and there are open minutes.
2. **Enclosed mode** (metro, AC bus): trip worst is Poor or worse, the mode is open, and a metro station is within 1 km of both ends.
3. **Leave later:** leaving 1–3 h later is at least one AQI category better in the forecast (issued within 12 h).

No street-by-street "cleaner routes": stations are kilometres apart and can't see differences between streets.

**Fog**, always separate and never part of AQI: visibility below 500 m → "Fog: take care on roads"; below 200 m → "Dense fog: take care crossing; buses may be slow". These are IMD's terms; check the exact limits before launch. All visibility values are forecasts.

**School activity** (school-hours AQI): up to 100 OK; 101–200 OK, keep hard exercise short for children with asthma; 201–300 hard exercise indoors; 301+ outdoor activity indoors. Delhi's GRAP orders override these when in force.

## Winter safety rules (Stages 9–11)

Design: [winter safety design](superpowers/specs/2026-12-19-winter-safety-design.md). Starting values go in `lib/cold/config.ts` as named constants with their source. Check them against IMD before launch.

**Cold, always separate from air and fog.** Cold never changes an AQI value or a fog level, and it has no colour of its own. It is shown with the number, a snowflake icon and words. Every value is labelled as a forecast, with its source (Open-Meteo) and age.

**Cold level** from the forecast overnight minimum and feels-like (apparent temperature), using IMD's absolute criteria: minimum 4 °C or below is a cold wave, 2 °C or below a severe cold wave. Feels-like at or below 10 °C on a trip gives "Wear layers; cover your head and hands". Without a forecast the level is "Unknown", never "Mild".

**Shelters.** Show DUSIB's name and type, the capacity, and "N of M beds used on the night of <date> (DUSIB)". Never "beds free now". Women's and family shelters are labelled. Say "Call 14461 before going". If the data is more than 36 hours old, say how old it is. Never show caretakers' or officials' personal phone numbers.

**Warm places** (24-hour hospitals, metro and railway stations, gurdwaras from OpenStreetMap): "Public place · check opening hours". They are never presented as a shelter.

**Help someone.** Call 14461, DUSIB WhatsApp, the Rain Basera app. Tell them the place, a landmark and how many people. We never photograph, store or map a person.

**Watch check-in.** Only during an active trip, only in the cold, and only after asking "Are you OK?" for 60 seconds. Alerts go only to contacts who confirmed by email. Alerts state facts (time, place, feels-like, no answer) and helplines, and never a medical claim. The wearer can dismiss the countdown. Contact delivery is unconfigured in the [recorded release](RELEASE.md).

**Tests that must exist (winter).** Missing cold data never gives "Mild". Cold never changes AQI or fog. "Beds used last night" always carries its date. An unconfirmed contact never receives an alert. "I'm OK" sends nothing.

## Words

- Help people breathe in less; never promise "safe", "healthy" or "clean air".
- Sentence first, number second; always name the basis ("forecast", "station 0.8 km away").
- No cigarette equivalents; no medical advice beyond quoting official guidance (CPCB, [AirNow's activity guide](https://www.airnow.gov/sites/default/files/2021-03/air-quality-guide_pm_2015_0.pdf)).
- All sentences live in `lib/plan/copy.ts`.

## Tests that must exist

- Stale or missing data never produces advice.
- Fog never changes an AQI value.
- No mask action for a fully enclosed trip; no mode switch without a metro station near both ends.
- No "leave later" from a forecast older than 12 h.
- The card's evidence level is the weakest on the route.
