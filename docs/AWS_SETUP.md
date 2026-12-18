# ClearAir AWS Setup

> **Superseded for the prototype:** deployment uses Aura's AWS CDK app in [`cloud/`](../cloud/README.md), not Amplify. See [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md). The cost and operations notes still apply.

This guide describes the proposed AWS setup for ClearAir. It does not deploy resources. Begin with preview/local development and keep production deployment as a separate reviewed step.

## Services

- **AWS Amplify Gen 3:** React/Vite app hosting, managed PostgreSQL, sign-in capability for a later phase, and a REST Data API.
- **AWS Lambda:** scheduled ingestion and notification evaluation.
- **Amazon EventBridge Scheduler:** invokes the ingestion function every 30 minutes and the notification evaluation when forecasts update.
- **Amazon CloudWatch:** function logs, ingestion health, and stale-data alarms.
- **Web Push:** a VAPID key pair lets the server send browser push notifications; the private key remains server-side.

Amplify Gen 3 is AWS’s current managed full-stack path for new web applications. It provisions PostgreSQL and a REST Data API with row-level security. AWS documents scheduled work as Lambda invoked by EventBridge Scheduler. [Amplify backend](https://docs.aws.amazon.com/amplify/latest/userguide/deploy-backend.html), [Data API and RLS](https://docs.aws.amazon.com/amplify/latest/userguide/backend-data-api.html), [scheduled Lambda](https://docs.aws.amazon.com/lambda/latest/dg/with-eventbridge-scheduler.html)

## Prerequisites

- An AWS account with billing alerts enabled.
- AWS CLI v2 with the amplifygen3 command available. Check with: aws amplifygen3 --help.
- Node.js 22 or newer and npm.
- Docker or Finch for the local Amplify backend.
- AWS SAM CLI for the scheduled Lambda/EventBridge stack.
- A data.gov.in API key for CPCB data. OpenAQ credentials are optional for the first release.
- A VAPID public/private key pair before enabling Web Push.

Use AWS IAM Identity Center or the AWS CLI browser sign-in flow. Do not create long-lived IAM access keys for the project.

~~~bash
aws --version
aws login
# Or, when using IAM Identity Center:
aws sso login
aws sts get-caller-identity
~~~

## Region

Prefer ap-south-1 (Mumbai) for an India-focused pilot only after confirming that Amplify Gen 3, its managed database, and the required deployment features are available to the account in that Region. AWS Amplify endpoints are listed for Mumbai, but Gen 3 backend capabilities may have a narrower rollout than the general Amplify service. If the full stack is unavailable, use a currently supported region and record that choice. Check the current [AWS Amplify endpoints](https://docs.aws.amazon.com/general/latest/gr/amplify.html) and the Amplify console/CLI before creating resources.

## Local application and backend

From the ClearAir project root:

1. Scaffold the React/Vite TypeScript app and install the dependencies in the implementation plan.
2. Start Docker or Finch.
3. Add the local Amplify full-stack backend:

~~~bash
aws amplifygen3 local init --type fullstack
~~~

4. Start the app and local backend:

~~~bash
aws amplifygen3 local run
~~~

The local command starts the backend, applies database migrations, and starts the application. It does not require AWS credentials after the local backend image has been downloaded. Keep local state and database credentials out of Git; Amplify creates local-only files and adds relevant exclusions.

## Data-source credentials

- Keep the data.gov.in API key and optional OpenAQ key on the server, never in Vite variables exposed to browser code.
- Keep the VAPID private key server-side; only the public key may be sent to the browser for subscription setup.
- Use different values for preview and production.
- Do not put keys in source files, commit them in .env files, or print them in logs.
- For deployed Amplify environment secrets, use the Amplify secret mechanism, for example:

~~~bash
aws amplifygen3 var set DATA_GOV_IN_API_KEY --secret
~~~

The CLI prompts for the value without placing it in shell history. Add OpenAQ and VAPID secrets the same way when those features are enabled. [Amplify secret handling](https://docs.aws.amazon.com/amplify/latest/userguide/environment-secrets.html)

## Scheduled ingestion stack

Keep scheduled data collection separate from browser code:

1. Define the Lambda function and EventBridge Scheduler target in AWS SAM or CloudFormation.
2. Give the function an execution role that can call the ClearAir Amplify backend in the same account/Region and write only the required environmental tables.
3. Scope the Amplify connection permission to the intended app environment/backend branch.
4. Provide the backend URL and publishable key to the function as configuration. Use AWS SigV4 from server code for privileged writes; never ship AWS credentials to the browser.
5. Define a 30-minute schedule, bounded retries, a dead-letter path for repeated failures, and a CloudWatch log group with retention.
6. Add an alarm when no successful snapshot has been written for 90 minutes.

The notification evaluator should run after a successful forecast update. Store subscriptions separately, validate registration/removal requests, deduplicate alerts, and enforce a cooldown so a user is not repeatedly notified for the same condition.

## Deploy to preview

After the app, schema migrations, and local flow are ready:

~~~bash
aws amplifygen3 deploy
~~~

This deploys the preview environment by default. Open the printed URL and validate the app and backend before production. Deploy production only when the working flow and AWS permissions are reviewed:

~~~bash
aws amplifygen3 deploy --env production
~~~

Do not enable a custom domain until the public data and notification experience have been reviewed. See [Amplify deployment](https://docs.aws.amazon.com/amplify/latest/userguide/getting-started.html).

## Cost and operations

- Set an AWS Budget alert before creating cloud resources.
- Keep the pilot geography and history bounded.
- Use provider call budgets and caching so user page loads never trigger repeated source API calls.
- Check Amplify database behavior, Lambda invocations, EventBridge schedules, and data-source quotas in the AWS console regularly.
- Keep structured logs free of API keys, exact user locations, and push endpoint secrets.
- Remove preview/test resources when they are no longer needed; review each deletion before confirming it.
