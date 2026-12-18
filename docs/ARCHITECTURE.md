# ClearAir Architecture

**Status:** Superseded for the prototype. ClearAir now reuses Aura's Next.js app and AWS CDK backend (`cloud/`) instead of Vite and Amplify; see [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md). The data-handling principles below still apply.  
**Pilot:** Delhi, India  
**Decision:** Responsive web-first product with a separate ClearAir implementation

## Design principles

- Build a new ClearAir product. Aura is a read-only technical and visual reference; ClearAir does not import Aura application code, data stores, cloud resources, or deployment settings.
- Keep one city pilot and one end-to-end decision journey working before expanding the map or feature set.
- Separate measured station readings from spatial model forecasts.
- Make confidence, freshness, and source visible wherever the user sees a recommendation.
- Use AWS-managed hosting, data, scheduling, and compute. Keep provider calls off the browser.

## Proposed stack

- **Frontend:** TypeScript, React with Vite, responsive PWA shell, Three.js with React Three Fiber for the 3D view.
- **AWS full-stack app:** Current AWS Amplify Gen 3 for managed hosting, PostgreSQL database, sign-in capability if needed later, and its REST data API. The initial public experience does not require account creation.
- **Scheduled pipeline:** AWS Lambda invoked by Amazon EventBridge Scheduler. Use AWS SAM or CloudFormation for this scheduled function and its IAM role.
- **Notification delivery:** Web Push from a server-side Lambda using a VAPID key pair. Store only the browser subscription needed to deliver and revoke the notification.
- **Operations:** CloudWatch logs and alarms for ingestion failures and stale snapshots.

