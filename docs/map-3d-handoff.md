# Map 3D handoff

## Visual finish (Opus 5.6)

Done after the base, one commit per step. Where this section and the base notes below disagree, this section is current.

1. **Light and air.** Haze starts at the look target and thickens with depth, pools low, drifts, and shares its colour with the sky (`look/haze.ts`, `look/sky.ts`). Smog softens shadows. `look/occlusion.ts` adds contact shading on `high`. The mist sprites and smog specks are removed, with their `maxMist` and `maxSpecks` settings.
2. **Palette and ground.** Dusty colours, worn asphalt, paving joints, dry grass. Night lamps light the ground through an emissive map.
3. **Facades and roofs.** Balconies, AC units, shop signs, washing, stains, tanks and stair heads. Shop names are generic words, not real businesses.
4. **Models.** All 34 GLBs rebuilt with vertex colours. Detailed models are used only near the viewer (`Fleet.upgradeFromGlb`, `TREE_DETAIL_M`).
5. **India Gate.** New jointed-stone model and four new Start images. The day sun is now in the south-west; the old one was in the north-east.
6. **Layout.** Scene labels show a name only, India Gate's label sits above the arch, and the AQI category is translated in Hindi.

| Measure | Result | Limit |
|---|---|---|
| Controls | 7 | 7 |
| Phone coverage | 24.6-24.9% | 25% |
| Draw calls, high / low | up to 115 / 70 | 150 / 90 |
| Triangles, high / low | up to 534k / 242k | 600k / 250k |
| Models | 1.21 MB (278 KB gzipped) | 1.5 MB |
| Start images | 22-36 KB | 150 KB |
| Far contrast, clean / poor / very poor | 32.5 / 12.1 / 4.1 | falls 10% or more each step |
| Whiteness, smog / smog with fog | 0.56 / 0.82 | fog whiter |
| Contrast kept at India Gate, smog / with fog | 82% / 57% | 45% |

Screenshots are in `.look-shots/finish/`. The contrast strip in `shots.mts` moved to the right of India Gate, because its label now sits in the old strip; contrast figures from before and after that change do not compare.

**Still weak:** leaves look like flat shapes when a tree is very close in street view; distant facades repeat; street view after dark is dim away from lamps; the far trees in the smoggy Start images have faint edge outlines; the test-data label stays in English in Hindi view. Not tested on a real Android phone.

## Branch and last commit
- **Branch:** `feature/map-3d` (branched from `feature/ask-clearair` at `dbdcc71`)
- **Last commit:** see `git log -n 6 --oneline` (B0 through B4 + handoff commit)

## Phases done
- **B0 (Safety net):** Vitest excludes `cloud/node_modules/**`, dev-only URL overrides (`view`, `hour`, `quality`, `spot`, `lang`) ignored in production, `scripts/look/shots.mts` capturing 19 desktop/phone views on hardware ANGLE/Metal WebGL + `report.json`, and `.look-shots/before` baseline captured.
- **B1 (Map layout):** New components in `components/plan/winter/map/` (`MapBar.tsx`, `MapStatus.tsx`, `MapSheet.tsx`, `ViewMenu.tsx`, `SceneMarkers.tsx`, `StreetPicker.tsx`, `main-action.ts`, `useLiveWeather.ts`). Removed `ca-edge-hints`. Opening view focuses on India Gate for New Delhi. Always-visible `© OpenStreetMap` credit. `DistrictView.tsx` reduced from 806 lines to 457 lines.
- **B2 (Look folder, light, sky, haze):** Created `components/world/district/look/` (`types.ts`, `conditions.ts`, `palette.ts`, `rig.ts`, `sky.ts`, `haze.ts`, `materials.ts`, `post.ts`, `quality.ts`, `index.ts`). Enabled ACESFilmic tone mapping across all quality levels, procedural PMREM environment, 3D sky dome replacing CSS gradient, unified atmospheric smog + fog shader driven by live `pointAir(...).pm25` and `cityVisibility(...)` (no scene rebuild on air/weather/fog changes), ground contact shadows under moving vehicles & people, and preserved/resumed active camera flights across day/night rebuilds.
- **B3 (Ground, buildings, Blender models):** Added 240 m (2400×2400 px, 10 cm/pixel) radially feathered ground detail patch around view centre with zero seam. Added 4 deterministic Delhi facade archetypes (`oldResidential`, `plotted`, `shopfront`, `office`) and centralized `addRoofItems(...)`. Built deterministic Blender 5.3.0 pipeline in `scripts/blender/` generating 34 `.glb` files (17 models × near/far) in `public/models/` plus `public/models/CREDITS.md`. Loaded via `GLTFLoader` + `InstancedMesh` with automatic fallback to box models on any load failure.
- **B4 (Preview pipeline):** Created `/dev/export-india-gate` (dev-only), `scripts/blender/render-previews.py`, and `scripts/blender/export-india-gate.mts` to export the flattened India Gate scene and render 4 Cycles 1200×720 WebP previews in `public/previews/` (`india-gate-{day,night}-{low,high}.webp`, 17–29 KB each). Updated `StreetPreview.tsx` to serve the WebP preview on Start (chosen by Delhi time & PM2.5, defaulting to low smog when null) and live real-night/real-air WebGL scenes for shelters.
- **B5 (Building heights):** Skipped as instructed (requires owner approval and Google Earth Engine account).

