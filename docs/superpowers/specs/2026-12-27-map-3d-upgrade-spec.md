# Map and 3D upgrade: build spec

**For:** the model building the base. **Status:** draft, waiting for the owner's approval.
**Companion:** [proposal and handoff](2026-12-27-map-3d-upgrade-proposal.md).

Paths are relative to the `clearair/` repo root. Read `AGENTS.md` first: this Next.js version differs from older ones.

## 1. Goal

Someone opening the Map tab for the first time should understand, within five seconds, where they are, how bad the air and cold are, and what to do next. The 3D should look like a believable scale model of Delhi in winter, with haze that follows the real readings.

**Not the goal:** photorealism, a new 3D engine, Google 3D tiles, new data features, or any change to Aura, the watch app, `/map` or `/map/mumbai`.

## 2. Two passes, one boundary

| Pass | Owns | Judged by |
|---|---|---|
| **Base** (you) | Structure, behaviour, data flow, pipelines, tests, performance limits | Commands and measurements in section 10 |
| **Finish** (Opus 5.6) | Colour, light, shader detail, model shapes, composition, motion feel | Looking at screenshots |

Rules for the base pass:

1. Every visual value lives in `components/world/district/look/`. Code elsewhere has no hex colours, light strengths or haze numbers for the parts you touch.
2. Pick plain, sensible starting values and move on. Don't spend time polishing the look.
3. Mark each place the finish pass should work with `// LOOK:` and one line on what it controls.
4. Don't change the exported types in section 4 after phase B2 without noting it in the handoff file.

## 3. What exists today

Measured on 27 December 2026 at 1440 × 900 and 390 × 844.

| Fact | Value | Where |
|---|---|---|
| Map controls on first view | 28 desktop, 26 phone | `components/plan/winter/DistrictView.tsx` |
| Map area covered by panels | 18% desktop, 42% phone | same |
| Drawing cost, opening view | 59 draw calls, about 210,000 triangles | `renderer.ts` dev counters on the canvas |
| Buildings with a mapped height | 10,017 of 295,857 (3.4%) | `public/geo/streets/*.bin` |

Problems to fix, with their causes:

- **No colour correction.** `renderer.ts` never sets `toneMapping`. Nearly every surface is `MeshLambertMaterial`, with no environment light or contact shadow.
- **Haze ignores air quality.** Nothing in `components/world/district/` receives PM2.5 or AQI. The smog specks in `winter.ts` are constant.
- **Fog hardly changes.** `setWeather` in `renderer.ts` clamps the far distance to at least 320 m, and to at most 450 m by day. So 100 m fog and 10 km visibility look almost the same.
- **Weak opening.** With `root` set, `DistrictView` starts at `streetFocus(pack)`, an ordinary junction, even though `gateFocus(pack)` exists for New Delhi.
- **Toy shapes.** `winter.ts` builds vehicles and people from `BoxGeometry`. `massing.ts` uses `DodecahedronGeometry` for tree crowns, ten random pastel walls and one window texture for every building.
- **Blurry ground.** `scene.ts` paints 800 m of ground onto one 2048 px canvas, about 39 cm per pixel.
- **Previews ignore conditions.** `StreetPreview.tsx` always passes `night = false` and no weather.
- **Possible bug.** Switching to night during a flight to a shelter left the camera over empty grass. Seen once. The scene is rebuilt with `restore(oldPose)` and the flight is lost. Reproduce it before fixing it.

## 4. Look folder and contracts

Create `components/world/district/look/`:

| File | Base provides | Finish pass changes |
|---|---|---|
| `types.ts` | The types below | Nothing |
| `conditions.ts` | Pure functions from readings to `Air`, with tests | Curve constants only |
| `palette.ts` | Named colours for walls, roofs, roads, ground, foliage, vehicles, clothing | All values |
| `rig.ts` | Sun or moon, sky fill, environment map, shadow settings | All values |
| `sky.ts` | A sky dome that replaces the CSS gradient behind the canvas | Shader and colours |
| `haze.ts` | One shared haze function added to every scene material | Shader |
| `materials.ts` | Factories: `facade`, `roof`, `ground`, `foliage`, `vehicle`, `person`, `fabric`, `lamp` | Shaders and settings |
| `post.ts` | Contact shadow and output steps, high quality only | Settings |
| `quality.ts` | `high`, `medium` and `low` settings | Nothing |

```ts
export type Air = {
  /** 0 to 1, from PM2.5. Null when there is no fresh nearby reading. */
  smog: number | null;
  /** 0 to 1, from forecast visibility. Null when there is no forecast. */
  fog: number | null;
};
export type Conditions = { night: boolean; air: Air; weather: WeatherKind };
export type Quality = "high" | "medium" | "low";
export type Look = {
  apply(c: Conditions): void;      // no scene rebuild
  resize(w: number, h: number): void;
  render(scene: Scene, camera: Camera): void;
  dispose(): void;
};
```

`SceneWeather` in `renderer.ts` gains `pm25: number | null`.

### Air rules

