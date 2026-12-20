# Deploy ClearAir on AWS

Use the [CDK deployment guide](../cloud/README.md#deployment) from the repository root. It covers the staging bucket, provider keys, package build, change sets and first launch. The [production configuration](../cloud/cdk.json) targets Mumbai and has CloudFront disabled.

## Before enabling contact alerts

1. Verify a sender in Amazon SES in the deployment region. Check sending restrictions for the intended recipients. Set `CLEARAIR_ALERT_FROM_EMAIL` in the ignored `cloud/.deploy.env`.
2. For device push, configure the SNS platform application with the corresponding Apple credentials and set the matching APNs ARN in the stage configuration.
3. Review the App change set, including sender permissions. Verify receipt with a confirmed test contact and a paired physical device before describing delivery as available.

## Operations

Confirm alarm subscriptions and monitor snapshot age, provider failures, queue backlogs and Lambda errors. Scheduled jobs continue to run without visitors. Review storage retention, routing costs and the account’s audit logging before a wider rollout.

See [release status](RELEASE.md) for the last observed configuration.
