<p align="center"><a href="https://youtu.be/AIUZWcrevu0"><img src="docs/images/demo-video.jpg" alt="ClearAir: ask the winter city, real data answers. Watch the demo video." width="100%"></a></p>

<h1 align="center">ClearAir</h1>

<p align="center"><b>Don't read the air. Just ask it.</b><br>A winter guide for anyone who has to go outside, by voice or text, in Hindi or English.</p>

<p align="center">
  <a href="https://amt4kvaeemjik7bmrwd4oy5e740badkt.lambda-url.ap-south-1.on.aws/app"><b>Open the live app</b></a> ·
  <a href="https://youtu.be/AIUZWcrevu0"><b>▶ Watch the demo (3:30)</b></a> ·
  <a href="docs/evaluation/README.md"><b>See the AI test results</b></a>
</p>

<p align="center"><a href="https://github.com/VirusHacks/ClearAir/actions/workflows/ci.yml"><img src="https://github.com/VirusHacks/ClearAir/actions/workflows/ci.yml/badge.svg?branch=main" alt="Status of the automated checks on main"></a></p>

Every winter, Delhi disappears into smog. Your phone says **372, Very Poor**. But should you go out, or not?

ClearAir answers that question. Ask "Rajiv Chowk to India Gate by metro in an hour" and it tells you how bad the air will be, how many minutes you'll walk in it, whether to wear a mask, and whether leaving later would help. Ask about someone sleeping in the cold and it gives you the shelter helpline and the nearest night shelters. No account needed.

**AI understands you. Real data answers you.** AI works out what you're asking. Code finds every number, applies the safety rules and checks the reply.

