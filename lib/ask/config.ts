/**
 * Ask ClearAir: settings shared by the website route, the Lambda and tests.
 *
 * Three modes, chosen by ASK_MODE:
 *   standard (default): Sarvam, an Indian provider, listens, understands, words
 *                       and speaks. Gemini is behind each step, so a question
 *                       reaches Google only when Sarvam fails.
 *   demo:               Claude on Amazon Bedrock (India profile) understands
 *                       and words, then Sarvam, then Gemini; Sarvam voices.
 *   free:               Gemini only, at no cost, for local development.
 * The answer says which engine did each step.
 *
 * The AI only turns a question into a request and turns ClearAir's answer into
 * a spoken sentence. Every number comes from the planner and the shelter data.
 */

export type AskMode = "free" | "standard" | "demo";

/** A typed question: enough for "Rajiv Chowk se India Gate, ek ghante baad metro se". */
export const ASK_MAX_TEXT_CHARS = 300;
/** A spoken question: 20 s of 16 kHz mono 16-bit WAV is 640 KB (about 850 KB as base64). */
export const ASK_MAX_AUDIO_SECONDS = 20;
export const ASK_MIN_AUDIO_SECONDS = 0.3;
export const ASK_MAX_AUDIO_BASE64 = 1_100_000;
/** The whole JSON body, with room for the audio. */
export const ASK_MAX_BODY_BYTES = 1_200_000;
/** The spoken reply stays short: it is read aloud on a phone in the cold. */
export const ASK_MAX_REPLY_CHARS = 420;
/** Shelters named in a reply (the screen lists more). */
export const ASK_SHELTERS_IN_REPLY = 3;

/**
 * The whole answer must fit in this, inside the Lambda's 28 s and API Gateway's
 * 30 s: every provider attempt gets at most what is left, and with too little
 * left the answer goes out without speech, or as "unavailable", instead of
 * the function timing out.
 */
export const ASK_TOTAL_BUDGET_MS = 24_000;
/** Too little time to be worth starting a provider call. */
export const ASK_MIN_ATTEMPT_MS = 1_500;

/** Each provider call gets this long before the next one in the chain is tried. */
export const ASK_STEP_TIMEOUT_MS = { listen: 9000, understand: 9000, phrase: 7000, speak: 9000 } as const;

export interface AskConfig {
  mode: AskMode;
  keys: { gemini?: string; sarvam?: string };
  /** Each list is tried in order: the free tier often answers 503 "high demand" for one model while another is fine. */
  gemini: { models: string[]; ttsModels: string[]; voice: string };
  sarvam: { sttModel: string; llmModel: string; ttsModel: string; speaker: string };
  bedrock: { model: string; region: string };
}

export const ASK_DEFAULTS = {
  gemini: { models: ["gemini-3.5-flash-lite", "gemini-flash-lite-latest"], ttsModels: ["gemini-3.8-flash-lite-tts", "gemini-3.8-flash-tts"], voice: "Kore" },
  // The models Dubash measured on Indian speech (Saaras for Hinglish, Bulbul for Indian voices).
  sarvam: { sttModel: "saaras:v4", llmModel: "sarvam-105b", ttsModel: "bulbul:v3", speaker: "shubh" },
  // The India-only inference profile keeps questions inside India.
  bedrock: { model: "in.anthropic.claude-haiku-5-5", region: "ap-south-1" },
} as const;

const clean = (v: string | undefined) => (v && v.trim() ? v.trim() : undefined);
/** "a, b" → ["a", "b"]; unset → the default list. */
const list = (v: string | undefined, fallback: readonly string[]) => {
  const items = (v ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  return items.length ? items : [...fallback];
};

/** "demo" and "free" when asked for; otherwise the private default, "standard". */
export const askMode = (v: string | undefined): AskMode => (clean(v) === "demo" ? "demo" : clean(v) === "free" ? "free" : "standard");

/** Settings from the environment; keys are passed separately (env locally, SSM on AWS). */
export function askConfigFromEnv(env: Readonly<Record<string, string | undefined>>, keys: AskConfig["keys"]): AskConfig {
  return {
    mode: askMode(env.ASK_MODE),
    keys: { gemini: clean(keys.gemini), sarvam: clean(keys.sarvam) },
    gemini: {
      models: list(env.ASK_GEMINI_MODELS, ASK_DEFAULTS.gemini.models),
      ttsModels: list(env.ASK_GEMINI_TTS_MODELS, ASK_DEFAULTS.gemini.ttsModels),
      voice: clean(env.ASK_GEMINI_VOICE) ?? ASK_DEFAULTS.gemini.voice,
    },
    sarvam: {
      sttModel: clean(env.ASK_SARVAM_STT_MODEL) ?? ASK_DEFAULTS.sarvam.sttModel,
      llmModel: clean(env.ASK_SARVAM_LLM_MODEL) ?? ASK_DEFAULTS.sarvam.llmModel,
      ttsModel: clean(env.ASK_SARVAM_TTS_MODEL) ?? ASK_DEFAULTS.sarvam.ttsModel,
      speaker: clean(env.ASK_SARVAM_SPEAKER) ?? ASK_DEFAULTS.sarvam.speaker,
    },
    bedrock: {
      model: clean(env.ASK_BEDROCK_MODEL) ?? ASK_DEFAULTS.bedrock.model,
      region: clean(env.ASK_BEDROCK_REGION) ?? clean(env.AWS_REGION) ?? ASK_DEFAULTS.bedrock.region,
    },
  };
}