## Section 10 results

| Item | Result | Evidence |
|---|---|---|
| `npm run lint`, `npm run typecheck`, `npm test`, `bash infra/web/build.sh` | **PASS** | ESLint 0 errors/warnings; `tsc --noEmit` 0 errors; Vitest 78/78 files, 614/614 tests passing; `bash infra/web/build.sh` succeeded (`Lambda app size 146.9 MiB`, `infra/web/.build/web.zip` 80 MB). |
| Unit tests cover smog/fog curves (incl. null), main button, quality choice, model fallback, preview choice, production ignoring dev URL values | **PASS** | `components/world/district/look/conditions.test.ts`, `components/plan/winter/map/main-action.test.ts`, `components/world/district/look/quality.test.ts`, `components/world/district/models.test.ts`, `components/plan/preview-choice.test.ts`, `components/world/district/dev-params.test.ts`, `components/world/district/massing.test.ts`. |
| `report.json` meets control, coverage, draw call, and triangle limits | **PASS** | Controls: 7 desktop, 7 phone (limit: 7). Phone coverage: 23.6–23.7% (limit: 25%); desktop: 5.9%. Opening India Gate view: high = 91–93 calls / 223,523–224,089 tris (limit: 150 / 600,000); low (`?quality=low`) = 68 calls / 67,364 tris (limit: 90 / 250,000). All 34 GLBs gzipped: 93 KB (limit: 1.5 MB). Previews: 17–29 KB each (limit: 150 KB). |
| Far contrast falls >= 10% at each step (`clean` -> `poor` -> `very-poor`); `very-poor-fog` visibly whiter than `very-poor` | **PASS** | Desktop India Gate unobstructed far band: `clean` 31.22 -> `poor` 9.31 (-70.2%) -> `very-poor` 2.46 (-73.6%). Whiteness: `very-poor` 0.6846 -> `very-poor-fog` 0.8614 (+0.1768 delta). |
| Panning 500 m and back shows the same buildings and trees | **PASS** | Building seeds, nearest road rank lookup, facade selection, and open-ground tree cells are all keyed in pack coordinates (invariant to focus). Verified by `Blocks pan repeatability` unit test in `components/world/district/massing.test.ts`. |
| Switching to night during a flight still arrives at the chosen place | **PASS** | `renderer.ts` `pose()` snapshots active `flight` (`to`, `remainingMs`, `destination`) and `restore()` resumes it. Verified live in Chrome: flying to `India Gate Park` and toggling Night mid-flight arrived with `isNight: true`, `title: "India Gate Park"`, `directionText: "India Gate Park · <25 m ahead"`, 0 console errors. |
| No console errors in any view; blocking WebGL still gives the flat map | **PASS** | `totalConsoleErrors: 0` across all 19 views in `.look-shots/after/report.json`. Verified with Chrome `--disable-webgl --disable-webgl2`: rendered flat 2D SVG Delhi map (`.ca-city svg`, heading `"Delhi map"`) with 0 console errors. |
| Every Ask ClearAir map action works in English and Hindi | **PASS** | `MapAsk` embedded cleanly in `MapBar` preserving `#ca-map-ask`, `#ca-map-ask-panel`, and all `visit`, `goto`, `filter` (also expands sheet to half), and `camera` controls. All 73 tests in `lib/ask/ask.test.ts` + 28 in `lib/ask/map.test.ts` + 7 in `lib/ask/map-context.test.ts` pass; Hindi UI verified in `phone-hindi-phone.png`. |
| `docs/map-3d-handoff.md` exists | **PASS** | This document. |

## Screenshots
- **Before folder:** `.look-shots/before/` (`report.json` + 19 PNGs captured at B0 on Apple M5 ANGLE Metal WebGL)
- **After folder:** `.look-shots/after/` (`report.json` + 19 PNGs captured after B4 on Apple M5 ANGLE Metal WebGL)

## LOOK list

