# ClearAir Settings, desktop navigation and trip preview (UX release 5 and remaining items)

The approved ClearAir UX proposal, pages 4, 5, 9, 11 and 12. The sample city (release 4) was dropped on 2026-12-19 in favour of real Delhi 3D in the task screens.

- [x] Settings grouped by task: Apple Watch, Emergency contacts, Language, then data on this device. Removing local data says it leaves the watch pairing and contacts alone.
- [x] Contacts: the list and each person's status come first, with refresh and the time it was last updated. Add by email, give a code or use a code each open one form at a time. Duplicate submits are blocked. A rejected code says it's invalid or expired, and a rejected email explains why. Removing someone notes that it stops their alerts, and that they can stop alerts themselves.
- [x] Desktop (900 px and up): Shelter, Trip, Map and Settings are top links. The page, pinned Call, map panels and 3D scene start below them.
- [x] Trip preview: Back to trip, the title, one air line, play/pause and the scrubber stay on screen. Camera, layers, mist, speed, legend, route inset and air at another time live under Controls. Choosing a time pauses playback.

Verified 2026-12-19 against a production build with the local API (`cloud`: `npm run dev`, `AEROSCOPE_API_URL=http://localhost:8787`): typecheck, lint, 419 tests and `next build` pass. Contacts covered an empty list, an add (shown as waiting to confirm), a duplicate, an invite code, a bad code and removal. Desktop covered the top links, Call pinned under them, and the 3D scene's position. The trip preview covered the collapsed controls, the Controls panel and the pause on choosing a time. Not covered: real email confirmation, watch pairing against a simulator, and a screen reader.
