# Stage 10 · Watch cold check-in and alerts: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:**
- On the watch: the cold where you are and the nearest warm place.
- On a trip: cold minutes and a "warm up nearby" nudge.
- A check-in ("Are you OK?", 60 s) that, if unanswered, alerts the wearer's email-confirmed contacts through the backend.

**Architecture:**
- **Backend:** pure rules in `cloud/functions/domain/safety.ts`; storage behind `ContactsRepo` and `SafetyAlertsRepo` (memory and DynamoDB, with a 24 h TTL on alert records); delivery behind a `Messenger` (SES email, SNS push, and a recording messenger for the dev server and tests). Routes sit on the settings function (authenticated), plus public confirm and stop links.
- **Watch:** pure Swift state machines in `AeroscopeKit/Domain/Safety.swift` (cold minutes, nudge cadence, check-in) driven by `AeroscopeModel`. Thin platform adapters cover motion, heart rate and falls, each optional.

**Tech Stack:** TypeScript (Vitest, AWS SDK v3 SES and SNS, CDK), Swift 6 (XCTest, CoreMotion, HealthKit), SwiftUI watchOS.

**Spec:** [winter safety design](../specs/2026-12-19-winter-safety-design.md) · [implementation plan](../../IMPLEMENTATION_PLAN.md) · "Winter safety rules" in [EXPERIENCE.md](../../EXPERIENCE.md)

## Global Constraints

- A check-in runs only during an active trip in the cold (trip `cold.layers` is true, or `/winter` level is cold or worse).
- Triggers:
  - no movement for ≥ 20 min (`STILL_MINUTES = 20`)
  - a fall (behind `fallDetectionEnabled = false` until Apple grants the entitlement)
  - **Send help**
- Countdown of 60 s (`CHECKIN_SECONDS = 60`). **I'm OK** sends nothing and snoozes stillness checks for 20 min. **Get help**, or no answer, sends exactly one alert per episode.
- Alerts go only to contacts who confirmed through the emailed link. A contact can stop alerts at any time through the link in every message.
- Rate limit: at most 1 alert per user per 10 min and 6 per 24 h.
- **Alert location: the full GPS fix**, sent only when an alert fires, only to confirmed contacts, and stored for 24 h (DynamoDB TTL), never longer (approved exception). Contacts are never sent coordinates outside an alert. The watch never stores the fix. Logs never contain coordinates or email addresses.
- Alert text states facts only: name, time, reason, last location link, feels-like, helplines (DUSIB 14461, 112). No medical claims, no "hypothermia" or "safe".
- Wire names stay (`x-aeroscope-client`, `aeroscopeAlert`). No SMS, no real SES or SNS calls in tests or development.
- **Watch:** heart rate is attached as context only when HealthKit allows. Every feature works when motion, HealthKit or fall permissions are denied. **Send help** always works.
- **Watch text:** the cold glance text comes from the server (`/v1/winter` text and the trip `cold.text`). The check-in UI strings are local fixed labels.

## Review Focus

1. **The watch is offline when the countdown ends:** keep the alert pending, retry when online, and show "Not sent yet, retrying". Test in Task 6.
2. **The trip ends or pauses during a countdown:** cancel the check-in without alerting. Test in Task 5.
3. **A contact is removed or stops alerts between the alert's start and its send:** don't send to them. Test in Task 4.
4. **The same confirm link is used twice, or a forged or garbled token:** the second use stays confirmed, and garbage gets a 400 without revealing whether the contact exists. Test in Task 1.
5. **The user has no confirmed contacts:** the alert endpoint returns `sent: 0` and the watch says "No confirmed contacts. Call 14461 or 112", with call buttons. Tests in Tasks 4 and 6.

---

### Task 1: Safety rules (cloud, pure)

**Files:** Create `cloud/functions/domain/safety.ts`, `cloud/test/safety.test.ts`