| File | Line(s) | What it controls |
|---|---|---|
| `components/world/district/look/conditions.ts` | 3, 8 | PM2.5 smog curve constants and visibility fog bounds |
| `components/world/district/look/palette.ts` | 8, 17, 28, 46, 76, 86, 96, 102, 123, 138, 163, 176, 192 | Every scene hex colour (walls, roofs, windows, ground, lamps, India Gate, foliage, vehicles, clothing, shelters, weather, atmosphere, lights) |
| `components/world/district/look/haze.ts` | 5, 7, 54, 66, 125 | Neutral missing-reading haze level, aerial safe radius / street 60 m floor, inversion height, smog vs fog extinction rates, shader blend |
| `components/world/district/look/sky.ts` | 21 | Sky dome zenith/horizon gradient, winter sun scatter, and horizon smog/fog band shader |
| `components/world/district/look/rig.ts` | 6, 47 | Tone-mapping exposure, sun/moon/hemisphere/wash intensities, directional shadow frustum |
| `components/world/district/look/materials.ts` | 15, 31, 44, 59, 72, 84, 96, 109 | PBR roughness/metalness/emissive settings for facade, roof, ground, foliage, vehicle, person, fabric, lamp |
| `components/world/district/look/post.ts` | 26 | High-quality half-float MSAA `EffectComposer` + `OutputPass` target |
| `components/world/district/look/index.ts` | 38 | Global `ACESFilmicToneMapping` curve |
| `components/world/district/massing.ts` | 61, 159 | Four procedural Delhi facade textures (`oldResidential`, `plotted`, `shopfront`, `office`) and centralized `addRoofItems` hook |
| `components/world/district/winter.ts` | 917 | Smog speck & low mist opacity response to PM2.5 and fog |
| `components/plan/preview-choice.ts` | 12 | PM2.5 smog threshold switching Start preview between low and high smog |
| `scripts/blender/common.py` | 18 | Placeholder Blender material colours for previewing models in Blender |
| `scripts/blender/build_vehicles.py` | 3 | Procedural vehicle & street cart shapes (near/far) |
| `scripts/blender/build_people.py` | 9 | Four winter pedestrian silhouettes (near/far) |
| `scripts/blender/build_trees.py` | 8 | Four Delhi winter tree archetypes (near/far) |
| `scripts/blender/build_shelters.py` | 6 | Three DUSIB shelter archetypes (near/far) |
| `scripts/blender/render-previews.py` | 36, 113 | Four India Gate Cycles lighting/mist presets and hero camera framing |

## Differences from the spec, and why
- **Desktop left panel starts collapsed (`peek`):** Section 5 places the sheet as a 360 px left panel on desktop (>= 900 px), and Section 8 caps first-view controls at 7. Starting the desktop panel at `peek` (header + main button, expandable to `half`/`full` via handle or "Explore nearby") satisfies both rules cleanly (7 controls, 5.9% coverage on desktop).
- **GLB LOD layout (`<name>-near.glb` and `<name>-far.glb`):** Exporting separate `-near.glb` and `-far.glb` files lets `low` quality download only `-far.glb` while keeping mesh part names strictly `paint`, `fixed`, `glass`, `lights`, `cloth`.
- **Two white/black mask literals outside `look/`:** `winter.ts` (`#ffffff`, `#000000`, `#595959` for the multiplicative alpha-map ramp and white instance-tint vertex multiplier) and `massing.ts` (`#000000` / `#ffffff` base fill for window emission/albedo masks) are mathematical identity masks, not visual colours; all visual colours live in `look/palette.ts`.
- **`DistrictView.tsx` line count:** 457 lines (down from 806; 7 lines over the 450-line informal aim).
- **Next.js 16 prerender compliance in `StreetPreview.tsx`:** Deferred `new Date()` into a client `useEffect` so `/app` static prerendering passes under Next.js 16 Cache Components (`bash infra/web/build.sh`).

## Known problems
- **Real mid-range Android FPS check:** Not run on physical Android hardware (per Section 8, owner tests on a real device). Desktop Metal WebGL and `low` quality (68 calls, 67k tris) are well within budget.
- **Uncommitted spec files:** `docs/superpowers/specs/2026-12-27-map-3d-upgrade-spec.md` and `docs/superpowers/specs/2026-12-27-map-3d-upgrade-proposal.md` were left untracked as found at the start of the session.

## How to run
- **Dev server:** `npm run dev` (or `npx next dev -p 3099 -H 127.0.0.1`)
- **Tests, lint, typecheck, build:**
  ```bash
  npm run lint && npm run typecheck && npm test
  bash infra/web/build.sh
  ```
- **Screenshots (19 views + `report.json`):**
  ```bash
  npx tsx scripts/look/shots.mts --out .look-shots/after --url http://127.0.0.1:3099
  ```
- **Rebuild all 34 Blender GLB models (`public/models/*.glb`):**
  ```bash
  blender --background --python scripts/blender/build_all.py
  ```
- **Re-export India Gate scene and re-render all 4 Start WebP previews (`public/previews/*.webp`):**
  ```bash
  npx tsx scripts/blender/export-india-gate.mts --url http://127.0.0.1:3099
  ```
