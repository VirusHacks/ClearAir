# ClearAir for Apple Watch

The watch uses the web planner’s answer. Its three pages show the glance, the trip tracker and settings. The iPhone companion explains how to pair. The original Xcode target and Swift package names remain in place.

## Run locally

1. From the repository root, start the in-memory API with `cd cloud && npm run dev`. For a fixture-only demo, use `cd cloud && AEROSCOPE_LIVE=0 npm run dev` to skip station ingestion. The older server in `watch/backend` does not serve the ClearAir trip contract.
2. In a second terminal at the repository root, run `AEROSCOPE_API_URL=http://localhost:8787 npm run dev -- --port 3001`. You can instead put the variable in the ignored `.env.development.local` and restart Next.js. Keep the API running while the variable is configured.
3. Add this line to the ignored `watch/Config/Local.xcconfig`. The empty substitution keeps Xcode from treating the two slashes as a comment.

   ```xcconfig
   AEROSCOPE_API_BASE_URL = http:/$()/localhost:8787
   ```

4. Open `watch/AeroscopeWatch.xcodeproj`, select **AeroscopeWatch** and run on an Apple Watch simulator. The API URL and development team default to empty. Device builds need your own signing settings and a reachable ClearAir API. Keep your team and bundle overrides in the ignored local file.
5. Open [the Delhi walking example](http://localhost:3001/?from=28.613,77.229&to=28.632,77.219&fixture=very-poor-fog&mode=walk). Tap the watch icon next to the saved places. Enter the six characters displayed on your watch, then tap **Approve and send trip**. The local API uses a development identity. The configured cloud API requires sign-in. Never expose the local server to the public internet.
6. Compare the headline, actions and fog line on both screens. Start a trip, use **Advance demo** to visit additional fixture samples, then pause, resume and end. On a real commute, location permission lets the watch match its position locally to the closest route sample within 500 m.
7. In **Settings**, choose a leave time in the watch’s local time zone and tap **Set reminder**. Allow local notifications. This setting controls reminders independently of the planner’s departure forecast. **Turn off** removes pending reminders. **Disconnect** clears the saved trip and summaries. Disconnect and pair again to replace a trip.

## Data and reminders

Only manually chosen pins rounded to three decimals can be handed off. Watch location fixes stay in memory. The tracker records sample identifiers, AQI and timing, and drops the current reading when there is no nearby reliable sample. The local plan survives a restart against the same API. Switching API endpoints clears the plan.

Opening the app and watchOS background refreshes update a rolling four-week reminder schedule. When the answer will be under an hour old at delivery, the next notification includes the headline and first action. Otherwise the notification asks you to open the app for a fresh answer. Background refresh timing is controlled by watchOS. Open the app again within four weeks to replenish the schedule if background refresh is unavailable. There is no server push.

## Checks

From `watch/AeroscopeKit`, run `swift test`. To include the HTTP contract test, start the in-memory API and run this against localhost only.

```sh
AEROSCOPE_DEV_SERVER=http://localhost:8787 AEROSCOPE_ACCESS_TOKEN=dev.clearair-local-test swift test
```

See [the API notes](docs/API.md) for pairing details.