**Interfaces:**
- Produces:
  - `normalizeEmail(raw: unknown): string`, which throws `badRequest` when invalid (≤ 254 characters)
  - `newContactToken(userId, contactId): { token: string; hash: string }`
  - `parseContactToken(token): { userId: string; contactId: string; secret: string } | null`
  - `tokenMatches(secret, hash): boolean` (timing-safe)
  - `canAlert(history: string[] /* ISO sent times */, now: Date): { ok: true } | { ok: false; retryAfterS: number }`
  - `alertMessage(a: CheckInAlert, lang: "en" | "hi"): { subject: string; text: string; html: string }`
  - `type CheckInAlert = { wearer: string; reason: "no-movement" | "fall" | "manual"; at: string; location: { lat: number; lon: number; accuracyM: number | null } | null; feelsLikeC: number | null; heartRateBpm: number | null; stopUrl: string }`
  - `ALERT_TTL_S = 86_400`, `RATE = { minGapS: 600, perDay: 6 }`

- [ ] Tests:
  - the token round-trips, and a tampered secret, a garbled string or an empty value → null or false
  - `canAlert([now-5min])` → `retryAfterS: 300`; 6 alerts in 24 h → not ok; 6 alerts the oldest 25 h ago → ok
  - the message contains the wearer, the IST time, a maps link built from the location, "feels like 3 °C", "14461", "112" and the stop URL
  - it matches neither `/hypothermia|safe|healthy|diagnos/i` nor any email address
  - without a location it says "Location unavailable"; heart rate shows as context ("Heart rate at the time: 112 bpm"); the Hindi subject is non-empty
- [ ] Implement it, using `node:crypto` (randomBytes, sha256, timingSafeEqual). The token is `base64url(userId) . contactId . secret`.
- [ ] Commit `feat(safety): contact tokens, alert rate limit and factual alert text`.

### Task 2: Contacts and alert storage

**Files:** Modify `cloud/functions/repo/types.ts`, `memory.ts`, `dynamo.ts`, `cloud/lib/data-stack.ts`, `cloud/test/stacks.test.ts`. Create `cloud/test/safety-repo.test.ts`.

**Interfaces:**
- Produces:
  - `type ContactRecord = { userId; contactId; kind: "email" | "device"; email?: string; contactUserId?: string; label: string; status: "pending" | "confirmed" | "stopped"; tokenHash: string; createdAt; confirmedAt? }`
  - `ContactsRepo { list(userId); get(userId, contactId); put(c); remove(userId, contactId) }`
  - `SafetyAlertsRepo { recent(userId, since: Date): Promise<string[]>; record(userId, at: string, payload: object, ttlEpochS: number) }`
  - memory and Dynamo implementations. Table `Safety`: PK `userId`, SK `contact#<id>` or `alert#<iso>`, `ttl` attribute enabled.

- [ ] Tests (memory):
  - put, list, remove
  - status transitions are kept
  - `recent` returns only alerts inside the window
  - a recorded alert carries `ttl` = at + 24 h
- [ ] Stack test: `DataStack` has a table named `clearair-test-safety` with `TimeToLiveSpecification.AttributeName = "ttl"` and PITR.
- [ ] Commit `feat(safety): contact and alert storage with a 24-hour TTL on alerts`.

### Task 3: Messengers

**Files:** Create `cloud/functions/services/messenger.ts`, `cloud/test/messenger.test.ts`. Modify `cloud/functions/services/push.ts` (add `sendText`).

**Interfaces:**
- Produces:
  - `Messenger { email(to: string, m: {subject, text, html}): Promise<void>; push(userId: string, m: {title, body}): Promise<number> }`
  - `SesMessenger(from: string, ses?, push?, users?)`
  - `RecordingMessenger` (`.outbox: {channel, to, subject?, text}[]`)
  - `PushSender.sendText(endpointArn, target, {title, body})`