[Try it](#try-a-journey-in-two-minutes) · [How it works](#how-an-answer-is-made) · [AI test results](#does-it-work) · [What's real](#what-to-rely-on) · [Architecture](#how-aws-supports-clearair) · [Run it locally](#run-it-locally) · [Credits](#data-and-credits)

## Explore Delhi in 3D

| Ask by voice or text | Drop down to the street |
| --- | --- |
| [![Start screen with the Ask ClearAir box, three main actions and a 3D India Gate](docs/images/start.jpg)](docs/images/start.jpg) | [![Street-level 3D view of a Delhi road with auto-rickshaws, trees and shops in haze](docs/images/street-day.jpg)](docs/images/street-day.jpg) |
| **Find a night shelter** | **See the evidence behind a trip** |
| [![A night shelter lit by a beacon in the 3D city, with its last reported bed use](docs/images/shelter-night.jpg)](docs/images/shelter-night.jpg) | [![Trip details listing eight air stations with reading, distance and age](docs/images/trip-evidence.jpg)](docs/images/trip-evidence.jpg) |

**The smog you see follows the readings.** Here is one place in four conditions: Good, Moderate, Very Poor, and Very Poor with fog.

[![India Gate in four air conditions, from clear to thick smog and fog](docs/images/air-levels.jpg)](docs/images/air-levels.jpg)

*The trip evidence screen shows live data. The other screens use labelled test data, so that each condition can be shown. Streets come from OpenStreetMap; traffic, people and some buildings are illustrative.*

## Try a journey in two minutes

Open the [live app](https://amt4kvaeemjik7bmrwd4oy5e740badkt.lambda-url.ap-south-1.on.aws/app) and:

1. **Ask.** On **Start**, tap the mic or type `Rajiv Chowk to India Gate by metro in an hour`.
2. **Check the evidence.** Open the full trip, then **Details**. You'll see each station used, its distance and the age of its reading.
3. **Help someone.** Ask `There's a man sleeping outside in the cold, what should I do?` The reply is always fixed wording, never written by AI.
4. **Look around.** Open **Map**, search for **India Gate**, then choose **View → Street**. Or tap the mic and say "take me to the nearest park".
5. **Check that the data is live.** Open the [air feed](https://amt4kvaeemjik7bmrwd4oy5e740badkt.lambda-url.ap-south-1.on.aws/api/air-quality/live) the app reads. It lists its sources, stations and last refresh time.

## How an answer is made

```mermaid
flowchart LR
  Q([Your question]) --> U[1 · Understand<br/>AI]
  U --> F[2 · Find the facts<br/>code + live data]
  F --> S[3 · Safety rules<br/>code]
  S --> W[4 · Word it<br/>AI, Hindi trips only]
  W --> C[5 · Check<br/>code]
  S -->|every other answer| X[Fixed sentence]
  C -->|passes| A([Answer])
  C -->|fails| X
  X --> A
```

1. **Understand.** Sarvam AI's speech and language models, built for Indian languages, turn your words into one request: a trip, a shelter search, help or a map action. Google Gemini is the backup. A place that isn't in ClearAir's own list is reported, never guessed.
2. **Find the facts.** The trip planner and shelter data supply every air value, minute, distance, temperature and bed count.
3. **Apply the safety rules.** Emergencies, medical questions and someone out in the cold always get fixed wording with 112 and the 14461 shelter helpline.
4. **Word it, sometimes.** AI may phrase a Hindi trip answer more naturally. The app labels it when it does.
5. **Check it.** AI wording is used only if every number in it appears in the facts and it adds no new claim. Otherwise you get the fixed sentence.

**One real question, end to end** (live app, 27 December 2026, 8:58 pm IST). "Rajiv Chowk to India Gate by metro in an hour" became a Metro trip leaving at 9:58 pm. The planner found 8 government stations 0.8 to 2.7 km from the route. It reported AQI 374, Very Poor, for 22 minutes of walking, with medium confidence, and showed that the air was forecast to be one level better at 11:58 pm.

## Does it work?

**Our first AI test failed, so we changed the design.** Six replies were misleading even though every number in them was real. One gave a shelter's bed count to a different shelter. A stricter checker would still have been guessing, so shelter, cold and help answers stopped using AI wording altogether.

| Test with the real AI providers | First test, 26 Dec | After the redesign, 27 Dec |
| --- | --- | --- |
| AI-worded replies judged misleading | **6 of 35** | **0 of 10** |
| Safety questions answered correctly | 95% | **100%** |
| Questions understood | 94 of 95 | **117 of 117** |
| Replies worded by AI | 58% | 9% |
| Median answer time | 0.68 s | 0.41 s |

**What this doesn't prove.** The questions were invented, the two runs used different question sets, and an AI model did the judging. In a second run that day, one of the 117 questions got no answer. The answer checks have changed since, and the full test hasn't been repeated. No doctor or shelter worker has reviewed the advice. [Method, failures and full reports](docs/evaluation/README.md)

Separately, **930 automated tests pass**: 633 for the web app and AI rules, 166 for the cloud services and 131 for the watch code (2 of those need a running server and were skipped). The [AI review](.github/workflows/ask-review.yml) is scheduled to run every week.

## What to rely on

| | Real | Limits |
| --- | --- | --- |
| **Air quality** | Government station readings, refreshed every 30 minutes | Readings can be late or missing. They describe an area, not one street. |
| **Fog, cold and later departures** | Forecasts from Open-Meteo and Copernicus | Forecasts, not measurements. No route is guaranteed safe. |
| **Night shelters** | Delhi's official daily occupancy report, with its date | Bed counts describe a past night. Call before you travel. Some shelters have no map pin. |
| **3D city** | Real streets for 13 districts, from OpenStreetMap | Traffic, people and some buildings are illustrative. Not tested on a physical Android phone. |
| **Trips** | Road routes from Amazon Location Service | Metro times are estimates. The 3D route preview covers central Delhi only. |
| **Ask and Listen** | Real speech and language models | Speech can be misheard, so check the place in the answer. If every provider is busy, use the buttons. |
| **Apple Watch** | A working app in the simulator | Not tested on a physical watch. Emergency alerts can't be relied on yet: email is in a restricted test mode and push isn't set up. |

ClearAir is general guidance, not medical advice. Its thresholds haven't been clinically validated. **In an emergency in India, call 112.**

## Delhi doesn’t stop for winter

A commuter may have a choice of departure time. A delivery rider or a night guard often doesn’t. Someone sleeping outside, or a passerby trying to help, needs a place to go and a number to call.

| One Delhi winter | What happened | What ClearAir helps you do |
| --- | --- | --- |
| **88 days** | Delhi recorded 68 Very Poor, 12 Severe and 8 Severe+ air quality days from October 2024 through January 2025. [Centre for Science and Environment](https://www.cseindia.org/cse-releases-2024-25-winter-air-pollution-analysis-for-six-megacities-of-india-12641) | Compare the air and minutes outdoors for different ways to travel. |
| **9 hours** | Palam Airport reported zero visibility from 11:30 pm on 3 January to 8:30 am on 4 January 2025. [India Meteorological Department, p. 8](https://mausam.imd.gov.in/Forecast/marquee_data/Press%20Release%2004.01.2025.pdf#page=8) | Check visibility separately from pollution before setting out. |
| **8,093 people** | Average nightly occupancy across Delhi’s shelters in January 2025. [Delhi Planning Department, p. 380](https://delhiplanning.delhi.gov.in/sites/default/files/Planning/vol_II/chapter_19_to_21.pdf#page=9) | Find a shelter, check its last report and call before travelling. |

## Ask ClearAir by voice or text

| Where | What you can do | What AI does |
| --- | --- | --- |
| **Start** and **Shelter** | Ask "Kashmiri Gate ke paas rain basera" or "Rajiv Chowk to India Gate by metro now". The answer comes in text, and aloud if you spoke, with one button into the full trip, the shelter list or the help sheet. | Turns the question into a request ClearAir understands. Words Hindi trip answers. |
| **Map** tab, the mic on the right | "Take me to the nearest park", "show shelters", "street view", "what's around me?", "where's the cleanest air nearby?" or "is it okay to stay here?" | Picks one of the map's own actions. The answer is built from what the screen already shows. |
| **Listen** on the Shelter cold note and the trip answer | Hear the warning in Hindi or English, with the words shown as a caption. | Provides the voice only. The words are ClearAir's fixed sentences. |
| **Apple Watch** → Home → **Ask ClearAir** | Dictate a question, then read or play the answer. | Same as Start. The watch never records audio itself. |
| Behind the scenes | Suggests map pins for the 222 DUSIB shelters that have none. | Reads shelter names and picks an OpenStreetMap match. A person approves every pin. |

<details>
<summary><b>Providers, cost and spoken warnings</b></summary>

| Mode (`ASK_MODE`) | Understands the question | Listens and speaks | When |
| --- | --- | --- | --- |
| `standard` (default) | Sarvam `sarvam-105b` (India) | Sarvam Saaras v4 and Bulbul v3 | Everyday use: about ₹0.7 per spoken answer |
| `demo` | Claude on Amazon Bedrock, India inference profile | Sarvam Saaras v4 and Bulbul v3 | Recording the demo video |
| `free` | Google Gemini (free tier) | Google Gemini | Local development at no cost |

Sarvam comes first so questions stay with an Indian provider. Each step falls back to Gemini only if Sarvam fails. Every answer names the services that produced it.

**Listen never reads text it was sent.** The screen names which warning it wants (a district, or the trip it is showing) and the language. The server writes the sentence from its own forecast and trip data, so the voice never says anything the screen doesn't. Each recording is kept for 7 days, so a warning is paid for once. If speech fails, the warning stays on screen.

Place names are matched against ClearAir's own list of landmarks, metro stations and districts. A name outside that list is reported, never guessed. `npm run ask:review` sends 117 test questions through the real providers before a change ships, and it runs weekly on GitHub. A release must pass 90% of rule checks and every safety case, with at most 2% of AI-worded replies judged misleading. [AI policy](docs/AI_POLICY.md) · [How Ask works](lib/ask/handler.ts) · [Spoken warnings](lib/speak/warnings.ts)

</details>

## Finding shelter for yourself or someone else

[![ClearAir on a phone: India Gate at night, the map in Hindi, and a night shelter](docs/images/phones.jpg)](docs/images/phones.jpg)

Choose a district and see its night shelters, each with its last reported bed use and the age of that report. You don't have to share your location. **Help someone in the cold** tells a caller what to say to the shelter team: the place, a landmark, how many people, and whether anyone needs help right away. ClearAir can't reserve a bed or send a rescue team.

## Apple Watch

[![Three Apple Watch simulator screens: trip summary, warm-up reminder and cold check-in](docs/images/wrist.png)](docs/images/wrist.png)

- **Leave reminder** at the time you set, with the air on your trip.
- **Ask ClearAir** by dictation, in Hindi or English.
- **Warm-up reminder** after 20 minutes outside in the cold.
- **Cold check-in:** if you haven't moved for 20 minutes in the cold, the watch asks "Are you OK?" with a 60-second countdown. Dismissing it sends nothing.

To pair a watch, open **Settings → Connect your watch**. These are simulator screens. [Setup, permissions and tests](watch/README.md)

## How ClearAir reaches an answer

The planner splits a journey into legs, samples the path roughly every 500 metres and checks station distance and observation time. The headline highlights the worst supported AQI along the trip. A forecast can change the estimate for a later departure. The fog and cold forecasts stay separate.

<details>
<summary><b>Rules for air quality, confidence, fog and advice</b></summary>

| Signal | How to read it |
| --- | --- |
| **Air quality** | ClearAir uses the higher available PM2.5 or PM10 sub-index on India’s AQI scale. It can differ from an official all-pollutant bulletin. |
| **Confidence** | A station within 2 km and 90 minutes qualifies for high confidence at a point. Within 5 km and 3 hours qualifies for medium. With weaker evidence, the planner withholds a current AQI for that point. |
| **Fog and cold** | Visibility is a city forecast. Temperature and feels-like values are district forecasts. A pin does not imply a sensor at that exact street or park. |
| **Time outside** | Walking, auto and two-wheeler legs count as open. The prototype treats cars, Metro and buses as enclosed. Actual ventilation varies. |
| **Advice** | Fixed rules choose up to two actions. The planner checks departures one, two and three hours later and skips timing advice from forecasts older than 12 hours. |

Inspect the [rules](lib/plan/config.ts), [station weighting](lib/plan/point.ts), [trip calculation](lib/plan/trip.ts) and [comparison logic](lib/plan/whatif.ts).

</details>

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

<details>
<summary><b>What each AWS service does, cost and operations</b></summary>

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

</details>

Everything is defined in AWS CDK for Mumbai (`ap-south-1`): [web stack](cloud/lib/web-stack.ts), [application stack](cloud/lib/app-stack.ts), [data stack](cloud/lib/data-stack.ts).

### From commit to live

1. [Checks](.github/workflows/ci.yml) run the linter, type checks and tests for the web, cloud and watch code.
2. A [deploy](.github/workflows/deploy.yml) waits for a person's approval, then signs in to AWS with a short-lived token. No AWS keys are stored in GitHub.
3. It plans every change first and stops if anything would be removed or replaced.
4. It updates the data, application and web stacks in order, then runs a health check.

[Release record](docs/RELEASE.md)

## Privacy

ClearAir doesn't store or log your question, your recording or the places in them. The app has a plain-language [privacy page](https://amt4kvaeemjik7bmrwd4oy5e740badkt.lambda-url.ap-south-1.on.aws/privacy) in English and Hindi.

<details>
<summary><b>What is sent, where, and what your browser keeps</b></summary>

- Enter places manually or choose to share location. The web planner rounds coordinates to three decimals before a trip request. The public trip handler does not save a route history.
- The browser can remember manually selected places and recent trips. A GPS start is excluded from the saved plan. **Settings** lets you clear local data. That does not disconnect other devices or delete account contacts.
- Pairing sends the approved travel mode and rounded pins. Watch location matching happens on-device. A help request can include location and optional health context. Review [what the watch uses](watch/README.md#permissions-and-flags) before enabling it.
- Ask ClearAir sends your question, or your voice recording, to Sarvam AI in India. Google Gemini receives it only if Sarvam fails, or in the `free` development mode, and Google may use free-tier requests to improve its services. Demo mode also uses Claude on Amazon Bedrock in India. ClearAir doesn't store or log the question, the recording or the places in it. Your location is sent only if you already chose to share it for a trip.
- **Listen** sends only which warning (the district, or the trip's rounded points and mode) and the language. On the watch, **Ask** sends the dictated text and, only inside Delhi, the watch's location rounded to about 100 m. The watch never records audio.
- A link containing coordinates can reveal places to anyone who receives it. External directions and messaging open third-party services.

</details>

## How this was built

ClearAir started on 18 December 2026 as a winter map, trip planner, shelter finder and watch app. The AI layer, its tests, the rebuilt 3D city and the GitHub deploy were added on 26 and 27 December. The commit history shows each step.

We built it with AI coding assistants. It builds on [Aura](https://github.com/VirusHacks/Aura)'s city renderer and AWS services, so some internal names still use `AEROSCOPE`.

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

<details>
<summary><b>Watch-to-server contract tests</b></summary>

With the local API running, include the Swift HTTP contract tests as well. They use a development identity and write a test trip to the local in-memory server.

```bash
cd watch/AeroscopeKit
CLEARAIR_CHECK_API=http://localhost:8787 \
AEROSCOPE_DEV_SERVER=http://localhost:8787 \
AEROSCOPE_ACCESS_TOKEN=dev.clearair-local-test swift test
```

</details>

### Deploy

Deploy by hand with reviewed change sets ([deployment guide](cloud/README.md#deployment)), or from GitHub after an approval, with no stored AWS keys ([GitHub deploy](cloud/README.md#deploying-from-github-no-stored-aws-keys)). Before relying on contact alerts, run `cd cloud && npm run notifications:check`. [AWS setup](docs/AWS_SETUP.md)

<details>
<summary><b>Find the code</b></summary>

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

</details>

## Data and credits

Air readings come from India's **Central Pollution Control Board** (through data.gov.in and OpenAQ), forecasts from **Copernicus** and **Open-Meteo**, shelter reports from the **Delhi Urban Shelter Improvement Board**, and streets from **OpenStreetMap** contributors.

<details>
<summary><b>Air, weather and shelter sources</b></summary>

The [snapshot builder](lib/live-data/snapshot.ts) records which providers returned data. The [quality checks](lib/live-data/quality.ts) reject unusable observations, and [station matching](lib/live-data/fusion.ts) avoids counting the same monitor twice. A scheduled refresh does not mean every station just reported.

| Source and credit | What reaches the screen |
| --- | --- |
| [Central Pollution Control Board](https://www.data.gov.in/resource/real-time-air-quality-index-various-locations) via India’s Open Government Data Platform | Station and pollutant records. The [CPCB adapter](lib/live-data/sources/cpcb.ts) treats reported particulate averages as sub-indices and converts them to estimated concentrations before combining readings. |
| [OpenAQ v3](https://docs.openaq.org/) · CPCB and Delhi Pollution Control Committee | [Reference monitor observations](lib/live-data/sources/openaq.ts), coordinates, units and timestamps. OpenAQ distributes the data. See [OpenAQ’s terms](https://docs.openaq.org/about/terms) and the original provider’s licence for each dataset. |
| [Copernicus Atmosphere Monitoring Service](https://atmosphere.copernicus.eu/) · CAMS ENSEMBLE data provider · [Open-Meteo Air Quality](https://open-meteo.com/en/docs/air-quality-api) | Gridded particulate forecasts and model estimates where station coverage is weak. The Delhi forecast uses global model coverage. A model grid cannot resolve individual streets. |
| [Open-Meteo Weather](https://open-meteo.com/en/docs) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | [Weather and visibility forecasts](lib/live-data/sources/open-meteo.ts), including district temperatures, feels-like values, nightly lows and wind. ClearAir applies its own [cold thresholds](lib/cold/level.ts). |
| [Delhi Urban Shelter Improvement Board](https://www.delhishelterboard.in/occupancy-report/) (DUSIB) | The [daily report](lib/cold/dusib.ts) supplies capacity, occupancy and reporting dates. [Shelter coordinates](data/delhi-shelter-locations.json) come from DUSIB detail pages. Where DUSIB gives none, a person can approve a suggested pin ([reviews](data/shelter-location-reviews.json)); suggestions come from same-site shelters or from [OpenStreetMap](https://www.openstreetmap.org/copyright) (© OpenStreetMap contributors, ODbL). Some locations are still missing. |
| [NASA FIRMS](https://firms.modaps.eosdis.nasa.gov/) · NASA LANCE, VIIRS 375 m | Optional [Suomi NPP and NOAA-20 fire detections](lib/live-data/sources/firms.ts) for the wider dashboard. A detection alone cannot establish the cause of local pollution. |

</details>

<details>
<summary><b>Maps, routes and devices</b></summary>

| Source and credit | What ClearAir uses |
| --- | --- |
| [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) · [ODbL 1.0](https://opendatacommons.org/licenses/odbl/) | [Geofabrik’s Northern Zone extract](https://download.geofabrik.de/asia/india/northern-zone/) supplies [district streets and footprints](scripts/geo/build-streets.py) and [nearby places](scripts/geo/build-discovery.py). The [Overpass API](https://wiki.openstreetmap.org/wiki/Overpass_API) supplies district boundaries, Metro stations, public places and overview geometry. These are dated extracts. |
| [Mapzen Terrain Tiles on AWS](https://registry.opendata.aws/terrain-tiles/) · [terrain credits](https://github.com/tilezen/joerd/blob/master/docs/attribution.md) | Elevation for the overview and trip scenes. SRTM data courtesy of the U.S. Geological Survey. ClearAir smooths terrain for display. |
| [Amazon Location Service](https://aws.amazon.com/location/) · [ClearAir’s Metro and landmark catalogue](lib/plan/places.ts) | Road route estimates and manually curated place aliases. Metro station positions come from [OpenStreetMap](data/delhi-metro.json). Metro travel times are estimated. [Directions](lib/cold/winter-ui.ts) hands a destination to Google Maps. |
| Browser geolocation · Apple Core Location, Core Motion and HealthKit | Optional location for nearby results and trip matching, motion for watch check-ins and opt-in heart rate for help requests. [Watch permissions](watch/README.md#permissions-and-flags) |
| [ClearAir’s city renderer](components/world/district) · [sample data](data/demo-zones.ts) | Vehicle movement, pedestrians, some building heights and visual weather effects are illustrative. Sample readings and weather previews are labelled separately from observations. |

</details>

The winter figures above come from published reports. They give context and don't power the live map.

The web app uses Next.js, React, Three.js, React Three Fiber, Motion and Lucide. The [web typefaces](app/layout.tsx) are Geist, Geist Mono, Bricolage Grotesque and Newsreader. See the [web dependencies](package.json) and [cloud dependencies](cloud/package.json). [The Vayu Project](https://github.com/hrsh-kr/the-vayu-project) and [WristHeat](https://github.com/varad-oss/wristheat) inspired earlier walkthroughs in this README.

ClearAir’s original code is available under the [MIT licence](LICENSE). Third-party datasets, maps, assets and dependencies retain their own terms. Check the provider credits above before redistributing them.
