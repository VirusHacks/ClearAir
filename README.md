# ClearAir

**Ask in your own language, answered by real data.**

A winter guide for anyone who has to be outside. Ask by voice or text, in Hindi, English or a mix of both: is it okay to go, and where can I get warm? AI understands the question. ClearAir's live air, fog, cold and night-shelter data answers it, and code checks every number. Built and tested in Delhi.

**AI understands. Code decides. Real data answers.** Emergencies, health questions and someone out in the cold always get fixed wording, with 112 and the shelter helpline. Our first AI test found 6 misleading replies, so we changed the design; the latest run found none. [How we test it](docs/evaluation/README.md).

It’s 7 am in Delhi. The Metro ride is indoors. The walk to the station and the walk to work are both in the smog. Would leaving an hour later help? If you can’t wait, how long will you be outside?

ClearAir puts those decisions on one map. Start with a street, compare a trip or look for a night shelter. You can do all three without an account.

[Open the live app](https://amt4kvaeemjik7bmrwd4oy5e740badkt.lambda-url.ap-south-1.on.aws/app) · [How we test the AI](docs/evaluation/README.md) · [Watch the demo](https://youtu.be/EueQzez6e9s) · [Explore the city](#explore-delhi-in-3d) · [Ask by voice](#ask-clearair-by-voice-or-text) · [Try this version locally](#run-it-locally) · [Apple Watch](#apple-watch) · [AWS architecture](#how-aws-supports-clearair) · [Limits](#what-to-rely-on) · [Data and credits](#data-and-credits)

## Demo video

[![Watch the ClearAir demo on YouTube: the 3D map of Delhi, a winter trip, night shelters, the Apple Watch app and the AWS architecture](docs/images/demo-video.jpg)](https://youtu.be/EueQzez6e9s)

**[▶ Watch the demo on YouTube](https://youtu.be/EueQzez6e9s)** (4 min). It walks through Delhi's 3D map, a winter trip that compares walking time, air quality, fog and cold, night shelters in Hindi, the Apple Watch app and the AWS services behind them.

[![ClearAir in Delhi. The India Gate map, a Metro trip and nearby night shelters.](docs/images/clearair.png)](docs/images/clearair.png)

*Screenshots were captured locally. [Release notes](docs/RELEASE.md) describe the deployed version. Readings and shelter reports reflect the time of capture.*

## Delhi doesn’t stop for winter

A commuter may have a choice of departure time. A delivery rider or a night guard often doesn’t. Someone sleeping outside, or a passerby trying to help, needs a place to go and a number to call.

| One Delhi winter | What happened | What ClearAir helps you do |
| --- | --- | --- |
| **88 days** | Delhi recorded 68 Very Poor, 12 Severe and 8 Severe+ air quality days from October 2024 through January 2025. [Centre for Science and Environment](https://www.cseindia.org/cse-releases-2024-25-winter-air-pollution-analysis-for-six-megacities-of-india-12641) | Compare the air and minutes outdoors for different ways to travel. |
| **9 hours** | Palam Airport reported zero visibility from 11:30 pm on 3 January to 8:30 am on 4 January 2025. [India Meteorological Department, p. 8](https://mausam.imd.gov.in/Forecast/marquee_data/Press%20Release%2004.01.2025.pdf#page=8) | Check visibility separately from pollution before setting out. |
| **8,093 people** | Average nightly occupancy across Delhi’s shelters in January 2025. [Delhi Planning Department, p. 380](https://delhiplanning.delhi.gov.in/sites/default/files/Planning/vol_II/chapter_19_to_21.pdf#page=9) | Find a shelter, check its last report and call before travelling. |

## Explore Delhi in 3D

[Open the map](https://amt4kvaeemjik7bmrwd4oy5e740badkt.lambda-url.ap-south-1.on.aws/app) and follow the streets to India Gate. Select any image for a closer look.

| 01 · See the neighbourhood | 02 · Step down to the street |
| --- | --- |
| [![Aerial view of buildings, roads and nearby places around Benito Juarez Marg in New Delhi](docs/images/delhi-aerial.png)](docs/images/delhi-aerial.png) | [![Street view with buses, auto-rickshaws and pedestrians along a Delhi road](docs/images/delhi-street.png)](docs/images/delhi-street.png) |
| Tap a road to move. Drag to look around, then scroll or pinch to zoom. | Choose **Street** for a closer view. **Aerial** takes you back above the rooftops. |
| **03 · Find India Gate** | **04 · Look for a park** |
| [![New Delhi search panel with India Gate and India Gate Park in the results](docs/images/india-gate-search.png)](docs/images/india-gate-search.png) | [![India Gate and nearby lawns with park cards showing distances, air quality and temperature](docs/images/india-gate.png)](docs/images/india-gate.png) |
| In **New Delhi**, search for **India Gate** and choose the monument. | Choose **Parks** to see nearby green spaces. Select a card to explore a place. |

Distances and directions follow your view on the map. Traffic and pedestrians are simulated. Air readings and forecasts cover a wider area than a single street.

## Try a journey in two minutes

1. **Plan a trip.** Open **Trip**, choose **Connaught Place → India Gate** and select **Metro**. Check the walking time, air quality, visibility and how cold it feels. **Details** shows the evidence behind the answer.
2. **Change one thing.** Use **Compare options** to try another time or mode. Select **Preview**, move the time slider, then choose **Follow route**. Return to the forecast to compare the same hour.
3. **Find a warm place.** Open **Shelter** and choose a district manually or share your location. The most recent occupancy report can help you make a shortlist. Call to confirm a bed.

[![Six ClearAir screens. Top row shows a Metro trip, the forecast and a street preview. Bottom row shows district selection in Hindi, New Delhi shelter results and the help screen.](docs/images/guide.png)](docs/images/guide.png)

**Full-size screenshots** · [01 Trip](docs/images/trip.png) · [02 Forecast](docs/images/forecast.png) · [03 Route](docs/images/journey.png) · [04 Districts in Hindi](docs/images/shelter-hindi.png) · [05 Shelters](docs/images/shelters.png) · [06 Help](docs/images/help.png)

In this example the **22 minutes** are the walks at either end of the Metro ride. A rider can compare that time with another mode even when the AQI category stays the same. The route preview shows a later forecast, so its AQI can differ from the earlier readings.

## Finding shelter for yourself or someone else

The shelter list works without precise location. A district search starts from a representative point in that district. Results can include nearby districts. **Directions** opens an external map. **Shelter → Help someone in the cold** gives a caller the information to share with the shelter team.

In the [New Delhi example](docs/images/shelters.png), 11 of 50 beds were used on the night of 18 December. That tells you how busy the shelter was that night. Call ahead for current availability. ClearAir cannot reserve beds or dispatch a rescue team.

## Ask ClearAir by voice or text

Ask in Hindi, Hinglish or English, by voice or by typing. AI helps in five places. In each one, ClearAir's own data and rules decide the answer.

| Where | What you can do | What AI does |
| --- | --- | --- |
| **Start** and **Shelter** | Ask "Kashmiri Gate ke paas rain basera" or "Rajiv Chowk to India Gate by metro now". The answer comes in text, and aloud if you spoke, with one button into the full trip, the shelter list or the help sheet. | Turns the question into a request ClearAir understands. Words Hindi trip answers. |
| **Map** tab, the mic on the right | "Take me to the nearest park", "show shelters", "street view", "what's around me?", "where's the cleanest air nearby?" or "is it okay to stay here?" | Picks one of the map's own actions. The answer is built from what the screen already shows. |
| **Listen** on the Shelter cold note and the trip answer | Hear the warning in Hindi or English, with the words shown as a caption. | Provides the voice only. The words are ClearAir's fixed sentences. |
| **Apple Watch** → Home → **Ask ClearAir** | Dictate a question, then read or play the answer. | Same as Start. The watch never records audio itself. |
| Behind the scenes | Suggests map pins for the 222 DUSIB shelters that have none. | Reads shelter names and picks an OpenStreetMap match. A person approves every pin. |

**The data decides, not the AI.** The trip planner and the shelter data produce every AQI value, distance, bed count and temperature. ClearAir uses AI wording only when every number in it appears in that data, and only when it adds no claim the data doesn't make. Bed counts describe a past night, so "free", "available" or "safe" are refused unless the data itself says so. Otherwise ClearAir uses its fixed sentence; an answer worded by AI says so under the reply. Shelter, cold and help answers always use ClearAir's own English and Hindi sentences. Medical questions, emergencies and help for someone in the cold always get fixed wording with 112 and the 14461 helpline.

| Mode (`ASK_MODE`) | Understands the question | Listens and speaks | When |
| --- | --- | --- | --- |
| `standard` (default) | Sarvam `sarvam-105b` (India) | Sarvam Saaras v4 and Bulbul v3 | Everyday use: about ₹0.7 per spoken answer |
| `demo` | Claude on Amazon Bedrock, India inference profile | Sarvam Saaras v4 and Bulbul v3 | Recording the demo video |
| `free` | Google Gemini (free tier) | Google Gemini | Local development at no cost |

Sarvam comes first so questions stay with an Indian provider. Each step falls back to Gemini only if Sarvam fails. Every answer names the services that produced it.

**Listen never reads text it was sent.** The screen names which warning it wants (a district, or the trip it is showing) and the language. The server writes the sentence from its own forecast and trip data, so the voice never says anything the screen doesn't. Each recording is kept for 7 days, so a warning is paid for once. If speech fails, the warning stays on screen.

Place names are matched against ClearAir's own list of landmarks, metro stations and districts. A name outside that list is reported, never guessed. `npm run ask:review` sends 117 test questions through the real providers before a change ships, and it runs weekly on GitHub. A release must pass 90% of rule checks and every safety case, with at most 2% of AI-worded replies judged misleading. [AI policy](docs/AI_POLICY.md) · [How Ask works](lib/ask/handler.ts) · [Spoken warnings](lib/speak/warnings.ts)

> **Live since 27 December 2026** on the [published prototype](https://amt4kvaeemjik7bmrwd4oy5e740badkt.lambda-url.ap-south-1.on.aws/app). [Release record](docs/RELEASE.md#27-december-2026--ai-release)

## Apple Watch

Plan on the web, then open **Settings → Connect your watch**. Choose a manual start and destination, enter the code shown on your watch and approve the transfer. The iPhone companion explains setup. On the watch, set a departure reminder and start the trip when you leave. **Ask ClearAir** on the watch's Home page takes a dictated question in Hindi or English and answers in text and speech, without signing in.

[![Three Apple Watch simulator screens showing a trip summary, a nearby place to warm up and a timed check-in after stillness in the cold](docs/images/wrist.png)](docs/images/wrist.png)

[01 Trip summary](docs/images/watch-glance.png) · [02 Warm-up reminder](docs/images/watch-nudge.png) · [03 Cold check-in](docs/images/watch-checkin.png)

> **Simulator demonstration only.** The countdown illustrates a request to contact someone. The last recorded deployment had no verified emergency email sender or mobile push provider. Do not rely on ClearAir for emergency delivery.

The watch schedules departure reminders locally and can suggest a warm-up break after 20 minutes outside in the cold. During an active trip, it can match location to the nearest route sample on the device. The cold check-in uses a 60-second countdown after 20 minutes of detected stillness. Dismissing it sends nothing. Hardware accuracy, battery life and background delivery still need field testing. [Watch setup, permissions and test instructions](watch/README.md)

## How ClearAir reaches an answer

The planner splits a journey into legs, samples the path roughly every 500 metres and checks station distance and observation time. The headline highlights the worst supported AQI along the trip. A forecast can change the estimate for a later departure. The fog and cold forecasts stay separate.

| Signal | How to read it |
| --- | --- |
| **Air quality** | ClearAir uses the higher available PM2.5 or PM10 sub-index on India’s AQI scale. It can differ from an official all-pollutant bulletin. |
| **Confidence** | A station within 2 km and 90 minutes qualifies for high confidence at a point. Within 5 km and 3 hours qualifies for medium. With weaker evidence, the planner withholds a current AQI for that point. |
| **Fog and cold** | Visibility is a city forecast. Temperature and feels-like values are district forecasts. A pin does not imply a sensor at that exact street or park. |
| **Time outside** | Walking, auto and two-wheeler legs count as open. The prototype treats cars, Metro and buses as enclosed. Actual ventilation varies. |
| **Advice** | Fixed rules choose up to two actions. The planner checks departures one, two and three hours later and skips timing advice from forecasts older than 12 hours. |

The thresholds are prototype choices. They have not been clinically validated. No generative model decides the advice: [Ask ClearAir](#ask-clearair-by-voice-or-text) uses AI only to understand questions and word the planner's answer. Inspect the [rules](lib/plan/config.ts), [station weighting](lib/plan/point.ts), [trip calculation](lib/plan/trip.ts) and [comparison logic](lib/plan/whatif.ts).

## How AWS supports ClearAir

The web app and watch ask the same trip service for an answer. AWS runs the data refresh separately, so a commuter opening the app doesn’t have to wait for every weather station or shelter report to respond.

```mermaid
flowchart TD
  B[Web browser] --> W[Next.js on AWS Lambda]
  B --> S[Amazon S3 · static web assets]
  W --> G[Amazon API Gateway]
  A[Apple Watch] --> G
  G --> P[Public API Lambda]
  G --> U[Account and pairing Lambda]
  C[Amazon Cognito] -. authorizes protected routes .-> G
  U --> D[(DynamoDB · accounts and pairing)]
  P --> L[Amazon Location Service · road routes]
  P --> T[(DynamoDB · air and weather)]
  P --> R[(Private S3 · shelter report)]
  G --> K[Ask and Listen Lambda]
  K --> T
  K --> R
  K --> V[(Private S3 · saved recordings)]
  K --> M[Sarvam AI in India · Google Gemini as backup]
  K -.->|demo mode| Q[Amazon Bedrock · Claude]
  Z[AWS Systems Manager · encrypted keys] -.-> K
  E[Amazon EventBridge] -->|Every 30 minutes| I[Air and weather Lambda]
  E -->|Daily at 09:00 IST| H[Shelter Lambda]
  I --> T
  I --> X[(Private S3 · snapshot archive)]
  H --> R
```

*Arrows show requests, triggers and writes. Responses return to the caller. The shelter report, snapshot archive and saved recordings use different prefixes in the same private bucket.* [Architecture diagram prompt](docs/architecture/clearair-diagram-prompt.md)

| What the user needs | AWS services | How ClearAir uses them |
| --- | --- | --- |
| Open the city | **AWS Lambda** · **Amazon S3** | A [Function URL and Lambda Web Adapter](cloud/lib/web-stack.ts) serve Next.js. A separate S3 bucket serves hashed web assets. The browser draws the streets. CloudFront is disabled in the checked-in configuration. |
| Check a trip on web or Watch | **Amazon API Gateway** · **AWS Lambda** | The web server forwards trip requests to the same [public API](cloud/functions/app/public.ts) the watch calls. Both use the same trip rules. Rate limits protect the API. |
| Estimate a route | **Amazon Location Service** | The planner requests road geometry and travel time for supported modes. It labels [fallback paths and Metro estimates](lib/plan/route.ts) when precise routing is unavailable. |
| See recent conditions | **Amazon EventBridge** · **AWS Lambda** · **AWS Systems Manager Parameter Store** | A [scheduled function](cloud/functions/handlers/air-ingest.ts) reads encrypted provider keys and refreshes air and weather every 30 minutes. A [separate job](cloud/functions/handlers/shelter-ingest.ts) checks shelter reports daily at 09:00 IST. |
| Check when data was last updated | **Amazon DynamoDB** · **Amazon S3** | DynamoDB holds the latest air snapshot and compact history. A private S3 bucket holds the snapshot archive and the latest shelter report. Provider timestamps can predate a refresh. |
| Ask a question or hear a warning | **AWS Lambda** · **AWS Systems Manager Parameter Store** · **Amazon S3** · **Amazon Bedrock** | The [Ask function](cloud/functions/app/ask.ts) answers `/v1/ask` and `/v1/speak` from the same air and shelter data as the trip service, within 24 seconds. AI provider keys are encrypted parameters. Saved recordings expire after 7 days. Claude on Bedrock (India profile) is used only in demo mode. Separate throttles limit questions and warnings. |
| Connect a watch privately | **Amazon Cognito** · **Amazon DynamoDB** · **AWS IAM** | Public lookups need no account. Cognito protects pairing approval and contact management. DynamoDB stores pairing and account records. IAM limits each function’s access. |
| Keep account updates separate from public lookups | **Amazon EventBridge** · **Amazon SQS** · **AWS AppSync Events** | Signed-in trip and alert events go through queues to publishing and notification workers. Dead-letter queues retain failed work for investigation. |
| Request help after a check-in | **Amazon SES** · **Amazon SNS** | The [authenticated check-in handler](cloud/functions/app/safety.ts) has a separate email and optional mobile push path for confirmed contacts. **Delivery is unconfigured in the last recorded deployment.** Local watch reminders work independently. |
| Ship changes safely | **AWS CloudFormation** · **AWS IAM** · **GitHub Actions** | Every change is a [change set](cloud/scripts/deploy.sh) that is printed before it is applied. Plans that remove or replace a resource are flagged. [GitHub deploys](.github/workflows/deploy.yml) after an approval, signing in to AWS with OIDC, so no AWS keys are stored. |
| Detect service failures | **Amazon CloudWatch** · **Amazon SNS** | The [operations dashboard and alarms](cloud/lib/app-stack.ts) track data age, source failures, API latency, errors and queue health, and alert when questions go unanswered or go to the backup provider. Operators must confirm alarm subscriptions. `npm run notifications:check` reports whether alarm emails, contact alerts and push would actually reach a person. |

**Cost and operations.** Scheduled refreshes run even with no visitors. Traffic adds API requests, Lambda execution, storage reads, asset delivery and route calculations. On-demand DynamoDB billing, API throttling, seven-day air history and a 30-day snapshot archive help bound some costs. A spoken answer costs about ₹0.7 on Sarvam. A repeated warning is served from its saved recording. Logs, provider plans and routing still need monitoring. No per-user cost or availability target has been validated.

The AWS CDK application targets Mumbai (`ap-south-1`). Inspect the [web stack](cloud/lib/web-stack.ts), [application stack](cloud/lib/app-stack.ts), [data stack](cloud/lib/data-stack.ts) and [stage configuration](cloud/cdk.json). [Last recorded deployment and checks](docs/PROGRESS.md)

## What to rely on

| Available in this version | Boundary |
| --- | --- |
| Explore Delhi’s districts and nearby places | Street geometry comes from mapped data. Traffic, pedestrians, some buildings and weather effects are illustrative. Distances and directions relate to the map view. |
| Plan a trip | The planner covers Delhi and nearby metro stations; the 3D route preview and map picking cover central Delhi only. Metro legs and fallback routes are estimates. Use a navigation service for directions. |
| Check air, fog and cold | Measurements can be delayed or missing. A model estimate, a future forecast and a labelled sample have different meanings. No route is guaranteed safe. |
| Find a shelter in English or Hindi | The last reported occupancy can change. Some shelters lack map pins. |
| Ask a question by voice or text | AI can mishear a place or a question. Check the place named in the answer. When every provider is busy, Ask says it can't answer; use the buttons instead. Free mode depends on Google's free tier. |
| Hear a warning read aloud | The voice reads ClearAir's fixed sentences, and a missing forecast is read out as missing. Speech can be unavailable; the warning stays on screen. |
| Ask from the watch | Apple's dictation can mishear Hindi or Hinglish place names. Check the place in the answer. Tested in the simulator only. |
| Try Watch pairing and check-ins | Simulator coverage does not establish real-device reliability or successful emergency delivery. |

### Privacy

The app has a plain-language [privacy page](app/privacy/page.tsx) at `/privacy`, in English and Hindi. Update it whenever what is stored changes.

- Enter places manually or choose to share location. The web planner rounds coordinates to three decimals before a trip request. The public trip handler does not save a route history.
- The browser can remember manually selected places and recent trips. A GPS start is excluded from the saved plan. **Settings** lets you clear local data. That does not disconnect other devices or delete account contacts.
- Pairing sends the approved travel mode and rounded pins. Watch location matching happens on-device. A help request can include location and optional health context. Review [what the watch uses](watch/README.md#permissions-and-flags) before enabling it.
- Ask ClearAir sends your question, or your voice recording, to Sarvam AI in India. Google Gemini receives it only if Sarvam fails, or in the `free` development mode, and Google may use free-tier requests to improve its services. Demo mode also uses Claude on Amazon Bedrock in India. ClearAir doesn't store or log the question, the recording or the places in it. Your location is sent only if you already chose to share it for a trip.
- **Listen** sends only which warning (the district, or the trip's rounded points and mode) and the language. On the watch, **Ask** sends the dictated text and, only inside Delhi, the watch's location rounded to about 100 m. The watch never records audio.
- A link containing coordinates can reveal places to anyone who receives it. External directions and messaging open third-party services.

## Data and credits

The [snapshot builder](lib/live-data/snapshot.ts) records which providers returned data. The [quality checks](lib/live-data/quality.ts) reject unusable observations, and [station matching](lib/live-data/fusion.ts) avoids counting the same monitor twice. A scheduled refresh does not mean every station just reported.

### Air, weather and shelter reports

| Source and credit | What reaches the screen |
| --- | --- |
| [Central Pollution Control Board](https://www.data.gov.in/resource/real-time-air-quality-index-various-locations) via India’s Open Government Data Platform | Station and pollutant records. The [CPCB adapter](lib/live-data/sources/cpcb.ts) treats reported particulate averages as sub-indices and converts them to estimated concentrations before combining readings. |
| [OpenAQ v3](https://docs.openaq.org/) · CPCB and Delhi Pollution Control Committee | [Reference monitor observations](lib/live-data/sources/openaq.ts), coordinates, units and timestamps. OpenAQ distributes the data. See [OpenAQ’s terms](https://docs.openaq.org/about/terms) and the original provider’s licence for each dataset. |
| [Copernicus Atmosphere Monitoring Service](https://atmosphere.copernicus.eu/) · CAMS ENSEMBLE data provider · [Open-Meteo Air Quality](https://open-meteo.com/en/docs/air-quality-api) | Gridded particulate forecasts and model estimates where station coverage is weak. The Delhi forecast uses global model coverage. A model grid cannot resolve individual streets. |
| [Open-Meteo Weather](https://open-meteo.com/en/docs) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | [Weather and visibility forecasts](lib/live-data/sources/open-meteo.ts), including district temperatures, feels-like values, nightly lows and wind. ClearAir applies its own [cold thresholds](lib/cold/level.ts). |
| [Delhi Urban Shelter Improvement Board](https://www.delhishelterboard.in/occupancy-report/) (DUSIB) | The [daily report](lib/cold/dusib.ts) supplies capacity, occupancy and reporting dates. [Shelter coordinates](data/delhi-shelter-locations.json) come from DUSIB detail pages. Where DUSIB gives none, a person can approve a suggested pin ([reviews](data/shelter-location-reviews.json)); suggestions come from same-site shelters or from [OpenStreetMap](https://www.openstreetmap.org/copyright) (© OpenStreetMap contributors, ODbL). Some locations are still missing. |
| [NASA FIRMS](https://firms.modaps.eosdis.nasa.gov/) · NASA LANCE, VIIRS 375 m | Optional [Suomi NPP and NOAA-20 fire detections](lib/live-data/sources/firms.ts) for the wider dashboard. A detection alone cannot establish the cause of local pollution. |

### Maps, routes and devices

| Source and credit | What ClearAir uses |
| --- | --- |
| [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) · [ODbL 1.0](https://opendatacommons.org/licenses/odbl/) | [Geofabrik’s Northern Zone extract](https://download.geofabrik.de/asia/india/northern-zone/) supplies [district streets and footprints](scripts/geo/build-streets.py) and [nearby places](scripts/geo/build-discovery.py). The [Overpass API](https://wiki.openstreetmap.org/wiki/Overpass_API) supplies district boundaries, Metro stations, public places and overview geometry. These are dated extracts. |
| [Mapzen Terrain Tiles on AWS](https://registry.opendata.aws/terrain-tiles/) · [terrain credits](https://github.com/tilezen/joerd/blob/master/docs/attribution.md) | Elevation for the overview and trip scenes. SRTM data courtesy of the U.S. Geological Survey. ClearAir smooths terrain for display. |
| [Amazon Location Service](https://aws.amazon.com/location/) · [ClearAir’s Metro and landmark catalogue](lib/plan/places.ts) | Road route estimates and manually curated place aliases. Metro station positions come from [OpenStreetMap](data/delhi-metro.json). Metro travel times are estimated. [Directions](lib/cold/winter-ui.ts) hands a destination to Google Maps. |
| Browser geolocation · Apple Core Location, Core Motion and HealthKit | Optional location for nearby results and trip matching, motion for watch check-ins and opt-in heart rate for help requests. [Watch permissions](watch/README.md#permissions-and-flags) |
| [ClearAir’s city renderer](components/world/district) · [sample data](data/demo-zones.ts) | Vehicle movement, pedestrians, some building heights and visual weather effects are illustrative. Sample readings and weather previews are labelled separately from observations. |

The historical figures above cite the Centre for Science and Environment, India Meteorological Department and Delhi Planning Department. Those reports provide context for the project and do not power the live map.

### Project credits

ClearAir builds on Aura’s city renderer and AWS services. Some internal names still use `AEROSCOPE`. The web app uses Next.js, React, Three.js, React Three Fiber, Motion and Lucide. The [web typefaces](app/layout.tsx) are Geist, Geist Mono, Bricolage Grotesque and Newsreader. See the [web dependencies](package.json) and [cloud dependencies](cloud/package.json).

All screenshots show ClearAir’s web app or Apple Watch simulator. [The Vayu Project](https://github.com/hrsh-kr/the-vayu-project) inspired the six-screen collage and [WristHeat](https://github.com/varad-oss/wristheat) inspired the Watch walkthrough.

ClearAir’s original code is available under the [MIT licence](LICENSE). Third-party datasets, maps, assets and dependencies retain their own terms. Check the provider credits above before redistributing them.

## Run it locally

Use Node.js 22 or newer and npm. For the full local setup, start the API and website in separate terminals from the repository root. No AWS deployment is required.

**Terminal 1 · Shared development API**

```bash
cd cloud
npm ci
npm run dev
```

**Terminal 2 · Web app**

```bash
npm ci
AEROSCOPE_API_URL=http://localhost:8787 npm run dev
```

Open [the landing page](http://localhost:3000/) or [the Delhi map](http://localhost:3000/app). For a repeatable development example, try [the foggy walk](http://localhost:3000/app?from=28.613,77.229&to=28.632,77.219&fixture=very-poor-fog&mode=walk). The example uses labelled test data.

For the web app alone, omit `AEROSCOPE_API_URL` and use `npm run dev`. The server can fetch model data without station keys. For measurements, add `DATA_GOV_IN_API_KEY` or `OPENAQ_API_KEY` in a git-ignored `.env.local`. See [.env.example](.env.example). The local API uses in-memory accounts and a test outbox. Keep it private.

For **Ask** and **Listen**, add `SARVAM_API_KEY` (and `GEMINI_API_KEY` as the backup) to `.env.local`. With only a Gemini key, set `ASK_MODE=free`. `npm run shelters:suggest` refreshes the shelter pin suggestions. Review them at [localhost:3000/dev/shelters](http://localhost:3000/dev/shelters), which exists only in development, then commit `data/shelter-location-reviews.json`.

For Apple Watch, open `watch/AeroscopeWatch.xcodeproj` in Xcode 26 or newer and choose the `AeroscopeWatch` simulator scheme. [Detailed setup](watch/README.md#run-locally)

### Checks

```bash
npm run lint && npm run typecheck && npm test
npm run build -- --webpack
(cd cloud && npm run typecheck && npm test)
(cd watch/AeroscopeKit && swift test)
npm run ask:review   # optional: calls the real AI providers with the keys in .env.local
```

With the local API running, include the Swift HTTP contract tests as well. They use a development identity and write a test trip to the local in-memory server.

```bash
cd watch/AeroscopeKit
CLEARAIR_CHECK_API=http://localhost:8787 \
AEROSCOPE_DEV_SERVER=http://localhost:8787 \
AEROSCOPE_ACCESS_TOKEN=dev.clearair-local-test swift test
```

On 27 December 2026, the local checks passed **584 web tests, 166 cloud tests and 131 Swift tests** (2 live-server contract tests skipped). The production web bundle built for the deploy plan. The AI review understood all 116 answered questions, with every safety case correct; 1 of 117 went unanswered because both providers were busy at once. These checks do not verify emergency delivery or physical devices.

### Deploy

Deploy by hand with reviewed change sets ([deployment guide](cloud/README.md#deployment)), or from GitHub after an approval, with no stored AWS keys ([GitHub deploy](cloud/README.md#deploying-from-github-no-stored-aws-keys)). Before relying on contact alerts, run `cd cloud && npm run notifications:check`. [AWS setup](docs/AWS_SETUP.md)

### Find the code

| Path | Start here for |
| --- | --- |
| [app](app) · [components/landing](components/landing) · [components/plan](components/plan) | Landing page, map-first app, trip planner and shelter screens |
| [lib/plan](lib/plan) · [lib/cold](lib/cold) · [lib/live-data](lib/live-data) | Decision rules, winter guidance and provider ingestion |
| [lib/ask](lib/ask) · [lib/speak](lib/speak) · [scripts/ask-review.mts](scripts/ask-review.mts) | Ask ClearAir, spoken warnings and the offline AI review |
| [scripts/shelters](scripts/shelters) · [app/dev/shelters](app/dev/shelters) | Shelter pin suggestions and the review page |
| [components/world](components/world) · [public/geo](public/geo) · [scripts/geo](scripts/geo) | City rendering, prebuilt geography and build scripts |
| [cloud](cloud) · [infra/web](infra/web) | Active AWS CDK application and website packaging. The older SAM API is separate. |
| [.github/workflows](.github/workflows) · [infra/github-deploy](infra/github-deploy) | CI, the weekly AI review, the GitHub deploy and its AWS roles |
| [watch](watch) | watchOS app, iPhone companion and shared Swift package |
| [Documentation](docs/README.md) · [AI policy](docs/AI_POLICY.md) · [Usability review](docs/USABILITY.md) · [Release notes](docs/RELEASE.md) | Current guides, AI rules, walkthrough findings and deployment limits |
