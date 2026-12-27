# Deploy ClearAir on AWS

Use the [CDK deployment guide](../cloud/README.md#deployment) from the repository root. It covers the staging bucket, provider keys, package build, change sets and first launch. The [production configuration](../cloud/cdk.json) targets Mumbai and has CloudFront disabled. Personal values (alarm email, alert sender) go in the git-ignored `cloud/.deploy.env`, never in `cdk.json`.

## Checklist before a release

| Step | Why | How |
| --- | --- | --- |
| AI provider keys | Without them every Ask question and spoken warning is unavailable | `aws ssm put-parameter --type SecureString` for `/clearair/prod/sarvam-api-key` and `/clearair/prod/gemini-api-key` ([commands](../cloud/README.md)). `deploy:plan` warns when either is missing. |
| A Sarvam plan that fits real traffic | A rate-limited question goes to the Google backup, and the `AskBackupUsed` alarm fires | Sarvam dashboard |
| Review the plan | Change sets that remove or replace a resource are flagged | `npm run deploy:plan`, then `--execute Data`, `App`, `Web` |
| Notification channels | An alarm or a "Send help" that reaches nobody is worse than none | `npm run notifications:check` (below) |
| Shelter pins | Suggested pins reach users only after a person approves them | `/dev/shelters` locally, then commit `data/shelter-location-reviews.json` |
| Demo mode only | Claude on Bedrock needs a valid payment method on the account | `ASK_MODE=demo npm run deploy:plan` |

## Notifications

`cd cloud && npm run notifications:check` is read-only and also runs during `deploy:plan`. For each channel it says whether a person would actually be reached.

1. **Alarm emails to the operator.** Set `AEROSCOPE_ALARM_EMAIL` in `cloud/.deploy.env` and deploy. Amazon then emails a confirmation link: click it. SNS deletes a subscription that stays unconfirmed for 3 days, and redeploying does not recreate it, because CloudFormation still lists it. If that happened, the check prints the `aws sns subscribe` command for a fresh link.
2. **Emergency-contact emails** (the watch's **Send help**). Verify a sender in Amazon SES in `ap-south-1` (an address on a domain you control delivers best) and set `CLEARAIR_ALERT_FROM_EMAIL`. A new account's SES is in the sandbox, where it delivers only to verified addresses, so real contacts receive nothing. Request production access in the SES console. Until both are done, **Send help** shows "Alert not sent" with the call buttons.
3. **Push to phones and watches** (optional). Create the SNS platform applications with Apple (APNs) or Firebase credentials and set their ARNs in the stage configuration ([steps](../cloud/README.md#push-notifications)). Without them, alerts show while the app is open.

Verify receipt with a confirmed test contact and a paired physical device before describing delivery as available.

## Deploying from GitHub

[`.github/workflows/deploy.yml`](../.github/workflows/deploy.yml) deploys after the checks pass and a reviewer approves the `production` environment. It signs in with GitHub OIDC, so no AWS keys are stored. One-time setup with your own AWS sign-in: `bash infra/github-deploy/setup.sh` shows its change set and asks before creating the roles. Then add the printed role ARNs and the notification addresses as GitHub secrets ([details](../cloud/README.md#deploying-from-github-no-stored-aws-keys)).

## Operations

Watch the dashboard and alarms: snapshot age, provider failures, queue backlogs, Lambda errors, unanswered questions (`AskUnavailable`), questions sent to the backup provider (`AskBackupUsed`) and failed spoken warnings (`SpeakUnavailable`). Scheduled jobs continue to run without visitors. Review storage retention, routing and AI costs, and the account's audit logging, before a wider rollout.

See [release status](RELEASE.md) for the last observed configuration.
