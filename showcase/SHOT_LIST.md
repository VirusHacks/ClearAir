# AEROSCOPE: Shot List

> Archived Aura reference. For the current ClearAir prototype, see the [Delhi walkthrough](../README.md#explore-delhi-in-3d) and [shared backend](../cloud/README.md).

Original demo: https://d1bqrm47ueimt7.cloudfront.net/
Capture spec: desktop, 1440x900 viewport at 2x device scale (2880x1800 PNG).
Order follows the user flow: the landing story first, then the simulation, then deeper features.

Out of scope:
- **AI/agentic or multilingual behaviour:** the app has none. It is English only and runs on a deterministic scenario model.
- **Signed-in Live watch link** (Cognito trip, live alerts, route compare in the dashboard): this needs an account, and no credentials were provided.

| # | Filename | Feature shown | Route / interactions | Why it's worth showing |
|---|----------|---------------|----------------------|------------------------|
| 01 | `01-landing-hero.png` | Landing hero with 3D diorama and cycling AQI readout | `/`, top of page | First impression: the product promise and visual identity in one frame |
| 02 | `02-neighbourhood-aqi-map.png` | "One city, thousands of experiences" stylised map of 17 zones | `/#overview`, "By neighbourhood" view | Explains the problem: one city-wide AQI hides very different local air |
| 03 | `03-cleaner-route-comparison.png` | Fastest vs cleaner route, with avg/peak AQI | `/#how-it-works`, "Choose differently" | The decision the product enables: lower exposure for a little more distance |
| 04 | `04-watch-alert-poor-air-ahead.png` | Scroll-driven journey, step 2: watch warns of poor air ahead | `/#technology`, journey step 2 | Shows the connected city, watch and backend story as a concrete trip |
| 05 | `05-simulation-city-overview.png` | Full 3D digital twin dashboard: KPIs, zone labels, timeline, zone table, legend | `/map`, default state | The core product at a glance |
| 06 | `06-zone-detail-anand-vihar.png` | Zone detail: AQI gauge, health advice, PM2.5/PM10, weather, sources, daily curve | `/map`, select Anand Vihar | Drill-down from city map to an actionable neighbourhood reading |
| 07 | `07-search-landmarks.png` | Search across zones and landmarks | `/map`, type "Gate" | Discoverability: find any place in the city by name |
| 08 | `08-landmark-india-gate.png` | Landmark close-up: 3D India Gate and its detail panel | Search result "India Gate", data panel collapsed | Shows the detail of the 3D model and per-landmark readings |
| 09 | `09-map-layers.png` | Map layers menu: heatmap, labels, sources, plumes, wind, traffic, boundaries | `/map`, Layers menu, all layers on | The layered pollution visualisation |
| 10 | `10-winter-stagnation-scenario.png` | Atmosphere preset switched to Winter Stagnation (city avg 247 to 410) | `/map`, Weather menu | Shows the transparent scenario model recomputing every reading |
| 11 | `11-night-evening-peak.png` | Night lighting at 21:00, evening pollution peak | `/map`, Lighting set to Night, timeline at 21:00 | The most cinematic view, plus the time-of-day dimension |
| 12 | `12-aqi-trends-heatmap.png` | Trends tab: zone-by-hour AQI heatmap and city-mean curve | `/map`, data panel, Trends tab | Analytical depth across the simulated day |

Considered and dropped: the alerts popover (it is translucent, so the panel behind it shows through) and the Sources table (a plain table, weaker than Trends).
