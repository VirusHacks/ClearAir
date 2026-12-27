# ClearAir v0.1.0 · Delhi winter prototype

[Open the Delhi map](https://amt4kvaeemjik7bmrwd4oy5e740badkt.lambda-url.ap-south-1.on.aws/app) · [Plan a trip locally](../README.md#run-it-locally) · [Watch setup](../watch/README.md)

Explore nearby parks, landmarks and night shelters. Compare travel options, check forecast visibility and see how long a trip keeps you outdoors. Trip planning covers a smaller area than the district map.

## Next release (not deployed yet)

Built, tested and planned on branch `feature/ask-clearair`; the change sets were reviewed with no removals or replacements. It adds:

- **Ask ClearAir** on Start and Shelter: voice or text in Hindi, Hinglish or English, Sarvam first with Gemini as backup, every number checked against ClearAir's data.
- **The Map assistant**: the mic on the Map tab moves the map and answers from what is on screen.
- **Listen**: spoken cold and trip warnings from fixed sentences, cached for 7 days.
- **Ask on the Apple Watch** through watchOS dictation.
- **Shelter pin suggestions** for 93 of the 222 unpinned shelters, waiting for a person's approval. None are approved yet.
- **Operations**: the Ask function with its own throttles, the `AskUnavailable`, `AskBackupUsed` and `SpeakUnavailable` alarms, a deploy warning for missing AI keys, `npm run notifications:check` and an optional GitHub deploy with OIDC.

Still open before relying on it: confirm the alarm email (the 20 December subscription expired unconfirmed), verify an SES sender and leave the SES sandbox for contact alerts, choose a Sarvam plan for real traffic, review the shelter pins, and test on physical devices.

## Deployment record

On 20 December 2026 all three Mumbai stacks reached `UPDATE_COMPLETE`. The website, API health, live air, city winter and shelter endpoints returned HTTP 200. The health response reported Amazon Location routing and realtime support.

| Stack | Executed change set |
| --- | --- |
| ClearAir-prod-Data | `clearair-20261220124204` |
| ClearAir-prod-App | `clearair-20261220124255` |
| ClearAir-prod-Web | `clearair-20261220124411` |

The release tag captures the application source after deployment, along with subsequent documentation, licence and CI changes. The original build had no embedded Git revision. Watch source is included for local builds.

## Limits observed at release

- OpenAQ returned 20 stations. The direct CPCB feed returned no fresh data. Check individual observation times and forecast labels.
- The shelter report was 9.3 hours old. Of 383 entries, 213 lacked coordinates. The directory includes unpinned entries. Call before travelling.
- Local Watch reminders are independent of contact delivery. No SES sender or SNS mobile application was configured in Mumbai. Physical Watch pairing and real alert receipt remain unverified.
- No CloudTrail trail was found in the account check. The release used CloudFormation change sets and bundle checks. Local cfn-lint and Guard checks were skipped.

See the [AWS setup guide](AWS_SETUP.md) and [data sources](../README.md#data-and-credits).
