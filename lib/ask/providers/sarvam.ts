/**
 * Sarvam AI (demo mode): Saaras for speech to text and Bulbul for speech, the
 * models Dubash measured on Hinglish and Indian voices. Request shapes follow
 * Dubash's backend/translator/src/voice.py. Bodies are never logged.
 */
import type { AskLang } from "../types";
import { pcmToWav, readWav } from "../wav";
import { ProviderError, type Listener, type Speaker } from "./types";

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
