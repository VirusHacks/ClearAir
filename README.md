# ClearAir

ClearAir helps people decide **where and when** to spend time outdoors in winter, when pollution, fog, visibility and monitoring coverage vary from one nearby place to the next. It is the winter counterpart to Aura, and it starts from Aura's 3D cities, live air-quality pipeline, AWS backend and Apple Watch connection.

Product direction: [docs/PRODUCT_REQUIREMENTS.md](docs/PRODUCT_REQUIREMENTS.md) · [docs/IMPLEMENTATION_PLAN.md](docs/IMPLEMENTATION_PLAN.md) · [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) · [docs/DATA_SOURCES.md](docs/DATA_SOURCES.md) · [docs/AWS_SETUP.md](docs/AWS_SETUP.md)

**Continuing development?** Check [build progress](docs/PROGRESS.md), then open the [product roadmap](docs/PRODUCT_ROADMAP.md) and [Stage 6.5 prompt](prompt.md#stage-65) for the first session after the watch.

## What is in this repository

| Path | What it is |
|---|---|
| `app/` | Next.js routes: Delhi trip planner (`/` and `/app`), Delhi 3D map (`/map`), Mumbai 3D map (`/map/mumbai`) and API routes |
| `components/` | 3D world, dashboard, landing site, Mumbai map UI and live/watch panels |
| `lib/`, `types/`, `store/`, `data/` | AQI logic, geometry, live-data pipeline, city registry, state and city data |
| `public/geo/` | Prebuilt geography for Mumbai and the Delhi pilot area (built by `scripts/geo/`, one config per city in `scripts/geo/cities/`) |
| `cloud/` | AWS CDK backend: ingestion, data API, trips, alerts, routes, identity, realtime, web hosting |
| `infra/` | Earlier SAM data API (superseded by `cloud/`); `infra/web/build.sh` still packages the website |
| `watch/` | Apple Watch app, iPhone companion, shared Swift package and a local watch backend |
| `docs/` | ClearAir product docs, plus Aura's AWS integration, Mumbai and architecture references |
| `showcase/` | Aura screenshots, kept as reference until ClearAir has its own |

Internal names still use Aura's earlier working name, AEROSCOPE (`AeroscopeKit`, `AEROSCOPE_*` variables, `Aeroscope-*` stacks).

## Requirements

- Node.js 22 or newer, npm
- Xcode 26 or newer for the watch and iPhone apps
- AWS CLI and an AWS account for the backend (CDK is installed with `cloud/`)

## Run the web app

```bash
cp .env.example .env.local   # optional: add OpenAQ, data.gov.in and FIRMS keys
npm install
npm run dev
```

Open http://localhost:3000. Without keys the app runs on the keyless CAMS model, labelled as modelled.

## Checks

```bash
npm run lint && npm run typecheck && npm test   # web
(cd cloud && npm ci && npm run typecheck && npm test)
(cd watch/backend && npm test)
(cd watch/AeroscopeKit && swift test)
```

## Watch and iPhone apps

```bash
cd watch/backend && npm run dev   # http://localhost:8787: trips, alerts and routes in memory
```

Open `watch/AeroscopeWatch.xcodeproj` in Xcode, choose the `AeroscopeWatch` scheme and an Apple Watch simulator. Put your team ID, bundle prefix and API URL in `watch/Config/Local.xcconfig` (git-ignored). See [watch/README.md](watch/README.md).

## Backend

See [cloud/README.md](cloud/README.md) and [docs/aws-integration.md](docs/aws-integration.md).