- [ ] Tests:
  - `SesMessenger.email` sends one `SendEmailCommand` (a fake client), with `FromEmailAddress` = from and `Destination.ToAddresses` = [to]
  - `push` sends to each of the contact user's enabled devices and returns the count
  - `RecordingMessenger` records without network
- [ ] Commit `feat(safety): SES email and SNS text push behind one messenger, recorded in development`.

### Task 4: Contact and check-in routes

**Files:** Create `cloud/functions/app/safety.ts`, `cloud/test/safety-api.test.ts`. Modify `cloud/functions/app/context.ts` (`contacts?`, `safetyAlerts?`, `messenger?`), `factory.ts`, `cloud/lib/app-stack.ts` (settings function env, grants, SES `ses:SendEmail` permission scoped to the configured identity, routes, throttles), `cloud/lib/config.ts` (`alertFromEmail`), `cloud/scripts/dev-server.ts` (RecordingMessenger plus `GET /v1/dev/outbox`).

**Routes:**
- Authenticated:
  - `GET /v1/contacts`
  - `POST /v1/contacts {email, label?}`: max 5; sends the confirm email
  - `DELETE /v1/contacts/{contactId}`
  - `POST /v1/contacts/invite` → `{code}` (6 characters, 24 h)
  - `POST /v1/contacts/join {code}` (the joiner becomes a confirmed device contact)
  - `POST /v1/checkin/alert {wearer, reason, at, location?, feelsLikeC?, heartRateBpm?}`
- Public:
  - `GET /v1/contacts/confirm?token=`
  - `GET /v1/contacts/stop?token=`
  Both return a small HTML page.

- [ ] Tests:
  - adding a contact sends exactly one confirm email containing a confirm link and no alert
  - the alert goes only to confirmed contacts; pending and stopped ones get nothing
  - a second alert within 10 min → 429 with Retry-After, and no messages
  - no contacts → `{sent: 0, contacts: 0}`
  - the stop link stops future alerts
  - confirm twice → still confirmed; a garbled token → 400 with a generic message
  - the alert record has `ttl`
  - logs contain no `@` or coordinates (spy on `ctx.log`)
  - unauthenticated alert → 401
  - a device contact through invite and join gets a push in the outbox
- [ ] Commit `feat(safety): emergency contacts, confirmation links and check-in alerts`.

### Task 5: Swift safety domain

**Files:** Create `watch/AeroscopeKit/Sources/AeroscopeKit/Domain/Safety.swift`, `watch/AeroscopeKit/Tests/AeroscopeKitTests/SafetyTests.swift`. Modify `Networking/Commute.swift` (`CommuteAnswer.cold`, `WinterAnswer`), `Domain/Trip.swift` (`TripSummary.coldSeconds`, `ExposureSummary.coldSeconds`), `Domain/WeeklySummary.swift` (`coldSeconds`).

**Interfaces:**
- Produces:
  - `struct TripColdInfo: Decodable { feelsLikeMinC: Double?; layers: Bool; level: String; text: String }`
  - `struct WinterAnswer: Decodable` (district name, cold now, feels-like, min tonight, level and layers text in `{en, hi}`, nearest shelters and warm places with name, distance and last-night text, helplines)
  - `struct ColdTracker { mutating func tick(at: Date, active: Bool, cold: Bool) ; var coldSeconds: Double; mutating func nudgeDue(at: Date) -> Bool }`. The first nudge comes after 20 cold minutes, then at most every 30.
  - `enum CheckInState { case idle, asking(reason: CheckInReason, deadline: Date), sending(reason), sent(Date, count: Int), failed(reason) }`
  - `struct CheckInMachine` with `stillSince(_:)`, `fall()`, `sendHelp()`, `imOK(at:)`, `tick(at:) -> CheckInEffect?` (`.alert(reason)`), and `cancel()` (trip ended or paused). Stillness counts only when `cold && tripActive`.