Amplify Gen 3 is selected because AWS currently recommends it for new web applications; the frontend and backend deploy together, and the managed backend provides PostgreSQL and a data API. Its data API uses PostgreSQL row-level security, and server-side signed requests must remain in server code. AWS documents scheduled jobs as Lambda functions invoked by EventBridge Scheduler. [Amplify backend](https://docs.aws.amazon.com/amplify/latest/userguide/deploy-backend.html), [Amplify Data API](https://docs.aws.amazon.com/amplify/latest/userguide/backend-data-api.html), [scheduled Lambda functions](https://docs.aws.amazon.com/lambda/latest/dg/with-eventbridge-scheduler.html)

## System view

~~~text
CPCB / data.gov.in ─────────────┐
OpenAQ v3 (optional) ───────────┼──▶ Scheduled Lambda
Open-Meteo air-quality forecast ┤       ├── validate and normalize source records
Open-Meteo weather forecast ────┘       ├── calculate station distance/freshness
                                         ├── produce hourly activity windows
                                         └── write snapshots through the Amplify Data API
                                                   │
                                                   ▼
                                       Amplify PostgreSQL + row policies
                                                   │
                    ┌──────────────────────────────┴──────────────────┐
                    ▼                                                 ▼
        React/Vite PWA + 3D map                         Notification subscriptions
        destination comparison                          ▲
        timeline, confidence labels                     │
                    │                                   │
                    └──────── browser opt-in ─▶ Web Push registration API
                                                        │
                                  Scheduled evaluation ──┴──▶ Web Push service
                                                                │
                                                   phone notification ─▶ paired watch
~~~

## Data flow

1. **Seed geography once per dataset refresh.** Fetch a bounded Delhi pilot-area extract of OpenStreetMap park, garden, and playground features. Keep the resulting GeoJSON and its extraction date/source details with the ClearAir project. Do not query a public Overpass instance on every page view.
2. **Collect source data on a schedule.** EventBridge Scheduler invokes the ingestion Lambda every 30 minutes. The function requests CPCB station data and Open-Meteo forecasts; OpenAQ v3 is an optional secondary source after the CPCB path is working.
3. **Normalize without losing provenance.** Store provider, station or model identifier, source timestamp, ingest timestamp, coordinates, pollutant units, quality flags, and source URL.
4. **Match readings to destinations.** Compute straight-line distance from each destination to stations using latitude/longitude. Use a measured reading only within the configured radius and freshness limit. Otherwise use a separately labelled model forecast or report unavailable.
5. **Build windows.** Generate hourly destination outlooks and duration-based windows from the same stored readings/forecast records shown in the UI.
6. **Read in the browser.** The PWA calls the Amplify Data API for read-only public datasets. PostgreSQL row-level security must grant only the needed public reads; all writes to environmental records are server-side.
7. **Notify opted-in devices.** The browser registers a Web Push subscription through a server endpoint. A scheduled server-side check sends only matching, deduplicated alerts, with cooldowns and unsubscribe support.

## Core data model

- **Destination:** stable id, name, kind, WGS84 point, optional polygon, source, source license, extraction date.
- **Station:** provider id, provider name, name, WGS84 point, city, station metadata.
- **Observation:** station id, pollutant/metric, value, unit, source-observed time, fetched time, quality flag.
- **ForecastPoint:** destination or model-grid id, hourly timestamp, pollutant forecast, visibility, humidity, weather code, provider/model, forecast issue time.
- **DestinationSnapshot:** destination id, generated time, chosen measured/modelled values, nearest station id/distance, freshness, evidence band.
- **NotificationSubscription:** opaque id, encrypted or otherwise protected push endpoint and keys, selected destination/area, threshold, enabled flag, created/last-used time. Do not store a user’s raw GPS history.

Keep a small rolling history sufficient for 24-hour comparisons and debugging; define retention in the database migrations and remove old rows. Avoid storing raw provider payloads unless a short debugging period is explicitly needed.

## 3D scene

- Use actual WGS84 locations as the source of truth for every destination and station marker.
- Convert lat/lon to a local scene coordinate system around the pilot center; use the same transform for the map, distances, station markers, and comparison selection.
- Render park polygons and a restrained set of streets/buildings from the bounded OSM extract. Keep an on-screen list for low-power devices or unavailable WebGL.
- Use visual layers to show measured station locations, modelled air-quality coverage, and visibility/fog forecast separately. Never let a fog shader imply an on-site sensor reading.
- Keep visible OpenStreetMap attribution and a linked data-sources panel.

## AWS boundaries and access

- The browser receives only the public client configuration and data explicitly permitted by row-level security. It never receives CPCB/OpenAQ secrets, AWS credentials, or the VAPID private key.
- The ingestion and notification Lambdas use separate least-privilege execution roles. The ingestion role can write environmental tables; the notification role can read evaluated snapshots and manage subscriptions.
- Browser notification registration/removal goes through a validated server endpoint with rate limits. Push endpoints and keys are bearer-like secrets; protect them at rest and allow revocation.
- Do not add sign-in until a cross-device preference or ownership feature requires it. If added, use owner-based policies for private records.
- The ClearAir app and scheduled job use separate preview and production configuration. The job’s permission to connect to the Amplify backend is scoped to the intended branch.

## Reliability and failure behavior

- Keep the last known snapshot but mark its age. Never update its timestamp when a provider request fails.
- If one source fails, show the remaining source and provenance. If all sources fail or data exceeds the freshness rules, show “Data unavailable” and do not recommend clean air.
- Retry provider requests with bounded timeouts and backoff; avoid a retry loop that can exceed provider quotas.
- Emit structured logs with city, provider, record counts, generated time, and failure category; never log credentials or push subscription keys.
- Alarm when no successful snapshot has been written for 90 minutes.

## Known limits

- Delhi is the only initial city. Park and station coverage may be uneven.
- Open-Meteo values are model outputs at grid resolution, not measurements at a park.
- OS-level notification forwarding to a watch depends on the paired device, focus/lock state, notification settings, and user permissions. ClearAir’s first release does not include a native watch application.
- Amplify Gen 3 and its backend services are not available in every AWS Region. Verify current support and account quota before provisioning; use ap-south-1 only if the required Gen 3 backend is available there. [AWS Amplify regions and endpoints](https://docs.aws.amazon.com/general/latest/gr/amplify.html)
