# How ClearAir uses AI

ClearAir helps people decide how to travel and where to find warmth in Delhi's winter, including people sleeping outside and the volunteers who help them. A wrong answer can send someone to the wrong place on a cold night. This policy says where AI may help and how each use is checked. Every rule here is enforced in code; the file that enforces it is named.

## What AI may do

| Job | Where | Why AI |
| --- | --- | --- |
| Understand a typed or spoken question in Hindi, Hinglish or English | `lib/ask/intent.ts` | Fixed rules can't read "Kashmiri gate ke paas rain basera" |
| Transcribe and speak | `lib/ask/providers/` | Many users can't easily type or read forms |
| Word a **Hindi trip answer** from ClearAir's facts | `lib/ask/handler.ts` (`aiWords`) | The trip screens' sentences exist only in English |
| Review answers offline, on test questions | `scripts/ask-review.mts` | Catches meaning errors no rule can see |

## What AI must never do

- **Produce a number.** AQI, distances, bed counts, temperatures and times come from the trip planner and the DUSIB and Open-Meteo data. AI wording is used only when every number in it matches those facts (`verify.ts`, `numbersCheckOut`).
- **Change what a fact means.** "23 of 280 beds used last night" never becomes "23 beds free". Words like free, available, safe, guaranteed, medicine and their Hindi forms are refused unless the facts themselves use them (`claimsNotInFacts`).
- **Decide a safety outcome.** Danger words always get the emergency answer with 112. Medicine questions get the medical answer with 112 and no advice. A question about someone else outside gets the help answer with 14461 and 112. All of these are decided in code, whatever a model said (`soundsLikeDanger`, `soundsMedical`, `soundsLikeSomeoneOutside`).
- **Word shelter, cold or help answers.** These use fixed English and Hindi text. The offline review found AI wording mixing up distances and bed counts between shelters; the data won.
- **Guess a place.** Places resolve only against ClearAir's landmarks, metro stations and districts; an unknown name is reported (`places.ts`).
- **Store or log a question, a recording or a place.** Logs and metrics record only the step, the provider, the error name and counts.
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

Baseline on 2026-12-27 (`standard` mode): 95/95 understood, 86/86 places, 39/39 language, all safety cases passed, 0 misleading, p50 0.29 s, p90 1.2 s.

## Changing AI behaviour

Any change to a prompt, a provider, a guard or where AI words answers must:
1. pass `npm test`, and
2. pass `npm run ask:review`, with the report linked in the pull request.

A new AI feature must update this policy first, naming its job, its guard and its review cases.
