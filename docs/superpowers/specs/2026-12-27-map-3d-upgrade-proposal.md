# Map and 3D upgrade: proposal and handoff

**For:** the ClearAir owner. The builder works from the [spec](2026-12-27-map-3d-upgrade-spec.md).

## The idea

Let another model build everything that can be checked by a test or a measurement. Then use Opus 5.6 only where the work depends on looking at the picture and improving it.

This works only if the two jobs don't mix. So the base model puts every colour, light, shader and model shape in one folder and a set of Blender scripts. Opus 5.6 opens those and doesn't have to untangle the rest.

## What you'll have at the end

- A map that opens on India Gate with a search bar, one air status, a View button and one pull-up sheet.
- Haze that thickens with real PM2.5, so a bad day looks bad before anyone reads a number.
- Believable Delhi streets: weathered buildings, real tree shapes, proper vehicles and people.
- A high-quality India Gate image on the Start page that matches the current air and time of day.

## Who does what

| Part | Base model | Opus 5.6 |
|---|---|---|
| Layout | Builds all four parts, behaviour, Hindi and accessibility | Spacing, type, sheet motion, first impression |
| Air | Connects PM2.5 and visibility to the scene, with tests | How smog and fog look, layer and move |
| Light | Sets up tone mapping, sky, shadows and quality levels | Winter dawn, flat grey day, sodium-lit night |
| Buildings | Four façade types with plain surfaces | Balconies, shopfronts, stains, faded paint, wiring |
| Models | Pipeline and correctly sized simple shapes | Final shapes of vehicles, people, trees and shelters |
| India Gate | Export and render pipeline | The model, camera, light and final images |
| Heights | The whole job | Nothing |

Please don't give Opus 5.6 failing tests, layout bugs or data work. Send those back to the base model.

## Which base model

Use one model for the whole base. Two builders would both need to edit `DistrictView.tsx` and `renderer.ts`.

I'd pick **Opus 5.5**. It can run in Claude Code on this same repo, with the same browser, Blender and test tools. I can't judge Gemini Neon, because I have no reliable information about it. The spec doesn't depend on either, so you can use it if it can edit the repo, run commands and view screenshots.

## Order

1. **You** approve the spec.
2. **Base model** does B0 and B1. The new layout can ship on its own here.
3. **Base model** does B2 to B4.
4. **Check** the handoff with prompt 2. If anything fails, it goes back to the base model.
5. **Opus 5.6** does the finish pass with prompt 3.
6. **You** look at the result on a real Android phone and with a few new people.

Building heights (B5) can happen at any time after B0, once you've agreed to use Google Earth Engine.

## Finish pass, in order of impact

1. **Smog and light** at India Gate, for AQI of about 50, 200 and 400, then fog, then night. This sets the mood for everything else.
2. **Palette:** dusty concrete, brick, faded paint, muted cars. Bright colour is kept for shelters, auto-rickshaws and shop signs.
3. **Façades and ground,** seen from the air and from the street.
4. **Models:** auto-rickshaw and people first, because they look the most like toys now. Then trees, cars and shelters.
5. **India Gate images** for the Start page.
6. **Layout polish** over the finished scene, on phone first.

Each step uses the same screenshot set before and after, so improvements are visible and nothing slips.

**It's finished when:**
- People can put the AQI 50, 200 and 400 pictures in order with the numbers hidden.
- Four out of five new people can say where they are, how bad the air is and what to tap, after five seconds.
- No vehicle, person or tree in street view reads as a stack of boxes.
- Every limit in section 8 of the spec still holds.

## Risks

| Risk | What we do |
|---|---|
| The base model starts styling and scatters colours through the code | Prompt 2 checks for this before Opus 5.6 starts |
| It looks good on a Mac but is slow on a cheap phone | Three quality levels, fixed limits and your phone test |
| Strong haze makes the map hard to use | The spec keeps the centre of the view readable |
| People take the haze or buildings as exact | A short note in the View menu, in English and Hindi |
| Too few free models of Indian vehicles | We make our own in Blender with scripts |

## What I need from you

- A yes to the spec, or changes.
- Your choice of base model.
- Later: a few photos of the three DUSIB shelter types that you have the right to use, and a mid-range Android phone.
- Optional: a yes to Google Earth Engine for building heights.

## Prompts to paste

### 1. Base build

```
Build the base for the ClearAir map upgrade. I have approved the spec.

Read these fully before you change anything:
- AGENTS.md
- docs/superpowers/specs/2026-12-27-map-3d-upgrade-spec.md

Work in the clearair/ repo on a new branch, feature/map-3d. Do phases B0 to B4 in order. Skip B5.

You own structure, behaviour, data, pipelines and tests. Another model will do the visual finish, so keep every visual value in components/world/district/look/ or scripts/blender/, use plain starting values and mark them with // LOOK:.

After each phase, run lint, type check, tests and scripts/look/shots.mts, look at the screenshots, and commit. If the code disagrees with the spec, trust the code, make the smallest sensible choice and write it in the handoff file. Stop and ask only if a choice would change what users see or needs an account, a payment or a deploy.

Finish by writing docs/map-3d-handoff.md. Report anything that doesn't meet section 10 plainly. Don't push or deploy.
```

### 2. Handoff check

Run this in a fresh session of the base model.

```
Check whether branch feature/map-3d is ready for its visual finish. Don't fix anything yet.

Read docs/superpowers/specs/2026-12-27-map-3d-upgrade-spec.md and docs/map-3d-handoff.md. Go through every item in section 10. Run the command or look at the screenshot yourself; don't rely on the handoff file. Also search the district scene and new map components for colours, light strengths and haze numbers outside components/world/district/look/.

Give me a pass or fail for each item with the evidence. Then fix the failures, run the checks again and update the handoff file.
```

### 3. Opus 5.6 finish

```
Do the visual finish on the ClearAir map. The base is built on branch feature/map-3d.

Read docs/map-3d-handoff.md, then the spec and proposal dated 2026-12-27 in docs/superpowers/specs/. Follow "Finish pass, in order of impact" in the proposal.

Work by looking: take the standard screenshots, name what looks most fake or unclear, fix that, and compare again. Aim for a believable scale model of Delhi on a winter morning. Use real references for materials, light and vehicle proportions.

Stay in components/world/district/look/, scripts/blender/, the façade and roof-item functions, and the map's CSS. If something structural is broken, list it for the base model unless it blocks you. Keep every limit in section 8 and all tests passing.

Commit after each of the six steps. At the end, show me before and after for each view, and say what still looks weak.
```

## Handoff file template

```
# Map 3D handoff
Branch and last commit:
Phases done:
Section 10 results: item, pass or fail, evidence
Screenshots: before folder, after folder
LOOK list: file, line, what it controls
Differences from the spec, and why:
Known problems:
How to run: dev server, screenshots, Blender models, previews
```
