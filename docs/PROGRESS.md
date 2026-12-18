# ClearAir Build Progress

Each stage appends one entry when it finishes: what was done, what changed from the plan and why, known issues, and what the next stage must know. Newest last.

## Stage 1: Separate ClearAir from Aura in AWS (done, 2026-12-18)

- Every deployed AWS name comes from `PROJECT` in `cloud/lib/config.ts`: `ClearAir-<stage>-*` stacks; `clearair-<stage>-*` tables, functions, alarms, Cognito clients and buckets; `CLEARAIR/<stage>` metrics; `/clearair/<stage>/*` SSM keys; the `clearair-cdk/` asset prefix. The CDK entry point is `cloud/bin/clearair.ts`.
- `cdk synth` (with `AWS_ACCOUNT_ID` set) produces only `ClearAir-prod-Data` and `ClearAir-prod-App`; Web appears once the website bundle exists. 113/113 cloud tests pass.
- **Unchanged on purpose (wire names):** the `x-aeroscope-client` header, the `aeroscope` AppSync namespace, the `aeroscopeAlert` push key, the `AeroScope.*` event names and the `AEROSCOPE_*` env vars. Changing them would break the watch and the website; revisit in Stage 6.
- `.env.local` and `cloud/.deploy.env` were copied from Aura (both git-ignored). `AEROSCOPE_API_URL` is commented out because it pointed at Aura's live API; ClearAir runs its own pipeline locally.
- **Before the first deploy (Stage 7):** create the S3 bucket `clearair-assets-<account>-ap-south-1`, put the three API keys in SSM under `/clearair/prod/`, and set `webUrl` in `cloud/cdk.json` (it is `http://localhost:3000` until the website exists).
