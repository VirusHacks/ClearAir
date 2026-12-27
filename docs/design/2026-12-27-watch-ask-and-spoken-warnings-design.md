# Ask on the Watch, and warnings read aloud

Date: 2026-12-27 · Status: approved by the user in conversation (approaches A + A)

## Why

Many ClearAir users don't read alerts or type easily. Two additions bring the existing AI voice to them:
the watch can be asked a question by voice, and the cold and air warnings on the website can be heard
in Hindi or English.

## Goals

- **Ask on the Watch.** watchOS dictation turns speech into text; the watch sends it to the existing
  `POST /v1/ask` with the location rounded to 3 decimals; it shows the reply and can play the spoken answer.
- **Warnings read aloud.** A "Listen" button on the cold warning (Shelter screen) and on the trip answer
  card. `POST /v1/speak` takes only *which* warning, the district or trip, and the language. The server
  writes the sentence from its own current data and has it spoken.

## Non-goals / anti-goals

- No free-form text to speech: the server never reads text the caller sent (it would be a free voice
  service on ClearAir's bill and a way to put words in ClearAir's mouth).
- No AI wording in warnings: fixed English/Hindi templates and numbers from the forecast and planner.
- The watch never sends audio or its exact location; nothing is stored or logged beyond counts.
- Report sorting is dropped for now (there are no user reports to sort).

## Approaches considered

- Watch: **A. watch dictation + text to `/v1/ask` (chosen)** — no microphone permission, small requests;
  B. record audio on the watch — better Hinglish but large uploads and a mic permission.
- Warnings: **A. server builds and speaks the warning (chosen)**; B. pre-recorded clips — no live numbers;
  C. the phone's built-in voice — Hindi voice missing or poor on many phones.

## Design

`lib/speak/` (shared by the Next route and the Lambda):
- `parseSpeakBody`: `{ kind: "cold", district, lang }` or `{ kind: "trip", from, to, mode, leave?, lang }`.
- `coldWarning(cold, district, lang)` and `tripWarning(answer, lang)`: fixed templates, rounded numbers,
  always end with the helpline for cold.
- `speakResponse(body, deps)`: builds the text, looks it up in the cache by SHA-256 of
  (voice settings, language, text), otherwise asks the speaker chain (Sarvam, then Gemini — no private
  content, so the backup is fine) within a time budget, stores the result, and returns
  `{ text, lang, audio, cached, engine }`. If speech fails, it returns 503 with the text so the screen can
  still show it.
- Cache: S3 `speech/` prefix in the existing private bucket, expired after 7 days, plus a small in-memory
  cache per Lambda instance. Locally: memory only.

AWS: `POST /v1/speak` on the Ask function (same keys and role), its own throttle (5 rps, burst 10),
metrics `SpeakServed`, `SpeakCached`, `SpeakUnavailable`, an alarm on unavailable, a dashboard line.

Web: a `Listen` button (`components/plan/Listen.tsx`) that plays the returned WAV, shows the text, and
handles loading, failure and stop. The Next route `/api/speak` forwards to the API or answers locally.

Watch: `AskAPI` in AeroscopeKit (`POST v1/ask`, `speak: true`, 30 s timeout, location rounded) with
decoding tests; an `AskView` page with a dictation text field, the reply, a Play button (AVAudioPlayer)
and failure states; reachable from Home.

## Left to the builder

Exact copy wording within the rules above; cache size; button placement details.
