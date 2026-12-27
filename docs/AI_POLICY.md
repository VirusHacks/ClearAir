# How ClearAir uses AI

ClearAir helps people decide how to travel and where to find warmth in Delhi's winter, including people sleeping outside and the volunteers who help them. A wrong answer can send someone to the wrong place on a cold night. This policy says where AI may help and how each use is checked. Every rule here is enforced in code; the file that enforces it is named.

## What AI may do

| Job | Where | Why AI |
| --- | --- | --- |
| Understand a typed or spoken question in Hindi, Hinglish or English | `lib/ask/intent.ts` | Fixed rules can't read "Kashmiri gate ke paas rain basera" |
| Transcribe and speak | `lib/ask/providers/` | Many users can't easily type or read forms |
| **Read warnings aloud**: tonight's cold in a district, and the trip answer, in Hindi or English | `lib/speak/` | Some people can't read the warning; the voice is AI, the words are ClearAir's own |
| Answer questions **on the Apple Watch** | `watch/AeroscopeKit/.../AskAPI.swift` | watchOS dictation gives the text; the same `/v1/ask` answers it |
| Word a **Hindi trip answer** from ClearAir's facts | `lib/ask/handler.ts` (`aiWords`) | Joined-up speech is easier to follow than separate lines. ClearAir's own Hindi sentences are the fallback, and are used whenever the wording drops the air category, the mask advice or the leaving time |
| Choose a **Map tab action** from a fixed list: walk to a place, filter, camera, what's around, cleanest air, "can I stay here" | `lib/ask/map.ts` | Moving a 3D map by voice is far easier than its controls, especially on a phone |
| Review answers offline, on test questions | `scripts/ask-review.mts` | Catches meaning errors no rule can see |
| **Suggest** map pins for DUSIB shelters that have none | `scripts/shelters/suggest.mts`, `lib/cold/shelter-match.ts` | Names like "Porta Cabin-1, Dangal Maidan Parking near Town Hall Chandni Chowk" need reading, not matching |

## What AI must never do

- **Produce a number.** AQI, distances, bed counts, temperatures and times come from the trip planner and the DUSIB and Open-Meteo data. AI wording is used only when every number in it matches those facts (`verify.ts`, `numbersCheckOut`).
- **Change what a fact means.** "23 of 280 beds used last night" never becomes "23 beds free". Words like free, available, safe, guaranteed, medicine and their Hindi forms are refused unless the facts themselves use them (`claimsNotInFacts`).
- **Decide a safety outcome.** Danger words always get the emergency answer with 112. Medicine questions get the medical answer with 112 and no advice. A question about someone else outside gets the help answer with 14461 and 112. All of these are decided in code, whatever a model said (`soundsLikeDanger`, `soundsMedical`, `soundsLikeSomeoneOutside`).
- **Word shelter, cold or help answers.** These use fixed English and Hindi text. The offline review found AI wording mixing up distances and bed counts between shelters; the data won.
- **Guess a place.** Places resolve only against ClearAir's landmarks, metro stations and districts; an unknown name is reported (`places.ts`).
- **Word a map answer or rank air.** On the Map tab the screen sends what it already shows (place names, kinds, distances, directions, AQI, the district forecast). Code assembles every map answer from those values, so it matches the cards beside it. "Cleanest air" names a place only when it is at least 20 AQI cleaner than where the person is; station-based readings aren't more precise than that. "Can I stay here?" applies the mask (AQI 201+) and layers (feels like 10°C or less) rules and never says "safe". The model sees only place names and kinds, never readings, distances or coordinates.
- **Read text it was sent.** `POST /v1/speak` takes only which warning (a district, or a trip's points and mode) and the language; the server writes the sentence from its own data with fixed templates (`lib/speak/warnings.ts`) and refuses a body with `text`. It can't be used as a free voice service or made to say anything else.
- **Store or log a question, a recording or a place.** Logs and metrics record only the step, the provider, the error name and counts.
- **Put a shelter pin in front of users without a person's approval.** The shelter job only suggests: siblings on the same site first (no AI), then AI turns the name into a search, OpenStreetMap finds candidates, and AI picks one or none. Code drops anything outside Delhi, as broad as a neighbourhood, or not yet built, and never rates a road, a stop, a station named after a landmark, or a landmark the shelter is only beside as "high". A person approves each pin on `/dev/shelters` (development only); decisions are committed with their date in `data/shelter-location-reviews.json`, and an approved pin is used only where DUSIB gives none (`lib/cold/shelter-locations.ts`).
- **Map where people sleep rough, score individuals, recognise people or decide alerts.**

## Where questions go

| Mode | First choice | Backup | Use |
| --- | --- | --- | --- |
| `standard` (default) | Sarvam AI, India: Saaras, `sarvam-105b`, Bulbul | Google Gemini, only if Sarvam fails after one retry | Everyday |
| `demo` | Claude on Amazon Bedrock, India profile, then Sarvam | Gemini | Recording the demo video |
| `free` | Google Gemini free tier | — | Local development only |

Every answer names the engine that did each step. Google's free tier may use requests to improve its products, which is why it is never the default.

## How quality is measured

`npm run ask:review` sends about 95 invented questions through the real providers against fixed test data. Rules check the intent, places, language and safety wording. A second model, different from the writer, checks every AI-worded reply against its facts. A release must pass:

- 90% of cases pass every rule check
- every emergency, medical and help case passes
- at most 2% of AI-worded replies judged misleading
- 90th-percentile time under 4 s for a typed answer

The review runs weekly in CI (`.github/workflows/ask-review.yml`) and before any change to prompts, providers or guards. It never uses real users' questions.

Baseline on 2026-12-27 (`standard` mode, 117 questions including 22 on the Map tab): 117/117 understood, 90/90 places, 45/45 language, every map action correct, all safety cases passed, 0 misleading, 116 of 117 answered by Sarvam, p50 0.41 s, p90 1.4 s.

## Running in production

Built in for spoken warnings: a 20 s budget; recordings cached by a hash of the voice and text (memory, then S3 `speech/`, expired after 7 days), so a warning is paid for once; a limit of 5 a second (bursts of 10); the `SpeakUnavailable` alarm; when speech fails the text still comes back and is shown.

Built in for Ask: one 24 s budget per answer (inside the Lambda's 28 s), so a slow provider ends in a clear "unavailable" or a text answer without speech, never a timeout; one retry inside Sarvam before the Google backup; a public limit of 2 questions a second (bursts of 5); alarms when questions go unanswered (`AskUnavailable`) or go to the Google backup (`AskBackupUsed`), with a dashboard graph; logs and metrics carry no question, recording or place; `deploy.sh` warns when the provider keys are missing.

Before going live:
1. Store the provider keys in SSM (`cloud/README.md`): without them every question is unavailable.
2. Use a Sarvam plan whose rate limit fits real traffic: a rate-limited question goes to the Google backup.
3. Add `SARVAM_API_KEY` and `GEMINI_API_KEY` as GitHub secrets so the weekly review runs.
4. Review the suggested shelter pins on `/dev/shelters` and commit the decisions.
5. Demo mode only: Claude on Bedrock needs a valid payment method on the AWS account.

## Changing AI behaviour

Any change to a prompt, a provider, a guard or where AI words answers must:
1. pass `npm test`, and
2. pass `npm run ask:review`, with the report linked in the pull request.

A new AI feature must update this policy first, naming its job, its guard and its review cases.