- PM2.5 comes from `pointAir(view.point, snapshot, now).pm25`. It is null without fresh nearby stations. Never fall back to the modelled estimate.
- Smog and fog stay separate. Smog is grey-brown and driven by PM2.5. Fog is white and driven by `cityVisibility`.
- Starting smog curve: `clamp((pm25 - 30) / 220, 0, 1) ** 0.8`. It must never decrease as PM2.5 rises.
- Starting fog curve: 0 at 5 km or more, 1 at 100 m or less, using the logarithm of visibility.
- In aerial view, the point the camera looks at must keep at least 45% of its contrast. Street view may close in further, but never below 60 m.
- No reading means neutral light haze, and the status says the reading is unavailable. The scene must not look smoggy or spotless.
- The smog is exaggerated on purpose: real PM2.5 haze is faint over 400 m. The View menu must say, in English and Hindi, "Haze is illustrative. It thickens as PM2.5 rises."

## 5. Map layout

Phone order, top to bottom:

```
[ Search Delhi                      mic ]
[ AQI 403, Severe  ]            [ View ]
[ Feels like 3°C   ]
                (scene)
                         © OpenStreetMap
 ----------------- handle --------------
  India Gate                New Delhi v
  Wear a jacket and pack a mask
  [ Find a shelter ]
 Start   Shelter   Trip   Map   Settings
```

On desktop (900 px and wider) the sheet becomes a 360 px panel on the left, below the search bar. Status and View sit at top right.

New components in `components/plan/winter/map/`: `MapBar.tsx`, `MapStatus.tsx`, `MapSheet.tsx`, `ViewMenu.tsx`. `DistrictView.tsx` keeps scene state and passes props. Aim for under 450 lines there (it is 806 now).

| Today | New home |
|---|---|
| Title, search | `MapBar` holds search. The place name moves to the sheet. |
| District switcher | Small button in the sheet header, same `root.openDistricts` |
| `Conditions` | `MapStatus`: AQI, category, feels like. Tap opens clothing, mask, visibility, station and its age. |
| `HoldButton` arrows, zoom, compass, rotate, reset, day or night, weather, wind, pause, hide controls | `ViewMenu` |
| Aerial and Street | First item in `ViewMenu` |
| Category tabs, place cards, Nearby | `MapSheet`, half-open and full |
| `ca-edge-hints` | Remove. Direction appears only for a chosen place. |
| `MapAsk` round button | Mic inside `MapBar`. The panel, voice flow and actions stay the same. |
| OpenStreetMap credit | Always visible, small, on a readable background. Map date moves to `ViewMenu`. |

### Behaviour

- **Sheet:** three heights: peek, half and full. It does not block the scene at peek or half. It works by drag, by tapping the handle and by keyboard. Full height traps focus and closes with Escape or Back.
- **Opening place:** a linked place or point first, then India Gate for New Delhi, then `streetFocus(pack)`. Don't ask for location on load.
- **Main button**, chosen by a pure, tested function:
  1. A place is selected: "See details".
  2. It is night, or `layersAdvice(feels)` is true: "Find a shelter", which opens the Shelter tab.
  3. Otherwise: "Explore nearby", which opens the sheet to half.
- **Labels in the scene:** at most three, only for the active category. In "Explore", show shelters first. The selected place always shows.
- **Missing readings:** say it once in `MapStatus`. Hide AQI and temperature on cards that have none. Never show "AQI –".
- **Test data:** keep the "Test data, not a real reading" label visible in `MapStatus`.
- **Accessibility:** 44 px targets, visible focus, text readable at 200% zoom, full Hindi, no movement for reduced-motion users. The movement buttons and Pause must stay available in `ViewMenu`, because some people can't drag.
- Keep these ids: `ca-street-search`, `ca-street-district`, `ca-street-back`, `ca-map-ask`, `ca-map-ask-panel`, `ca-motion`, `ca-street-shelters`.
- Every Ask ClearAir map action (`visit`, `goto`, `filter`, `camera`) must still work.

## 6. Scene work

### Light, sky and haze
- Turn on tone mapping. Use the same curve on every quality level so colours match.
- If `post.ts` uses `EffectComposer`, use a half-float target with multisampling and finish with `OutputPass`. `toneMapped: false` materials will then be tone mapped too, so check signs, lamps and beacons.
- Replace Lambert on buildings, ground and vehicles with the `materials.ts` factories.
- Changing air, weather or fog must not rebuild the scene. Day or night may rebuild it, but must resume a flight in progress.
- Moving vehicles and people get a cheap contact shadow, because the shadow map only updates on demand.

### Ground
- Keep the 800 m canvas for distance. Add detail within 120 m of the view centre, at 10 cm per pixel or finer, or draw kerbs and markings as geometry. No visible seam.

### Buildings
- `Blocks.building` keeps its seeded, repeatable layout: panning must never move or restyle a building.
- Provide at least four façade types: old residential, plotted housing, shopfront below housing, and office. Choose by district, road class and size. The finish pass draws the detail.
- Allow roof items (water tank, stair block, parapet) through one function so shapes can be replaced later.

