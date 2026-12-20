# ClearAir 3D Scene

> Historical scene brief. Some proposed features and labels changed during development. See the [current city walkthrough](../README.md#explore-delhi-in-3d) and [release limits](RELEASE.md).

**Builds on:** Aura's real-geography renderer, now city-agnostic ([components/world/geo/](../components/world/geo/)), and its geography pipeline ([scripts/geo/](../scripts/geo/), one config per city)

The 3D map is the main screen. Its job is to make invisible air visible on **your** route, so the number on the card stops being easy to ignore. The advice itself is always on the card, so if the map fails to load the user still gets it.

## 1. What the map shows

| Layer | What it is | Source |
|---|---|---|
| Ground, roads, buildings | The Delhi pilot area from OpenStreetMap, quiet and desaturated so the air stands out | Geography pipeline for Delhi |
| Metro | Lines and stations | OSM, via the pipeline |
| Schools and offices | Lightly highlighted buildings | OSM tags |
| **Haze and particles** | Thickness and particle count follow the real PM2.5; the same AQI always looks the same | `/v1/trip` and the snapshot |
| **Fog** | A separate grey-blue layer following the visibility forecast | `/v1/trip` |
| **Your trip** | From pin, To pin and the route line, coloured by the air along it | `plan-store` |
| **Stations** | A pin for each station used, with its reading age | `/v1/trip` |

**Not included:** Mumbai's traffic, ferries, aircraft and landmarks, rain, wind arrows, fires, the minimap and the KPI overlays. They stay in the repo for Mumbai.

## 2. Honest visuals

- Haze density and particle count are a fixed function of PM2.5, defined once in `lib/design/tokens.ts`. No exaggeration for drama.
- Smog and fog are drawn differently: smog as a warm brown-grey haze with floating particles, fog as a cool white-grey veil without particles. A legend says which is which.
- The air is drawn per area, from stations kilometres apart. The "Why?" sheet says so: it is the area's air, not a measurement at your door.

## 3. The contrast slider

One slider under the map:
- **Now ↔ later today:** moves through the forecast hours; haze and fog change on your route.
- **Today ↔ a clean day:** the same view at AQI 50, so people can feel the difference.

## 4. Camera

- On a new trip: frame From, To and the route.
- Users can pan, zoom and tap a station.
- With `prefers-reduced-motion`, cut instead of flying (`setLookAt(..., smooth = false)` in `Controls.tsx`).

## 5. Code changes

1. **City-agnostic renderer.** Move `components/world/mumbai/` to `components/world/geo/` and pass the city config (bounds, origin, asset path) as a prop. Mumbai must render as before.
2. **Keep:** `Land.tsx` (sea off for Delhi), `Buildings.tsx`, `Networks.tsx` (roads and metro), `Markers.tsx`, `assets.ts`, `geo.ts`, `shaders.ts`, `Controls.tsx`.
3. **Add:**
   - `Smog.tsx`: haze volume and instanced particles from PM2.5.
   - `Fog.tsx`: the fog veil from visibility.
   - `Trip.tsx`: pins and the route line.
4. **State flows one way.** `store/plan-store.ts` holds the trip, the answer and the slider position; the scene only reads it.
5. **Colours and densities** come from `lib/design/tokens.ts`, shared with the UI.

## 6. Phones and battery

- Render on demand: `frameloop="demand"`, and `invalidate()` on change. Particles animate only while the map is visible and the user isn't in reduced-motion mode.
- The card renders first; the geography streams in behind it.
- Geography under 5 MB for the pilot area.
- Keep Aura's DPR cap, `PerformanceMonitor` and the "3D view unavailable" fallback.

## 7. Accessibility

- The canvas is `aria-hidden`; everything it shows is also on the card or in "Why?".
- No camera flights or particle motion with `prefers-reduced-motion`.
- OpenStreetMap attribution always visible.
