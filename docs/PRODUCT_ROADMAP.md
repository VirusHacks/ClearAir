# ClearAir · Know before you step out

**Planning handoff, 19 December 2026.** Stages 6.5–8 are complete; the winter safety stages (9–11) below come next. Stages 1–6, including the winter journey preview, are implemented locally. The work below is proposed. Start with [Stage 6.5 in prompt.md](../prompt.md#stage-65). Check [PROGRESS.md](PROGRESS.md) for later completions before picking a stage. Each stage is a separate session.

## The decision comes first

Within ten seconds of opening a saved trip, someone should be able to say how the air looks for their journey, what they could change and how current the evidence is. This is a usability target to measure with people. A first-time visitor should be able to plan the same journey without granting location access, signing in, owning a watch or learning 3D controls.

| Person | Question | First useful result |
|---|---|---|
| Commuter or student | Should I leave now or take the metro later? | Compare departure times and minutes in the open for the same endpoints. |
| Parent | What about the walk to school and outdoor PE? | Two clearly separated answers for travel and school hours. |
| Runner or someone doing errands | Is there a better hour for this walk? | A labelled hourly forecast with missing hours visible and a way to select a departure. |
| Delivery rider or visitor unfamiliar with Delhi | What changes if I have to leave now? | An actionable trip card, visibility warning and a readable list of places. No route expertise required. |
| Someone planning for a relative | Can I explain this without sending my location? | A previewable summary with time, evidence and no private endpoints. |

Prioritize the commuter and parent flows. Everyone uses the same evidence rules. No health profile, invented personal name, generic city score passed off as local data, or extra setup questionnaire.

## Stage 6.5 · Home and navigation

**First visit.** Open on a compact Delhi home screen. Show the pilot area, a plain question such as “Where are you heading?”, and one primary action, **Plan a trip**. Offer **Use my location** with a short privacy explanation and **Choose a starting point** with equal access. Ask the browser only after the user chooses location. If denied, timed out or outside coverage, keep the manual picker open and explain the next step. Keep existing places and the map usable while data loads.

**Returning visit.** Restore the saved manual trip, refresh its answer and lead with the destination and departure. If the origin was GPS, ask to use location again or choose manually. Preserve manual deep links and the existing school purpose. Do not show an old recommendation while refreshing a different trip.

Suggested reading order for a saved trip, using real response fields throughout:

```text
Delhi · {local day and time}                 Refresh
{destination} · {mode} · {departure in IST}     Edit
{trip headline or unavailable message}
{strongest action, optional second action}
{visibility forecast and any fog warning}
{station evidence and reading age}              Why?
Now     {next forecast hour}     {later forecast hour}
[Plan a trip / Edit trip]              Preview in 3D
Home             Explore             Trips        Me
```

- **Home** shows the brief, existing Office and School shortcuts, and a compact trip timeline from the current answer. Selecting an hour opens the existing comparison. No trip means no trip chart. A Walk shortcut can preselect walking without inventing a destination.
- **Explore** opens the existing Delhi map, stations and accessible place list. Make recenter and return to the trip obvious. Keep the richer historical dashboard outside this stage.
- **Trips** shows the current plan and saved places, with a useful empty state. A planned trip is never presented as a completed journey.
- **Me** explains local storage, offers data removal and opens watch pairing. No account wall. Every visible control has a working destination.
- Keep the answer and navigation usable before the map draws and when WebGL fails. Preserve the active trip across tabs, sheets, browser Back and exit from the journey. Return focus to the invoking control. Avoid duplicate map mounts or duplicate location prompts.

**Done when** a new visitor can choose both ends by keyboard with location denied, a returning visitor sees a refreshed manual trip, and a GPS visitor sees no persisted origin. At 390 × 844 the headline, primary action and evidence are readable without moving the camera. Show the loading, missing-data, offline and retry states. Confirm direct trip links on both existing entry points still work.

**Start in** `components/plan/Planner.tsx`, `AnswerCard.tsx`, `Sheet.tsx`, `usePlanner.ts`, `store/plan-store.ts` and `lib/plan/copy.ts`. The hook currently calls location automatically when the origin is missing. Change that behavior here. Reuse the current planner, watch sheet and trip API.

## Stage 6.6 · Find a place and compare a trip

1. Make From and To editable in one sheet. Search the local Delhi pilot catalogue first, including existing landmarks and in-bounds metro stations. Support aliases, keyboard selection, clear, no results, map pick and a visible coverage boundary. Disambiguate duplicate names. Explain that coverage is limited.
2. Add swap, edit departure, leave now, mode selection and reselecting the current location. Never let swap turn a GPS fix into a saved destination. Require a manual replacement if necessary. Recompute school purpose when the destination changes.
3. Keep existing Office and School saves through any storage migration. Add Home, custom labels, rename, remove, clear recent places and undo accidental removal. Keep recents to manually selected public places on this device. Never record free-form searches or GPS history.
4. Show the current plan next to one alternative. Let the user vary departure **or** mode, see total minutes, open minutes, trip air, visibility forecast and evidence, then apply or cancel. Use the same endpoints and real trip answers. Show approximate routing where applicable. An alternative request must never replace the active trip before Apply.
5. Keep the current answer usable when only the alternative fails. Cancel superseded requests, ignore late responses, handle midnight in India and preserve an explicit “no reliable reading” result.

**Done when** someone can find India Gate and Connaught Place without the map, save and reopen the trip, compare walking with metro, cancel with no changes, then apply an alternative and see the correct card and preview. Check an empty search, denied location, expired departure and a failed alternative. Inspect storage after swapping a GPS origin.

**Start in** `components/plan/usePlanner.ts`, `store/plan-store.ts`, `data/delhi-metro.json`, `lib/plan/types.ts`, `lib/plan/request.ts` and `app/api/trip/route.ts`. Keep the pilot search local. No new geocoding service is required.

## Stage 6.7 · What if I change my routine?

- Expand the two-option comparison into a time and mode view. Start with now and valid forecast hours for the selected trip. Let someone hold time fixed while changing mode, or hold mode fixed while changing time. Show the effect in minutes outdoors and AQI categories. Keep a separate visibility row.
- Use the existing leave-later and evidence rules in [EXPERIENCE.md](EXPERIENCE.md). Explain ties, gaps, and why a suggestion was withheld. Apply a choice to the planner. Avoid percentages derived from AQI, inferred cabin filtration, cigarette equivalents or claims about inhaled dose.
- Give Trips an optional seven-day summary of completed journeys. Use only durations and supported readings from actual sessions. Begin on the device that records them. The watch currently records trips, and pairing alone does not sync a history to the phone. If the phone has no completion source, show a useful empty state and keep plans separate.
- Show days covered, missing intervals, data basis and deletion. Keep summaries local and opt-in, without routes or coordinates. Only compute a time-weighted PM2.5 concentration when matching concentration samples and durations exist. Do not infer concentration from average AQI.

**Done when** applying a comparison updates the original trip, unreliable data produces no winner, and the weekly view handles no trips, partial coverage and deletion. A preview or a saved plan never adds to the totals.

## Stage 6.8 · Let people see what changes

Build on the existing winter street, follow and aerial views. Provide a natural view, an illustrative particle overlay and an air-quality overlay with a legend. Preserve camera position and progress while changing hours so a person can see the difference. Add a clear overview return, fullscreen exit, pause, replay and a short explanation of the current segment. Show the matching sample, trip-wide fallback or unknown explicitly.

Keep the low winter sun and depth haze. Drive pollution from PM2.5 and fog from forecast visibility independently. Label simulated mist and illustrative scenarios throughout. The local street path can differ from the planner's route. Never imply turn-by-turn navigation, street-by-street measurements or a more precise route recommendation.

**Done when** the same location and hour remain selected across views, mist changes no AQI, missing samples stay unknown, reduced motion starts paused, and a person can get the same trip decision with rendering disabled. Check the existing journey controls and performance before adding effects.

## Stage 6.9 · School, sharing and watch

- Show the journey and school-hours activity separately, including the applicable day in IST, school window, forecast basis and any limits of the guidance. Reuse the existing school rules and preserve the after-school rollover. Do not imply a live school closure or official order feed.
- Offer a share preview with a time-stamped summary, source, age, uncertainty and forecast labels. Exclude GPS, private place labels, coordinates, pairing details and trip URLs. Send only on an explicit share action. Provide copy and cancel fallbacks.
- Make pairing, replacing a manual plan, disconnecting, notification permission and reminder time easy to find. Explain that changing the phone plan requires pairing again. Keep local reminders optional and neutral when the answer expires. No family accounts, child tracking or remote push.

**Done when** a parent can distinguish the two answers, verify what will be shared and cancel. Confirm the same manual plan gives the same phone and watch advice, stale reminders contain no old advice, and disconnect removes the watch plan.

## Stage 7 · Live service and recorded mornings

Use the [existing deployment prompt](../prompt.md#stage-7-demo-proof-and-deploy). The earlier stages do not authorize AWS actions. Ask before each AWS action and wait for explicit approval. Verify routing, ingestion freshness, phone and watch configuration, recorded snapshot labels and failure recovery independently.

For local diagnosis, distinguish the web app, the configured trip API and the freshness of upstream stations. See `app/api/trip/route.ts` and `cloud/scripts/dev-server.ts`. A configured `AEROSCOPE_API_URL` selects the proxy. Without it the web route uses the local pipeline. A development fixture is synthetic even when the server is online. A reachable API can have no usable readings. Check the response basis and observation ages before claiming live coverage. Never print secrets or log trip URLs.

## Stage 8 · Finish and validate

- Review both colour schemes, narrow phones, desktop, zoom, keyboard, screen readers, reduced motion and touch targets. Make the trip answer independent of GPU support, and stop unnecessary rendering on hidden tabs. Measure on real phones where available.
- Review installability and offline behavior. Cache static assets only if appropriate. Never cache private trip queries or serve old advice as current. Give every network failure a recovery path.
- Audit loading, empty, permission denied, unsupported location, stale readings, slow network, reconnect and first launch after an upgrade. Confirm source attribution, privacy controls and watch parity. Record remaining device limitations.
- Run the walkthrough below with someone unfamiliar with the app. Record time to the first useful decision, where they hesitate and whether they can explain the evidence. Keep results anonymous and do not invent measurements.

**Done when** the main walkthrough and the missing-data walkthrough work on the target devices, the user can explain the decision without help, and remaining limitations are documented with evidence.

## Winter safety · Stages 9–11

Added 19 December 2026 after Stages 6.5–8 were completed. Design: [winter safety design](superpowers/specs/2026-12-19-winter-safety-design.md). The planner answers *air and fog on my trip*. These stages add **the cold**, for anyone outside, volunteers and passersby helping someone, homeless people with a phone, and watch wearers. Stage 7 (deploy) moves after Stage 11 so the whole product deploys once.

### Stage 9 · Live winter data (backend)

Daily DUSIB shelter occupancy, hourly cold forecast per district and point, warm public places from OpenStreetMap, district boundaries, and the endpoints `/v1/winter`, `/v1/winter/city` and `/v1/winter/shelters`, with matching Next.js routes. The trip answer gains a `cold` block.

**Done when** a request for a point in any Delhi district returns tonight's feels-like with its source and age, the nearest shelters with "beds used last night" and its date, and the helplines. When DUSIB is unreachable the last good data is served with its age, never blank and never presented as current. No caretaker phone numbers or coordinates appear in logs.

### Stage 10 · Watch cold check-in and alerts

Cold glance, cold minutes on trips with a "warm up nearby" nudge, and a check-in (Are you OK?, 60 seconds). It is triggered by no movement outdoors in the cold, a fall, or Send help. When it isn't answered, the backend sends SES email and SNS push to contacts who confirmed by email. The weekly summary adds cold minutes.

**Done when** the simulator shows:
- an unanswered check-in sends exactly one alert to a confirmed test contact through the local server
- I'm OK sends nothing
- an unconfirmed contact never receives anything
- the alert text makes no medical claim

The app also works when HealthKit or fall-detection permission is denied.

### Stage 11 · City map and winter screens (frontend)

Home leads with tonight's cold and two buttons, **Find a warm place near me** and **Help someone in the cold**. The all-Delhi district overview drills into district 3D packs streamed on demand. Shelter and warm-place popups offer Call, WhatsApp and Directions. Me → Emergency contacts. Hindi and English for the winter screens.

**Done when**:
- At 390 × 844 on a throttled connection, a first-time visitor reaches the nearest shelter's Call button in two taps, with or without location.
- The overview loads under 3 MB, and a district pack loads only when opened.
- Every winter screen works with WebGL disabled.
- Cold has no colour of its own.

## Walkthrough for a review or demo

1. Decline location. Choose India Gate to Connaught Place. Explain the first action and open Why to identify the reading source and age.
2. Compare leaving later and switching mode separately. Ask what changed and what stayed uncertain. Apply one option.
3. Enter the street preview, pause, change the hour, inspect the legend and return to the same trip.
4. Choose School. Explain the difference between the commute and outdoor activities. Preview the share text without sending it.
5. Pair a manual trip, check the watch glance and complete a watch trip. Confirm only completed sessions count.
6. Repeat with missing data. The person should be able to identify the gap, retry and still edit the trip. Use visibly labelled synthetic data for development or a dated recording for replay.

**Later ideas** include comparing nearby localities and exploring archived winter events. Revisit after reliable coverage and archive access exist. The original exclusions on street-level route ranking, new accounts and new cities still apply.
