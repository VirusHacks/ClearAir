# ClearAir Start and Shelter implementation plan

The approved ClearAir UX proposal, pages 4–7 and 10–12, defines this first release. Use the existing Next.js Planner, navigation history and winter store. Keep the trip, watch, map and data contracts intact.

- [x] Test start selection, warning freshness, district search and location labels with Vitest.
- [x] Add the three-task entry, saved-trip restoration, top-level Settings and responsive navigation. Keep direct links and map controls working.
- [x] Give Shelter a dedicated screen, one persistent call action, opt-in location and a bilingual district picker. Keep cold, occupancy and public places separate.
- [x] Check Chrome at 390 × 844 and 1440 × 900. Verify no launch GPS or district download, delayed GPS after a manual choice, denied permission, missing data, retry and Back. Run lint, typecheck, tests and the production build.

Verified 2026-12-19 against a production build: typecheck, lint, 415 tests and `next build` pass. Chrome checks at 390 × 844 and 1440 × 900 covered launch with no geolocation call or district pack, Hindi search, district results with no personal distance, located results with distance, denied, timed-out and outside-Delhi location, offline with Retry, the pinned call action, Help someone and its focus return, deep links, the return-visit redirect, the brand returning to Start and Back. Note: `vitest run` also collects `.next/standalone` after a build; pass `--exclude ".next/**"`.
