# ClearAir architecture diagram prompt

Copy the prompt below into a diagram tool with SVG or diagrams.net export. The [README](../../README.md#how-aws-supports-clearair) includes a smaller GitHub Mermaid view of the main request and refresh paths.

## Prompt

Create an editable, presentation-ready architecture diagram titled **ClearAir · Winter travel in Delhi**. Subtitle it **One trip answer for web and Apple Watch**. The audience is a technical reviewer and a product partner. In ten seconds they should see how a traveller gets a trip answer, how fresh data gets there and which services need additional setup.

Use a landscape 16:9 canvas, 2560 × 1440. Use official AWS architecture icons with readable service names beneath them. Use a white background, dark navy text, teal for the primary trip request, blue for scheduled data refresh, and dashed amber for delivery features that require configuration. Do not rely on colour alone. Use numbered headings, short verb labels and orthogonal arrows. Leave generous whitespace. Prefer one clear main diagram and a small inset over crossed connectors or tiny text. Keep text editable. No perspective, decorative clouds, invented logos or screenshots.

### 1 · A traveller checks a trip

Draw a boundary labelled **AWS Cloud · Asia Pacific (Mumbai) · ap-south-1**. Outside it place a browser and Apple Watch on the left, with external public data providers on the right. The iPhone companion is a setup guide beside the watch. It does not relay every request.

Across the middle draw the primary request path in bold teal.

- Browser → AWS Lambda Function URL → Next.js web Lambda → Amazon API Gateway HTTP API → Public API Lambda.
- Browser → separate Amazon S3 web assets bucket for hashed static files. The browser renders the map. Keep this bucket visibly separate from the private data archive.
- Apple Watch → the same API Gateway directly. The public web and Watch trip endpoint is GET /v1/trip. Group GET /v1/air/live and GET /v1/winter, /city and /shelters under public reads, with the last two shown as children of /v1/winter.
- Public API Lambda reads the latest Amazon DynamoDB AirSnapshots record and the private S3 shelter report for relevant requests. Show the planner inside the Lambda as shared TypeScript rules for route samples, air quality, visibility and cold. Draw a branch to Amazon Location Service for road geometry. Label the fallback “Estimated route”.
- Place one compact output annotation alongside the clients, “Trip AQI · time outside · visibility · feels like”. Responses travel back along the request path. Avoid duplicate return arrows.

### 2 · Refresh the data once for everyone

Use a blue lane beneath the main request. Draw two Amazon EventBridge scheduled rules.

- Every 30 minutes → Air ingestion Lambda. It fetches CPCB and DPCC observations via data.gov.in and OpenAQ, CAMS and weather via Open-Meteo, and optional NASA FIRMS detections. AWS Systems Manager Parameter Store supplies encrypted provider keys. Write the latest snapshot and seven-day compact history to DynamoDB AirSnapshots. Write archived snapshots to the private S3 bucket under snapshots/ with 30-day expiration.
- Daily at 09:00 IST → Shelter ingestion Lambda. It fetches the Delhi Urban Shelter Improvement Board occupancy report and writes winter/shelters.json to the same private S3 bucket. Caption it “Last reported occupancy · call to confirm”. Keep this object outside the snapshot expiration rule.
- Depict provider data flowing through ingestion. Never draw a direct provider-to-browser connection or claim there is a sensor at every park.

### 3 · Pairing and check-ins

Add a small inset above the main path. Show Amazon Cognito authorizing protected API Gateway routes. Public air, trip and shelter reads bypass sign-in. Pairing starts and polls through the public handler. The authenticated settings Lambda approves a pairing code and manages confirmed contacts using DynamoDB. The web app hands off rounded trip pins and travel mode. Show departure reminders and trip position matching inside the watch boundary.

Draw a separate path from the watch through API Gateway to the settings Lambda for POST /v1/checkin/alert. From that function, draw **dashed amber** arrows to Amazon SES email and optional Amazon SNS mobile push, then to confirmed contacts. Label this branch **Delivery requires configuration and device verification**. Do not show a guaranteed rescue, an SMS service or a live emergency dispatch integration.

### 4 · Operations and application events

Add a narrow footer for Amazon CloudWatch logs, data age, API latency, failures and alarms. Label AWS CDK as the provisioning tool for the Web, App and Data stacks, outside the runtime arrows.

If space allows, include a separate small panel for signed-in trip and alert events. Trips and Alerts Lambdas publish to an EventBridge event bus. Two SQS queues with dead-letter queues feed a realtime publisher for AWS AppSync Events and an alert notifier for optional SNS push. Keep this separate from the public GET /v1/trip and the direct check-in handler. If it makes the primary path hard to read, place this panel on a second page.

### Delivery and review

Provide the editable source, SVG and a 2× PNG. Include a three-item legend for requests, scheduled updates and conditional delivery. Ensure the main path reads at laptop width. Confirm there is no CloudFront in the active web path, no Amplify, no generative AI service, no real-time bed inventory and no invented counts, costs or availability guarantees. Do not include account IDs, secrets or personal locations.

## Check the drawing against the implementation

- [Web hosting](../../cloud/lib/web-stack.ts) and [stage configuration](../../cloud/cdk.json)
- [API routes, event rules, permissions and alarms](../../cloud/lib/app-stack.ts)
- [Identity, storage and retention](../../cloud/lib/data-stack.ts)
- [Public handler](../../cloud/functions/app/public.ts) and [contact safety handler](../../cloud/functions/app/safety.ts)
- [Watch behaviour](../../watch/README.md) and [deployment notes](../PROGRESS.md)
