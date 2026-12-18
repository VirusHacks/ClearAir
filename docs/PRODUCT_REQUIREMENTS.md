# ClearAir Product Requirements

**Status** — Historical outdoor-activity brief. For current priorities follow [the product roadmap](PRODUCT_ROADMAP.md), [experience and evidence rules](EXPERIENCE.md) and [implementation plan](IMPLEMENTATION_PLAN.md). The park-first flow and phone push described below are outside the current stages.

**Pilot:** Delhi, India

## Product intent

ClearAir helps people decide where and when to spend time outdoors during winter, when pollution, fog, visibility, and monitoring coverage vary across nearby places.

The first user is someone planning an outdoor activity who needs a useful comparison, not another city-wide AQI number. The first release will focus on a student or campus sports organizer choosing a nearby park or ground and a suitable time window.

ClearAir answers:

1. Where is the air better near me?
2. When is the best available time to go outdoors?
3. How reliable is that recommendation?

ClearAir is the winter counterpart to Aura. It will prioritize one complete, reliable destination-and-time decision flow over broad city coverage.

## Goals

- Show a memorable, interactive 3D view of a real Delhi pilot area.
- Compare real parks, gardens, and playgrounds near a user-selected location.
- Show current air-quality data with the monitoring station, its distance, observation time, and source.
- Show hourly air-quality and weather forecasts, including visibility and fog-related conditions.
- Recommend available activity windows for a selected duration.
- Explain whether a recommendation relies on a nearby measurement, a distant measurement, or a model.
- Send opted-in phone notifications for changing conditions; allow supported phone operating systems to forward those notifications to a paired watch.
- Keep location private and make the experience usable on a phone.

## Primary journey

1. The user opens ClearAir and chooses “Use my location” or searches/selects an area. Location permission is optional.
2. ClearAir shows nearby destinations in a 3D map and comparison list.
3. The user selects an activity duration, initially 30, 60, or 90 minutes.
4. ClearAir compares the available hourly forecast windows and ranks destinations by the available air-quality outlook. Visibility and fog conditions remain visible as separate factors.
5. The user opens a destination to see the readings, nearest station, distance, observation time, source, forecast, and confidence label.
6. The user may opt in to a condition notification for the selected area.

## Functional requirements

### P0 — First release

- **Real locations:** Use WGS84 coordinates and real park, garden, and playground features for a bounded Delhi pilot area.
- **Interactive 3D city view:** Show the pilot area, real destinations, nearby monitoring stations, and air-quality/visibility layers. Users can select a destination from either the map or list.
- **Live air quality:** Ingest CPCB monitoring data. Keep pollutant values, station coordinates, provider, original observation time, and ingestion time.
- **Weather and hourly forecast:** Show hourly PM forecasts and weather-model visibility for at least the next 24 hours. Label all model outputs as forecasts or modelled values.
- **Station distance and freshness:** Show the nearest contributing station, its distance to the destination, and the age of its observation.
- **Data provenance:** Every displayed value is marked as observed, estimated/derived, modelled, stale, or unavailable as appropriate.
- **Activity windows:** Rank windows that fit the selected duration. Show the air-quality and visibility outlook for the full duration, not only the first hour.
- **Nearby comparison:** Compare at least three real destinations when the pilot-area data supports them.
- **Reliability:** Show a High, Medium, or Low evidence label and the reasons behind it. This is a descriptive evidence band, not a calibrated probability.
- **Notifications:** Ask before enabling phone notifications. A user can change the threshold or turn them off. A paired Apple Watch or Wear OS device may receive the phone notification through its OS notification bridge when its settings allow it.
- **Failure behavior:** If no sufficiently current data exists, show “No reliable reading available” and withhold a recommendation that would imply the destination is clean.

### Suggested initial evidence bands

These values are starting product rules and must be configurable after observing the actual feed:

- **High:** CPCB measurement within 2 km and no more than 90 minutes old.
- **Medium:** CPCB measurement within 5 km and no more than 3 hours old.
- **Low:** model-only estimate, a reading older than 3 hours, or a measured station more than 5 km away.
- **Unavailable:** no usable measurement or model value.

Always display distance and timestamp, even when the band is High. The band communicates evidence quality, not health safety.

### P1 — After the first release

- Expand the pilot area and destination catalog.
- Add optional OpenAQ corroboration where coverage and source metadata are useful.
- Add saved destinations and notification preferences across devices.
- Add separate native phone or smartwatch apps only if the web notification experience proves insufficient.
- Add forecast-vs-observation history to evaluate the window ranking.

## Recommendation behavior

- Show current CPCB station AQI and pollutant readings as reported by the source. Do not silently replace a station’s value with a model.
- For a destination without a nearby monitor, show the model forecast with an explicit model label and grid-resolution/source details.
- Choose activity windows by comparing hourly AQI forecasts across the full requested duration. Use visibility/fog as a separate displayed condition and a tie-breaker, not as an invented AQI pollutant.
- Describe the result as the “best available window” for the selected destinations and forecast data. Do not claim that a place or time is safe.
- If sources disagree or are too old, explain that evidence is mixed or unavailable rather than hiding the disagreement.

## Non-functional requirements

- Phone-first responsive layout; the map must have an accessible list alternative.
- Keep major interactions operable without a mouse and do not rely on color alone.
- Display times in Asia/Kolkata and retain UTC timestamps in stored records.
- Ask permission before reading precise location. Use coordinates in memory for nearby search and do not retain raw location history.
- Keep provider keys and push private keys on the server.
- Show source attribution and licensing information beside the map/data.
- Keep rendering and API payload sizes suitable for a mid-range phone.

## Out of scope for the first release

- Medical advice, diagnosis, or a guarantee that an outdoor activity is safe.
- Nationwide coverage, route planning, user accounts, social features, and a native watch app.
- Claims that park boundaries prove public access, opening hours, or current on-site conditions.
- Treating model values as station measurements or presenting a forecast as a live observation.