### Models
- Pipeline: `scripts/blender/*.py`, run with `blender --background --python`, writes `.glb` files to `public/models/`. Same input, same output.
- Base models are simple shapes with correct size, pivot, forward direction and part names: car, bus, auto-rickshaw, e-rickshaw, two-wheeler, cart, four people, four trees, three shelter types.
- Each has a near and a far version. Load with `GLTFLoader` and draw with `InstancedMesh`, keeping `winterLife`'s public shape and its tests.
- Named parts: `paint`, `fixed`, `glass`, `lights`, `cloth`. Colour per instance comes from `palette.ts`.
- If a model fails to load, use the current box model. The map must never fail because of a model.
- Outside assets need a licence that allows commercial use. Record name, source, licence and date in `public/models/CREDITS.md`.

### Preview cards
- India Gate on Start becomes a still image: day or night, low or high smog, four files in WebP at 1200 × 720. Choose by Delhi time and PM2.5. With no reading, use low smog.
- A development-only page exports the India Gate scene as `.glb` with instances flattened. `scripts/blender/render-previews.py` lights and renders it.
- Shelter previews stay live, because there are too many places to render ahead. Pass them real night and air values.
- Move `delhiNight` out of `DistrictView.tsx` so both use it.

## 7. Building heights (separate phase)

- Source: Google Open Buildings 2.5D Temporal, latest year. It covers India at about 4 m effective detail. The Earth Engine catalogue lists CC BY 4.0 and ODbL; confirm the terms before shipping.
- **Needs the owner:** an Earth Engine account and permission to use it. Skip this phase until they agree.
- `scripts/geo/add-heights.py` reads the existing packs and fills only buildings with height 0. Use the median inside the footprint, limit to 3 to 100 m, and skip footprints under 40 m².
- Extend the building entry to `[height, path, source?]`: absent means unknown or mapped as today, `2` means estimated. Old packs must still load.
- Add the credit beside the OpenStreetMap one. In `ViewMenu`, say that some heights are estimated and some buildings are illustrative. That second note ships in B1, without waiting for this phase.

## 8. Limits

| Item | Limit |
|---|---|
| Phone map covered by panels at first view | 25% |
| Map controls at first view (scene labels and credit not counted) | 7 |
| Draw calls, opening view | 150 high, 90 low |
| Triangles, opening view | 600,000 high, 250,000 low |
| All models, compressed | 1.5 MB |
| All new textures | 1.5 MB |
| Each preview image | 150 KB |
| New JavaScript on the map route, compressed | 120 KB |
| Frame rate on a real mid-range Android | 30 a second (owner tests) |

`quality.ts` chooses a starting level from device hints, then steps down if frames stay slow. It never steps up during a visit. `low` has no post-processing.

## 9. Phases

Work on branch `feature/map-3d`, from `feature/ask-clearair` or from `main` once pull request 2 is merged. Make one commit per phase or smaller. Don't push, deploy or change AWS unless the owner asks.

**B0. Safety net**
- Add `cloud/node_modules/**` to the root Vitest excludes. Today 584 tests pass, but two test files inside a third-party package there fail to load. Lint and type check pass.
- Add `scripts/look/shots.mts`. It drives installed Chrome, saves the views below and writes `report.json` with control count, coverage, draw calls and triangles. Use a hardware graphics backend; software rendering is slow and looks different.
- Add development-only URL values for camera view, hour and quality. Ignore them in production, and test that.
- Views: phone and desktop, for India Gate aerial at `clean`, `poor`, `very-poor` and `very-poor-fog`; India Gate at night; street view on Benito Juarez Marg by day and night; a shelter at night; the Start preview; phone in Hindi.
- Save a "before" set.

**B1. Layout.** Section 5. Ships alone.
**B2. Look folder.** Section 4 and light, sky and haze from section 6. Move existing values in first, then add new behaviour.
**B3. Ground, buildings and models.** The rest of section 6, except previews.
**B4. Preview pipeline.** Four working India Gate images, even if plain.
**B5. Heights.** Only with the owner's go-ahead.

## 10. Base is done when

- [ ] `npm run lint`, `npm run typecheck` and `npm test` pass, and `bash infra/web/build.sh` packages the app.
- [ ] Unit tests cover the smog and fog curves (including null), main button choice, quality choice, model fallback, preview choice and production ignoring development URL values.
- [ ] `report.json` meets the control, coverage, draw call and triangle limits.
- [ ] Far contrast falls at each step from `clean` to `poor` to `very-poor`, by at least 10%. `very-poor-fog` is visibly whiter than `very-poor`.
- [ ] Panning 500 m and back shows the same buildings and trees.
- [ ] Switching to night during a flight still arrives at the chosen place.
- [ ] No console errors in any view. Blocking WebGL still gives the flat map.
- [ ] Every Ask ClearAir map action works, in English and Hindi.
- [ ] `docs/map-3d-handoff.md` exists, using the template in the proposal.

## 11. Never

- Never map where people sleep outdoors. Show only DUSIB shelters.
- Never make a medical claim or invent a reading.
- Never use an AQI colour as decoration. Those colours mean air quality only.
- Never remove the OpenStreetMap credit or the test-data label.
