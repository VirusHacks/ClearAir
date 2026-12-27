# ClearAir on AWS

The active backend lives in `cloud/`. Start with the [architecture](../docs/ARCHITECTURE.md) and [release status](../docs/RELEASE.md). The standalone SAM API under `infra/` is optional.

## How a request moves through the backend

```text
Web app / iPhone / Apple Watch
    → API Gateway HTTP API
    → Cognito identity check for protected routes
    → Lambda handler
    → domain logic + DynamoDB
    → response and domain event
```

The main application pieces are:

- `functions/app/` — HTTP routes and request handling
- `functions/domain/` — trip state, AQI evaluation, alerts and route scoring
- `functions/repo/` — DynamoDB and in-memory repositories
- `functions/services/` — EventBridge, push and realtime integrations
- `lib/data-stack.ts` — Cognito and persistent application tables
- `lib/app-stack.ts` — HTTP API, Lambda functions, events, routing and monitoring

## AWS services in this layer

### Identity and API access

Amazon Cognito provides separate clients for the web dashboard, iPhone companion and watch pairing flow. API Gateway exposes the HTTP API and uses the Cognito identity in the request.

### Application data

Lambda functions read and write DynamoDB tables for trips, alerts, users, idempotency and watch pairing. Tables use on-demand billing, encryption, point-in-time recovery where appropriate and retention policies designed to protect user data during redeployments.

### Route recommendations

The route service can call Amazon Location Service for route candidates. ClearAir then scores those candidates against zone AQI values, estimated exposure and the user's travel mode.

### Events, notifications and realtime updates

Trip and alert changes are published to an EventBridge bus. Rules send those events to:

- A realtime publisher for AppSync Events user channels
- A notifier that sends push notifications through SNS when configured: APNs for the watch and iPhone, Firebase Cloud Messaging for compatible clients

Both event paths use retries and dead-letter queues so a temporary downstream failure does not silently lose an alert.

### Monitoring

CloudWatch receives Lambda logs, API metrics, custom application metrics and alarms. The stack also keeps separate dead-letter queues for realtime and notification failures.

### Notification readiness

`npm run notifications:check` (read-only, also run by `deploy:plan`) reports, for each channel, whether a person would actually be reached: the alarm email and whether its SNS subscription is confirmed; the SES sender for emergency-contact alerts, whether it is verified, and whether the account is out of the SES sandbox (in the sandbox, SES delivers only to verified addresses); and the push platform applications. It exits 1 when contact alerts aren't ready. Personal addresses stay in the git-ignored `cloud/.deploy.env` (`AEROSCOPE_ALARM_EMAIL`, `CLEARAIR_ALERT_FROM_EMAIL`).

### Push notifications

Push is optional. Without a platform application, devices register as `push-not-configured` and the apps show alerts while they are open.

**Android (Firebase Cloud Messaging):**

