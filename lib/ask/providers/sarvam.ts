/**
 * Sarvam AI, an Indian provider and ClearAir's first choice: Saaras for speech
 * to text and Bulbul for speech (the models Dubash measured on Hinglish and
 * Indian voices; request shapes follow Dubash's voice.py), and sarvam-105b for
 * understanding and wording. Bodies are never logged.
 */
import type { AskLang } from "../types";
import { pcmToWav, readWav } from "../wav";
import { ProviderError, type Listener, type Speaker, type Thinker } from "./types";

const BASE = "https://api.sarvam.ai";
const SAMPLE_RATE = 24000;

async function call(name: string, path: string, init: RequestInit): Promise<unknown> {
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, { ...init, cache: "no-store" });
  } catch (err) {
    throw new ProviderError(name, null, `${name} request failed: ${(err as Error)?.name ?? "Error"}`);
  }
  if (!res.ok) throw new ProviderError(name, res.status, `${name} HTTP ${res.status}`);
  return res.json().catch(() => {
    throw new ProviderError(name, 200, `${name} returned unreadable JSON`);
  });
}

export function sarvamListener(key: string, model: string): Listener {
  const name = `Sarvam (${model})`;
  return {
    name,
    async transcribe(wav, _hint, signal) {
      const form = new FormData();
      form.append("file", new Blob([wav as BlobPart], { type: "audio/wav" }), "question.wav");
      form.append("model", model);
      form.append("mode", "transcribe");
      // Detect: people don't always speak the language the app is set to.
      form.append("language_code", "unknown");
      const body = (await call(name, "/speech-to-text", { method: "POST", headers: { "api-subscription-key": key }, body: form, signal })) as { transcript?: unknown };
      return typeof body.transcript === "string" ? body.transcript.trim() : "";
    },
  };
}

export function sarvamSpeaker(key: string, model: string, speaker: string): Speaker {
  const name = `Sarvam (${model})`;
  return {
    name,
    async speak(text, lang: AskLang, signal) {
      const body = (await call(name, "/text-to-speech", {
        method: "POST",
        headers: { "api-subscription-key": key, "content-type": "application/json" },
        body: JSON.stringify({
          text,
          language_code: lang === "hi" ? "hi-IN" : "en-IN",
          model,
          speaker,
          speech_sample_rate: SAMPLE_RATE,
          output_audio_codec: "wav",
        }),
        signal,
      })) as { audios?: unknown };
      const audios = Array.isArray(body.audios) ? body.audios.filter((a): a is string => typeof a === "string") : [];
      if (!audios.length) throw new ProviderError(name, 200, `${name} returned no audio`);
      const files = audios.map((a) => new Uint8Array(Buffer.from(a, "base64")));
      if (files.length === 1) return files[0];
      // Several pieces: join their samples into one file.
      const pcm = files.map((f) => (readWav(f) ? f.subarray(44) : f));
      const joined = new Uint8Array(pcm.reduce((n, p) => n + p.length, 0));
      pcm.reduce((at, p) => (joined.set(p, at), at + p.length), 0);
      return pcmToWav(joined, SAMPLE_RATE);
    },
  };
}

interface ChatResponse {
  choices?: { message?: { content?: string | null }; finish_reason?: string }[];
}

/**
 * sarvam-105b through Sarvam's chat completions API. Reasoning is switched
 * off (`reasoning_effort: null`): with it on, the model spends hundreds of
 * tokens thinking about a one-line request and answers in seconds, not 0.5 s.
 */
export function sarvamThinker(key: string, model: string): Thinker {
  const name = `Sarvam (${model})`;
  async function chat(system: string, user: string, signal: AbortSignal, extra: Record<string, unknown>): Promise<string> {
    const body = (await call(name, "/v1/chat/completions", {
      method: "POST",
      headers: { "api-subscription-key": key, "content-type": "application/json" },
      body: JSON.stringify({
        model,
        reasoning_effort: null,
        max_tokens: 500,
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
        ...extra,
      }),
      signal,
    })) as ChatResponse;
    const choice = body.choices?.[0];
    const content = choice?.message?.content?.trim();
    if (!content || choice?.finish_reason === "length") throw new ProviderError(name, 200, `${name} gave no complete answer (${choice?.finish_reason ?? "empty"})`);
    return content;
  }
  /**
   * One retry inside Sarvam before the chain moves on to Google: an answer that
   * runs on past its token limit, a rate limit or a server error is usually
   * fine the second time, and the question stays with the Indian provider.
   */
  async function chatWithRetry(system: string, user: string, signal: AbortSignal, extra: Record<string, unknown>): Promise<string> {
    try {
      return await chat(system, user, signal, extra);
    } catch (err) {
      const retry = err instanceof ProviderError && (err.status === 200 || err.status === 429 || (err.status ?? 0) >= 500);
      if (!retry || signal.aborted) throw err;
      // A rate limit needs a moment; a runaway answer can retry at once.
      if ((err as ProviderError).status === 429) await new Promise((r) => setTimeout(r, 800));
      // A little randomness breaks the occasional loop that ran past the limit.
      return chat(system, user, signal, { ...extra, temperature: Math.max(0.2, Number(extra.temperature ?? 0)) });
    }
  }
  return {
    name,
    async json(system, user, schema, signal) {
      const text = await chatWithRetry(system, user, signal, {
        temperature: 0,
        response_format: { type: "json_schema", json_schema: { name: "clearair_request", schema, strict: true } },
      });
      try {
        // Some answers still arrive inside a ```json fence.
        return JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, "")) as unknown;
      } catch {
        throw new ProviderError(name, 200, `${name} returned unreadable JSON`);
      }
    },
    text: (system, user, signal) => chatWithRetry(system, user, signal, { temperature: 0.3 }),
  };
}
