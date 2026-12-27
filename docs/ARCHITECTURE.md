# How ClearAir works

The [system diagram](../README.md#how-aws-supports-clearair) shows the deployed services in Mumbai. Three [AWS CDK stacks](../cloud/bin/clearair.ts) support the Delhi prototype.

| Stack | Responsibility | Where to look |
| --- | --- | --- |
| ClearAir-prod-Web | A Lambda Function URL serves Next.js and district packs. S3 serves hashed static assets. The browser draws the city. | [Web stack](../cloud/lib/web-stack.ts) |
| ClearAir-prod-App | API Gateway routes requests to Lambda. Scheduled jobs refresh air and shelter data. Amazon Location provides road routes. The Ask function answers questions and reads warnings aloud. | [Application stack](../cloud/lib/app-stack.ts) |
| ClearAir-prod-Data | Cognito handles sign-in and pairing challenges. DynamoDB holds account state and air snapshots. A private S3 bucket stores archived snapshots, shelter reports and saved recordings of spoken warnings (7 days). | [Data stack](../cloud/lib/data-stack.ts) |

## From a place to a trip

The website forwards trip requests to the [public API](../app/api/trip/route.ts). The [planner](../lib/plan) combines route samples with station evidence and forecast visibility. If routing fails, the planner can use an estimated straight line. The city renderer uses dated map extracts. Its moving vehicles and pedestrians are illustrative.

The [winter service](../lib/cold/handler.ts) combines district forecasts and daily shelter reports. A shelter without verified coordinates stays in the directory and has no distance or map pin. Reported occupancy can change before arrival.

## Ask and Listen

`POST /v1/ask` takes typed text or a short WAV recording. The [handler](../lib/ask/handler.ts) runs five steps within 24 seconds: listen (speech to text), understand (a JSON request from a fixed schema), act (ClearAir's own trip and winter services), phrase (AI wording, for Hindi trip answers only, kept only if every number checks out) and speak. Each step tries Sarvam first, then Gemini; demo mode puts Claude on Bedrock first for understanding. Safety words, medical questions and help for someone outside are routed in code, whatever the model said. The Map tab sends what its screen shows, and [map answers](../lib/ask/map.ts) are assembled from those values.

`POST /v1/speak` takes a warning's kind (a district's cold tonight, or a trip), never text. [Fixed templates](../lib/speak/warnings.ts) write the sentence from current data. The recording is cached by a hash of the voice and the text, in memory and then in S3, so each warning is paid for once. The [web routes](../app/api/ask/route.ts) behave the same locally and forward to the API when `AEROSCOPE_API_URL` is set. The watch calls `/v1/ask` directly with dictated text.

Nothing about the person is stored: logs and metrics carry the step, provider, error name and counts only. [AI policy](AI_POLICY.md)

## Watch and alerts

Public lookups work without signing in. Account actions require authentication. The [Watch companion](../watch/README.md) can schedule reminders locally. Contact alerts use a [separate delivery path](../cloud/functions/app/safety.ts) and require configured providers and confirmed recipients.

See [deployment instructions](AWS_SETUP.md), [data credits](../README.md#data-and-credits) and [release limits](RELEASE.md). Older Aura diagrams in this directory describe the predecessor system.
