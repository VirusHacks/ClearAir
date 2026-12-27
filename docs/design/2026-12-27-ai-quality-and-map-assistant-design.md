# AI quality, privacy and the Map assistant

**Status:** decisions approved by the owner on 2026-12-27. Builds on Ask ClearAir (commit `f989b4d`).

## Why

Ask ClearAir works, but three things are missing before it can be trusted at scale. Questions from vulnerable people go to Google's free tier. The number check catches invented numbers but not wrong meanings, such as "23 beds are free" when the data says 23 were used. And there is no repeatable measure of quality. Separately, people land on the Map tab, where Ask isn't available, and 213 of 383 DUSIB shelters still have no map pin.

The aim is to treat AI as part of the product, with a written policy, runtime guards, offline measurement, monitoring without content, and human approval for every data change.

## Principles (the AI policy)

- AI may **understand** a question, **word** an answer from ClearAir's facts, **choose** a map action from a fixed list, and **suggest** data for a person to approve.
- AI must never produce a number, judge safety, promise a bed, give medical advice, store or log a question or recording, guess a place outside ClearAir's catalogue, or map where people sleep rough.
- Providers that keep data in India come first. Google is a backup only.
- Every AI feature is measured offline before it ships and monitored by counts, never by content.

## 1. Privacy and meaning guards

**Decision:** Sarvam first, with Gemini as backup.

- New default mode `standard`: Sarvam Saaras v4 listens, `sarvam-105b` understands and words (reasoning off, strict JSON schema), and Sarvam Bulbul v3 speaks. Gemini is behind each step, so a question reaches Google only when Sarvam fails. Each answer names its engines.
- `demo` puts Claude on Bedrock first for understanding and wording, then Sarvam, then Gemini. `free` keeps the Gemini-only, zero-cost path for local development.
- Cost: about ₹0.7 per spoken answer and about ₹0.1 per typed answer (Sarvam pay-as-you-go, December 2026).
- **Meaning guard:** sensitive words (free, available, vacant, empty, safe, guaranteed, medicine, diagnosis, and Hindi equivalents such as खाली, उपलब्ध, सुरक्षित, दवा) are allowed in the AI's wording only when the facts contain them. Otherwise fixed wording is used.
- The panel's privacy line names Sarvam (India), with Google as backup.

## 2. Offline answer review

**Decision:** a second model reviews: Claude on Bedrock once billing works, Gemini until then. Test questions only, never real users' questions.

- About 120 test questions in `lib/ask/eval/`, covering intents × English / Hindi / Hinglish, misspelt places, unknown places, missing details, medical, emergency, help, injection attempts, and map questions once step 3 lands. Each has expected outcomes: intent, places, card kind, and must-say / must-not-say rules.
- The runner uses the real providers and test data (fixtures), so the facts are known. Each answer is graded by rules (intent, place, numbers, meaning guard, helpline) and by the reviewer model, which compares the reply with its facts for meaning errors.
- The report gives understanding accuracy, place accuracy, meaning-error rate, fixed-wording rate, fallback rate, p50 and p90 time, and estimated rupees per answer. It is written as Markdown and JSON, and a run fails when it crosses the thresholds.
- It runs on demand (`npm run ask:review`) and can be scheduled; it doesn't run on every commit, because it calls paid APIs.

## 3. Map assistant

**Decision:** all four jobs: move the map by voice, read out what's around, find the cleanest air nearby, and "is it okay to stay here?".

- A mic button on the right of the Map tab opens the Ask panel as a sheet, with the current view as context: district, the place in view, and up to 12 nearby places with their kind, distance, direction, AQI and temperature. These values come from what the screen already shows; the person's own location is never sent.
- New intents: map actions (walk to an on-screen place, set a filter, switch the camera), around, cleanest, and stay. The server returns an action from a fixed list, and the map's own controls carry it out.
- Ranking (cleanest) and the stay rules (the existing mask and jacket thresholds) are computed in code; the AI only words the result.

## 4. Shelter-location job with a local review page

**Decision:** approvals happen on a development-only review page.

- The job proceeds in stages:
  1. Copy pins from sibling shelters that already have one.
  2. AI turns a messy name into a searchable place.
  3. Look it up on OpenStreetMap Nominatim (1 request per second, with attribution).
  4. AI judges each candidate: district match and plausible type.
- Output: `data/shelter-location-suggestions.json`, with the evidence, a confidence level and the reason for each suggestion.
- Review page `/dev/shelters` (development only): one-click approve or reject, recorded with the date in `data/shelter-location-reviews.json`. Only approved pins are merged into `data/delhi-shelter-locations.json`.
- Runs when DUSIB adds shelters (`npm run shelters:suggest`); no AI output reaches users unreviewed.

## Out of scope

Predicting bed availability, risk or health scores for individuals, recognising people in photos, mapping where people sleep rough, AI-decided alerts, and storing user questions for training.
