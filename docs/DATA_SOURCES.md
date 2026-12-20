# ClearAir Data Sources

**Pilot:** Delhi, India  
**Data rule:** Every value shown to a user must keep its source, location, observation/forecast time, and measured-versus-modelled status.

The [data credits](../README.md#data-and-credits) cover the full provider list and attribution. The [snapshot builder](../lib/live-data/snapshot.ts) passes OpenAQ readings first to [station matching](../lib/live-data/fusion.ts). Within 400 metres, a matching CPCB record can add gas sub-indices without counting the same station twice. A failed feed can leave gaps.

## Source inventory

| Source | ClearAir use | Type | Key caveat |
|---|---|---|---|
| [CPCB Real-time AQI resource on data.gov.in](https://www.data.gov.in/resource/real-time-air-quality-index-various-locations) | Additional station readings and metadata for Delhi | Government observations, published hourly | CPCB notes that live field-instrument values can contain abnormal readings or instrument errors. Run quality checks and keep source timestamps. |
| [OpenAQ API v3](https://docs.openaq.org/api) | Reference station readings, preferred when monitors overlap | Aggregated station/sensor observations | OpenAQ warns that “latest” is the last value in a series and may not be the last value ingested. Coverage is not complete; show provider and sensor identity. |
| [Open-Meteo Air Quality API](https://open-meteo.com/en/docs/air-quality-api) | Hourly particulate forecasts for destination/time-window comparisons | Atmospheric-model forecast | Forecasts are not measurements. Keep model/provider and forecast issue time; do not present grid output as park-level sensor data. |
| [Open-Meteo Weather Forecast API](https://open-meteo.com/en/docs) | Hourly visibility, humidity, weather code, and wind for winter fog context | Weather-model forecast | Visibility is a modelled viewing-distance estimate and can be affected by low clouds, humidity, and aerosols. It is not a fog sensor at the park. |
| [OpenStreetMap](https://www.openstreetmap.org/copyright) | Real park, garden, playground, road, and optional building geometry for the 3D scene | Community-maintained geographic database | Completeness, access status, and opening hours vary. Display required attribution and honor ODbL when redistributing derived data. |
| [DUSIB shelter reports](https://www.delhishelterboard.in/occupancy-report/) | Capacity and dated occupancy, refreshed daily | Administrative report | Some entries lack coordinates. A bed count cannot confirm present availability. |
| [Amazon Location](../lib/plan/route.ts) | Road routes | Estimated journey | A straight line can replace unavailable routing. Metro legs are estimates. |
| Browser geolocation | Optional starting point for “near me” | User device location | Ask permission, allow manual location selection, and do not retain raw location history. |

CPCB’s resource describes field data as live and hourly and warns that abnormal values can result from episodes or instrument errors. OpenAQ’s latest-data documentation says latest is the last measurement in the series, not necessarily the most recently ingested record. [CPCB resource](https://www.data.gov.in/resource/real-time-air-quality-index-various-locations), [OpenAQ latest resource](https://docs.openaq.org/resources/latest)

Open-Meteo exposes hourly air-quality forecasts and weather visibility, humidity, and weather-code variables. The weather API defines visibility in metres and weather code as a model value. [Air Quality API](https://open-meteo.com/en/docs/air-quality-api), [Weather Forecast API](https://open-meteo.com/en/docs)

## Provider handling

### CPCB / data.gov.in — supplementary station feed

- Obtain an API key through the official data.gov.in API workflow and keep it on the server.
- Query only the Delhi stations needed for the pilot and respect the API’s published limits.
- Retain station name/id, coordinates, pollutant, value, unit, reported timestamp, fetch timestamp, and raw quality flags where available.
- Apply validation for missing, non-numeric, sentinel, and physically implausible values. Keep rejected values out of the recommendation calculation and log the rejection reason without leaking secrets.
- Show the station and its distance to the selected destination; never label a distant station value as a direct on-site reading.
- Treat reported AQI and individual pollutant concentrations as distinct fields. If ClearAir derives an AQI, document the standard and calculation separately.

### OpenAQ — reference station feed

- Use API v3 only; the v1 and v2 endpoints are retired.
- Request an API key and keep it in server-side secret storage.
- Preserve OpenAQ location/sensor identifiers and the supplied measurement time and coordinates.
- Use it only when the source, pollutant, units, and measurement time can be compared meaningfully with CPCB.
- Observe OpenAQ’s rate limits, attribution requirement, and Terms of Use. Do not poll continuously from the browser. [OpenAQ API overview](https://docs.openaq.org/about/about), [rate limits](https://docs.openaq.org/using-the-api/rate-limits)

### Open-Meteo — model forecast and visibility

- Request particulate forecasts for each destination or a small set of model grid points covering the pilot.
- Use hourly visibility, relative humidity and weather codes for the fog forecast. The current weather request also includes wind.
- Keep the retrieval time separate from the hour the forecast describes. The weather adapter uses retrieval time for `issuedAt` when the model run time is unavailable.
- Label outputs “Model forecast” and show that the model grid can represent a wider area than an individual park.
- For the first release, show visibility in metres and a plain-language weather/fog condition from model fields. Do not infer measured fog or use humidity alone to claim fog.
- Confirm the current API usage terms and attribution text before launch; use a commercial plan if the project’s use exceeds the free service terms.

### OpenStreetMap — destination geography

- The [street builder](../scripts/geo/build-streets.py) and [place builder](../scripts/geo/build-discovery.py) process dated extracts into district packs and a nearby place catalogue.
- Do not use the public Overpass API at runtime. Public Overpass instances are shared community services; for the event, fetch once, cache, and keep the query bounded. For longer-term updates, use an appropriate provider or regional extract.
- Display “© OpenStreetMap contributors” near the map and link it to the OSM copyright/license page.
- Record the extraction date and tags used. An OSM feature is not proof of public access, opening hours, or current condition.
- Avoid hotlinking the OSM standard tile service as a production map tile provider; use the ClearAir 3D rendering and a tile/data provider whose usage terms fit the project. [OSM copyright and license](https://www.openstreetmap.org/copyright), [Overpass shared-instance guidance](https://wiki.openstreetmap.org/wiki/OSM_Server_Side_Script)

## Freshness and provenance policy

Use configurable defaults and validate them against the actual API cadence:

- **Fresh observation:** age up to 90 minutes.
- **Aging observation:** older than 90 minutes and up to 3 hours.
- **Stale observation:** older than 3 hours; it may be shown as history but must not be called current.
- **Forecast:** show the model, forecast hour and available timing information.
- **Derived reading:** identify the source measurements and method used. Do not imply it was measured at the destination.
- **Unavailable:** no usable current reading or forecast.

The initial evidence band is High for a fresh station reading within 2 km, Medium for an observation within 5 km and 3 hours, and Low for model-only, stale, or farther measurements. The band is a transparent product heuristic, not a statistical confidence interval.

## Data storage

DynamoDB keeps seven days of compact air history. Archived air snapshots expire after 30 days in S3. Each normalized record should include:

- provider and provider record/station id
- latitude/longitude and station/destination relation
- value, pollutant/metric, and unit
- source-observed timestamp or forecast valid time
- fetched timestamp and forecast issue time
- quality/status flag and provenance type
- any transformation/version used for a derived value

Do not store precise user location history. Keep notification subscriptions separately from public environmental data and support revocation.
