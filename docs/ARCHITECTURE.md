# How ClearAir works

The [system diagram](../README.md#how-aws-supports-clearair) shows the deployed services in Mumbai. Three [AWS CDK stacks](../cloud/bin/clearair.ts) support the Delhi prototype.

| Stack | Responsibility | Where to look |
| --- | --- | --- |
| ClearAir-prod-Web | A Lambda Function URL serves Next.js and district packs. S3 serves hashed static assets. The browser draws the city. | [Web stack](../cloud/lib/web-stack.ts) |
| ClearAir-prod-App | API Gateway routes requests to Lambda. Scheduled jobs refresh air and shelter data. Amazon Location provides road routes. | [Application stack](../cloud/lib/app-stack.ts) |
| ClearAir-prod-Data | Cognito handles sign-in and pairing challenges. DynamoDB holds account state and air snapshots. A private S3 bucket stores archived snapshots and shelter reports. | [Data stack](../cloud/lib/data-stack.ts) |

## From a place to a trip

The website forwards trip requests to the [public API](../app/api/trip/route.ts). The [planner](../lib/plan) combines route samples with station evidence and forecast visibility. If routing fails, the planner can use an estimated straight line. The city renderer uses dated map extracts. Its moving vehicles and pedestrians are illustrative.

The [winter service](../lib/cold/handler.ts) combines district forecasts and daily shelter reports. A shelter without verified coordinates stays in the directory and has no distance or map pin. Reported occupancy can change before arrival.

## Watch and alerts

Public lookups work without signing in. Account actions require authentication. The [Watch companion](../watch/README.md) can schedule reminders locally. Contact alerts use a [separate delivery path](../cloud/functions/app/safety.ts) and require configured providers and confirmed recipients.

See [deployment instructions](AWS_SETUP.md), [data credits](../README.md#data-and-credits) and [release limits](RELEASE.md). Older Aura diagrams in this directory describe the predecessor system.
