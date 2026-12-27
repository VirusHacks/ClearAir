# ClearAir for Apple Watch

The watch uses the web planner’s answer. Its three pages show the glance, the trip tracker and settings. The iPhone companion explains how to pair. The original Xcode target and Swift package names remain in place.

## Run locally

1. From the repository root, start the in-memory API with `cd cloud && npm run dev`. For a fixture-only demo, use `cd cloud && AEROSCOPE_LIVE=0 npm run dev` to skip station ingestion. The older server in `watch/backend` does not serve the ClearAir trip contract.
2. In a second terminal at the repository root, run `AEROSCOPE_API_URL=http://localhost:8787 npm run dev -- --port 3001`. You can instead put the variable in the ignored `.env.development.local` and restart Next.js. Keep the API running while the variable is configured.
3. Debug simulator builds use `http://localhost:8787`. Device and Release builds use the [ClearAir API](https://vtscgfsy6f.execute-api.ap-south-1.amazonaws.com/v1/health). Keep signing settings in the ignored `watch/Config/Local.xcconfig`. If that file already sets a local URL, scope it to simulators with `AEROSCOPE_API_BASE_URL[config=Debug][sdk=*simulator*] = http:/$()/localhost:8787`. Changing API endpoints clears the paired plan.
4. Open `watch/AeroscopeWatch.xcodeproj`, select **AeroscopeWatch** and run on an Apple Watch simulator. Physical devices require Apple signing.
5. Open [the Delhi walking example](http://localhost:3001/app?from=28.613,77.229&to=28.632,77.219&fixture=very-poor-fog&mode=walk). Go to **Settings → Connect your watch**. Enter the six characters displayed on your watch, then tap **Approve and send trip**. The local API uses a development identity. Never expose it to the public internet. For a device build, use the [published planner](https://amt4kvaeemjik7bmrwd4oy5e740badkt.lambda-url.ap-south-1.on.aws/app) and an account. **Create account** and **Confirm email** use a separate email code. To replace a trip, use **Settings → Replace trip** on the watch.
6. Compare the headline, actions and fog line on both screens. Start a trip, use **Advance demo** to visit additional fixture samples, then pause, resume and end. On a real commute, location permission lets the watch match its position locally to the closest route sample within 500 m.
7. In **Settings**, choose a leave time in the watch’s local time zone and tap **Set reminder**. Allow local notifications. This setting controls reminders independently of the planner’s departure forecast. **Turn off** removes pending reminders. **Disconnect** clears the saved trip and summaries. Disconnect and pair again to replace a trip.

## Data and reminders

Only manually chosen pins rounded to three decimals can be handed off. Watch location fixes stay in memory. The tracker records sample identifiers, AQI and timing, and drops the current reading when there is no nearby reliable sample. The local plan survives a restart against the same API. Switching API endpoints clears the plan.

Opening the app and watchOS background refreshes update a rolling four-week reminder schedule. When the answer will be under an hour old at delivery, the next notification includes the headline and first action. Otherwise the notification asks you to open the app for a fresh answer. Background refresh timing is controlled by watchOS. Open the app again within four weeks to replenish the schedule if background refresh is unavailable. There is no server push.

## Ask ClearAir

**Ask ClearAir** on the Home page opens a text field. Tapping it opens watchOS dictation (or Scribble), in Hindi or English. The watch sends the text to `POST /v1/ask`, the same service as the website, and shows the reply with a **Play answer** button; the spoken answer also plays once by itself. It works without signing in.

- The watch never records audio. Apple's dictation turns speech into text before ClearAir sees it.
- The location goes only when the watch has a fix inside Delhi, rounded to 3 decimals (about 100 m), and only for this question. The trip's saved pins are never used as "where you are".
- Errors say what happened: a question the server couldn't use, AI unavailable (with **Call 14461**), too many questions, or no connection.

## Cold check-in

The Home page shows the cold where you are, from `/v1/winter`. On a trip in the cold, the watch counts minutes outdoors and suggests warming up after 20 minutes, at most every 30 minutes.

**The check-in.** If you haven't moved for 20 minutes on a cold trip (location changes, or motion when allowed), the watch asks **Are you OK?** with a 60-second countdown.
- **I'm OK**, or closing the screen, sends nothing and doesn't ask again for 20 minutes.
- **Get help**, **Send help** on the Trip page, or no answer requests an alert for confirmed contacts. Production delivery needs a verified sender, a configured service and at least one confirmed contact. As of 20 December 2026 the deployed service has no emergency email sender or push provider. Do not rely on contact alerts.
- Connection failures can retry while the app runs. Rejected or undelivered alerts show **Alert not sent** and offer the call buttons.

**Settings.** The check-in toggle, your name for alerts, and an opt-in to include heart rate. HealthKit is asked only when you turn that on; the rate is context only. Contacts are added on the phone (Settings → Emergency contacts). This isn't a medical device.

### Permissions and flags

- Motion and HealthKit are optional, and **Send help** works without them.
- Fall detection is wired but off: set `ClearAirFallDetection` to true in `Config/AeroscopeWatch-Info.plist` only after Apple grants `com.apple.developer.health.fall-detection`.
- The keychain needs a signed build. For the simulator, build with `CODE_SIGN_IDENTITY=-`, or the sign-in token is lost on relaunch.
- Debug-only launch arguments for capture: `-ClearAirPage home|trip|settings`, `-ClearAirCheckIn still|manual|ok`, `-ClearAirNudge`, `-ClearAirAsk "question"`.

## Checks

From `watch/AeroscopeKit`, run `swift test`. To include the HTTP contract test, start the in-memory API and run this against localhost only.

```sh
CLEARAIR_CHECK_API=http://localhost:8787 AEROSCOPE_DEV_SERVER=http://localhost:8787 AEROSCOPE_ACCESS_TOKEN=dev.clearair-local-test swift test
```

See [the API notes](docs/API.md) for pairing details.

To check the public client configuration, trip and winter responses from Swift without creating a pairing or sending an alert, run the following in `watch/AeroscopeKit`.

```sh
CLEARAIR_CHECK_API=https://vtscgfsy6f.execute-api.ap-south-1.amazonaws.com swift test --filter PlannerContractTests
```