- [ ] Tests:
  - `CommuteAnswer` decodes with and without `cold`
  - `WinterAnswer` decodes the Stage 9 response fixture
  - cold minutes accrue only while active and cold; the first nudge at 20 min, the next no sooner than 30 min later
  - stillness for 19 min → idle; 20 min → asking with a 60 s deadline
  - I'm OK → idle, with no new ask for 20 min
  - the deadline passes → exactly one `.alert(.noMovement)`, and later ticks give nil
  - Send help → `.alert(.manual)` immediately
  - trip paused while asking → idle, no alert
  - not cold → stillness never asks
  - the weekly summary sums `coldSeconds`, nil for older records
- [ ] Commit `feat(watch): cold tracking, nudges and the check-in state machine`.

### Task 6: Watch networking and model

**Files:** Create `Networking/Safety.swift` (`fetchWinter(base:, at:)` with rounding to 3 decimals; `sendCheckInAlert(base:, token:, body:)`). Modify `App/AeroscopeModel.swift` (properties `winter`, `coldNudge`, `checkIn`, `wearerName` and `checkInEnabled` stored on the watch; methods `refreshWinter()`, `sendHelp()`, `imOK()`, `motionStillSince(_:)`, `fallDetected()`). Modify `App/Ports.swift` (`MotionProvider`, `HeartRateProvider`). Create `Tests/…/SafetyModelTests.swift`.

- [ ] Tests (fakes, the local HTTP contract style):
  - `fetchWinter` sends `at` rounded to 3 decimals and the `x-aeroscope-client: watch` header
  - an unanswered check-in calls the alert endpoint once with the bearer token, reason and full fix
  - I'm OK makes no call
  - an offline alert retries on the next tick and is marked "Not sent yet"
  - `sent: 0` sets the no-contacts state
  - with heart-rate permission denied the body has `heartRateBpm: null`
  - the fix is not written to the store
- [ ] Commit `feat(watch): winter glance data, check-in alerts and offline retry`.

### Task 7: Watch UI and platform adapters

**Files:**
- Modify `AeroscopeWatch/Views/HomeView.swift` (cold card), `TripView.swift` (cold minutes, nudge banner, Send help), `SettingsView.swift` (Safety: name, check-in toggle, confirmed contacts count, "Add contacts on your phone: Me → Emergency contacts"), `AeroscopeWatchApp.swift` (adapters).
- Create `Views/CheckInView.swift` (full screen, haptic every 10 s, countdown, I'm OK and Get help, then a sent or failed state with Call 14461 and Call 112), `Platform/MotionAdapter.swift`, `Platform/HeartRateAdapter.swift`, `Platform/FallAdapter.swift`.
- Modify `Config/AeroscopeWatch.entitlements` (HealthKit), `project.pbxproj` (`NSHealthShareUsageDescription`, `NSMotionUsageDescription`).
- DEBUG launch arguments `-ClearAirPage home|trip|settings` and `-ClearAirCheckIn manual|still` for simulator capture only.

- [ ] Verify: `xcodebuild … -scheme AeroscopeWatch build` succeeds; `swift test` passes.
- [ ] Commit `feat(watch): cold card, trip nudge, check-in screen and safety settings`.

### Task 8: Simulator check

- [ ] Against the local API (`cloud && npm run dev`) with a paired dev account and one contact confirmed through the outbox link:
  - launch with `-ClearAirCheckIn still` and let the countdown run out → `GET /v1/dev/outbox` shows exactly one alert email
  - relaunch, tap I'm OK → none
  - deny HealthKit and motion → Send help still records one alert
- [ ] Capture `.cache/screenshots/stage10/` `glance.png`, `nudge.png`, `checkin.png`, `sent.png`, `settings.png` via `xcrun simctl io booted screenshot`.

### Task 9: Docs

- [ ] Update `watch/docs/API.md` (new endpoints), `watch/README.md` (permissions and flags), and the PROGRESS entry with evidence, limits (no real SES or SNS, fall detection needs Apple's entitlement, background check-ins only while the trip session runs), and what Stage 11 needs (the contacts screen API). Commit.