1. In the [Firebase console](https://console.firebase.google.com/), create a project and add an Android app with package `in.aura.app`. Download `google-services.json` into `mobile/` (it is git-ignored) and rebuild the app.
2. In Firebase, **Project settings → Service accounts → Generate new private key**. Keep the JSON file private.
3. Create the SNS platform application (FCM HTTP v1 uses the service-account JSON as the credential):

   ```bash
   aws sns create-platform-application --region ap-south-1 --name aura-android --platform GCM \
     --attributes PlatformCredential="$(cat firebase-service-account.json)"
   ```

4. Put the returned ARN in `cdk.json` → `stages.prod.fcmPlatformArn` and deploy. The settings function can then create device endpoints, and the notifier can publish to them.

**Apple (APNs):** the same, with `apnsPlatformArnSandbox` / `apnsPlatformArnProduction`.

## Local development

```bash
cd cloud
npm install
npm run typecheck
npm test
npm run dev
```

The local development server uses an in-memory repository and does not require an AWS account. This makes it possible to test the same trip, alert and route flows before deployment.

## Live air-quality pipeline

Readings are real-world data, not the scenario model, whenever a fresh snapshot exists:

```text
EventBridge rule (every 30 min)
  → AirIngest Lambda (functions/handlers/air-ingest.ts, logic in lib/live-data/)
      ├─ OpenAQ v3        CPCB / DPCC reference-grade stations (monitor=true), hourly PM2.5 / PM10
      ├─ data.gov.in      CPCB real-time AQI feed (secondary; de-duplicated against OpenAQ)
      ├─ Open-Meteo       CAMS air-quality model + weather (no key): fallback and 24 h forecast
      └─ NASA FIRMS       satellite fire detections (crop-residue burning upwind, landfill fires)
  → quality gates (Delhi bounds, ≤ 3 h old, fault sentinels dropped)
  → zone fusion (inverse-distance² over stations ≤ 6 km; else CAMS, labelled "modelled")
  → DynamoDB AirSnapshots (LATEST + compact 7-day history)  +  S3 archive (30-day lifecycle)
  → CloudWatch metrics + LiveDataStale alarm
```

`GET /v1/air/live` serves the latest snapshot and `GET /v1/air/history?hours=24` the recorded timeline. The public, trips, alerts and routes functions read it too, so watch alerts and cleaner-route scoring use the same live values (`simulated: false`, source `LIVE`). Snapshots older than 2 hours are ignored and the labelled scenario model takes over.

API keys are free and stored as SecureString parameters (CloudFormation cannot create these, so create them once per account):

```bash
aws ssm put-parameter --region ap-south-1 --name /clearair/prod/openaq-api-key      --type SecureString --value '<openaq key>'
aws ssm put-parameter --region ap-south-1 --name /clearair/prod/data-gov-in-api-key --type SecureString --value '<data.gov.in key>'
aws ssm put-parameter --region ap-south-1 --name /clearair/prod/firms-map-key       --type SecureString --value '<NASA FIRMS MAP_KEY>'
# After deploying, run one ingestion instead of waiting for the schedule:
aws lambda invoke --region ap-south-1 --function-name <AirIngestFunction output> /dev/stdout
```

A missing key only disables that source; the CAMS model still produces a labelled snapshot.

Ask ClearAir (`POST /v1/ask`, its own `AskApi` function) and spoken warnings (`POST /v1/speak`, same function, recordings cached in the private bucket under `speech/` for 7 days) read two more SecureStrings. The default `standard` mode puts Sarvam first and keeps Gemini as backup:

```bash
aws ssm put-parameter --region ap-south-1 --name /clearair/prod/gemini-api-key --type SecureString --value '<Gemini key>'
aws ssm put-parameter --region ap-south-1 --name /clearair/prod/sarvam-api-key --type SecureString --value '<Sarvam key>'
# Demo mode, for recording the demo video: Claude on Bedrock first, then Sarvam, then Gemini.
ASK_MODE=demo npm run deploy:plan    # then ASK_MODE=demo npm run deploy:execute
```

Demo mode needs Claude model access in Bedrock, which requires a valid payment method on the AWS account. The function may call only the configured model (`askBedrockModel`, default `in.anthropic.claude-haiku-5-5`). Deploy again without `ASK_MODE=demo` to return to the default.

Every provider call is charged to a per-provider budget (`lib/live-data/budget.ts`) held in DynamoDB and set below each provider's own limit (e.g. OpenAQ 45/min and 600/h against its 60/min and 2,000/h). When a budget is spent, or a provider answers 401/403/429, calls stop and the snapshot falls back to the remaining sources.

## Deployment

The production stack names start with `ClearAir-prod-` and the region is Mumbai (`ap-south-1`). The CDK entry point is `bin/clearair.ts`. Keep Aura's separate `Aeroscope-*` stacks unchanged.

- **Data** holds the Cognito user pool, on-demand DynamoDB tables and private S3 air archive.
- **App** exposes the API, schedules air and shelter refreshes, and runs routing, AppSync events and CloudWatch alarms.
- **Web** serves Next.js from a Lambda function URL. With `webCdn: false`, only the hashed `_next/static/` files are public in the separate web assets bucket. The Delhi packs come from the website origin. CloudFront is optional.

Before the first deployment, create the private `clearair-assets-<account>-ap-south-1` staging bucket, provision the three SecureString parameters listed above and configure the alarm recipient in the ignored `.deploy.env`. The staging bucket is separate from the public static assets. No CDK bootstrap is required.

Run these steps from the repository root. Planning uploads artifacts and creates CloudFormation change sets. Review the proposed actions before each execution. Check that no unexpected removals or replacements are proposed.

```bash
npm ci
cd cloud
npm ci
npm run deploy:plan
bash scripts/deploy.sh --execute Data

# Reuse the same checked bundle while creating the dependent stacks.
SKIP_WEB_BUILD=1 npm run deploy:plan
bash scripts/deploy.sh --execute App

SKIP_WEB_BUILD=1 npm run deploy:plan
bash scripts/deploy.sh --execute Web
```

For a first launch, set `context.stages.prod.webUrl` in `cdk.json` to the Web stack's `WebUrl` without a trailing slash. Replan and apply the App change set so CORS and generated links use the published origin. Confirm the SNS alarm subscription from the configured inbox. Check `/v1/health` at the API origin and verify the home page, district map, shelter reports and trip results on the website.

### Deploying from GitHub (no stored AWS keys)

`.github/workflows/deploy.yml` deploys on every push to `main` (or by hand from the Actions tab): it runs the checks, waits for approval in the `production` environment, plans, stops if a change set would remove or replace a resource, then applies Data → App → Web and checks `/v1/health`. GitHub signs in to AWS with OIDC, so no AWS keys are stored.

One-time setup:
1. `bash infra/github-deploy/setup.sh` with your own AWS sign-in. It creates `ClearAir-github-deploy`: GitHub's OIDC provider, a deploy role that only `VirusHacks/ClearAir` jobs in the `production` environment can use (change sets on `ClearAir-prod-*` stacks, bundle uploads, read-only checks), and the role CloudFormation applies changes with. It shows the change set and asks before applying.
2. In GitHub → Settings → Environments, create `production` with yourself as a required reviewer.
3. Add the Actions secrets `AWS_DEPLOY_ROLE_ARN` and `CLEARAIR_CFN_ROLE_ARN` (printed by the setup), plus `AEROSCOPE_ALARM_EMAIL` and, once verified in SES, `CLEARAIR_ALERT_FROM_EMAIL`.

For subsequent code changes run a fresh plan with the web build enabled. The build checks for duplicate public assets, local files and excessive uncompressed size before uploading. Only reuse an existing bundle when the code, account, region and asset prefix are unchanged.
