# ClearAir v0.1.0 · Delhi winter prototype

[Open the Delhi map](https://amt4kvaeemjik7bmrwd4oy5e740badkt.lambda-url.ap-south-1.on.aws/app) · [Plan a trip locally](../README.md#run-it-locally) · [Watch setup](../watch/README.md)

Explore nearby parks, landmarks and night shelters. Compare travel options, check forecast visibility and see how long a trip keeps you outdoors. Trip planning covers a smaller area than the district map.

## 27 December 2026 · 3D map release

Deployed from `main` at `d529fd4` by GitHub Actions ([run 52135391138](https://github.com/VirusHacks/ClearAir/actions/runs/52135391138)), the first deploy to finish through the pipeline. It adds the rebuilt 3D city, Hindi trip answers, Delhi-wide search and the `/privacy` page.

Checked after the deploy: `/app` and `/privacy` returned 200, the live air feed reported `pipeline: aws`, and a shelter question got a spoken answer.

Still open: the notification check warned that the alarm email subscription isn't confirmed, the alert sender isn't verified in SES, and push isn't configured.

## 27 December 2026 · AI release

Deployed from branch `feature/ask-clearair` after reviewing change sets with no removals or replacements. All three stacks reached `UPDATE_COMPLETE`.

| Stack | Executed change set |
| --- | --- |
| ClearAir-prod-Data | `clearair-20261227083111` |
| ClearAir-prod-App | `clearair-20261227083215` |
| ClearAir-prod-Web | `clearair-20261227083438` |

It adds:

- **Ask ClearAir** on Start and Shelter: voice or text in Hindi, Hinglish or English, Sarvam first with Gemini as backup, every number checked against ClearAir's data.
- **The Map assistant**: the mic on the Map tab moves the map and answers from what is on screen.
- **Listen**: spoken cold and trip warnings from fixed sentences, cached for 7 days.
- **Ask on the Apple Watch** through watchOS dictation (in the source; needs a new watch build).
- **Shelter pin suggestions** for 93 of the 222 unpinned shelters, waiting for a person's approval. None are approved yet.
- **Operations**: the Ask function with its own throttles, the `AskUnavailable`, `AskBackupUsed` and `SpeakUnavailable` alarms, AI keys in SSM, `npm run notifications:check` and a GitHub deploy with OIDC (roles created, `production` environment requires approval).

Live checks after the deploy: `/v1/health` OK; a Hinglish shelter question answered by Sarvam in 1.7 s; a Hindi cold warning spoken in 3.3 s and served from the cache on repeat in 0.9 s; a request with caller text refused with 400; the website's `/api/ask` and `/api/speak` answered through the API.

Still open: alarm email subscriptions and both SES addresses await confirmation by click; the SES account is in the sandbox, so contact alerts reach only verified addresses; no alert sender is configured on the stack yet; push is not configured; shelter pins await review; physical devices untested.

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
