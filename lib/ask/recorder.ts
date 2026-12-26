"use client";

/**
 * The browser side of a spoken question: microphone → 16 kHz mono 16-bit WAV,
 * encoded on the device so Gemini and Sarvam both accept it without any
 * server-side conversion. The recording lives only in memory until it is sent.
 */
import { ASK_MAX_AUDIO_SECONDS } from "./config";
import { pcmToWav } from "./wav";

const RATE = 16000;

export interface Recording {
  /** Stops and returns base64 WAV, or null when nothing usable was captured. */
  stop(): Promise<string | null>;
  /** Stops and throws the audio away. */
  cancel(): void;
}

export const canRecord = () =>
  typeof window !== "undefined" && !!navigator.mediaDevices?.getUserMedia && !!(window.AudioContext ?? (window as unknown as { webkitAudioContext?: unknown }).webkitAudioContext);

/** Averages input samples into 16 kHz 16-bit PCM. */
function toPcm16(chunks: Float32Array[], inputRate: number): Uint8Array {
  const total = chunks.reduce((n, c) => n + c.length, 0);
  const input = new Float32Array(total);
  chunks.reduce((at, c) => (input.set(c, at), at + c.length), 0);
  const ratio = inputRate / RATE;
  const length = Math.floor(total / ratio);
  const out = new DataView(new ArrayBuffer(length * 2));
  for (let i = 0; i < length; i++) {
    const start = Math.floor(i * ratio);
    const end = Math.min(total, Math.floor((i + 1) * ratio)) || start + 1;
    let sum = 0;
    for (let j = start; j < end; j++) sum += input[j];
    const v = Math.max(-1, Math.min(1, sum / (end - start)));
    out.setInt16(i * 2, v < 0 ? v * 0x8000 : v * 0x7fff, true);
  }
  return new Uint8Array(out.buffer);
}

function base64(bytes: Uint8Array): string {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

/**
 * Starts recording. `onLimit` fires when the 20-second limit is reached;
 * the caller then calls stop(). `onProgress` reports a 0–1 loudness for the
 * meter and the seconds recorded so far.
 */
export async function startRecording(onLimit: () => void, onProgress?: (level: number, seconds: number) => void): Promise<Recording> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
  const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new Ctx();
  const source = ctx.createMediaStreamSource(stream);
  // ScriptProcessor is deprecated but runs everywhere, Safari included, with no extra module to load.
  const node = ctx.createScriptProcessor(4096, 1, 1);
  const chunks: Float32Array[] = [];
  let samples = 0;
  let done = false;
  node.onaudioprocess = (e) => {
    if (done) return;
    const data = e.inputBuffer.getChannelData(0);
    chunks.push(new Float32Array(data));
    samples += data.length;
    if (onProgress) {
      let peak = 0;
      for (let i = 0; i < data.length; i += 16) peak = Math.max(peak, Math.abs(data[i]));
      onProgress(Math.min(1, peak * 1.6), samples / ctx.sampleRate);
    }
    if (samples / ctx.sampleRate >= ASK_MAX_AUDIO_SECONDS) {
      done = true;
      onLimit();
    }
  };
  source.connect(node);
  node.connect(ctx.destination);

  const release = () => {
    done = true;
    node.disconnect();
    source.disconnect();
    stream.getTracks().forEach((t) => t.stop());
    void ctx.close();
  };
  return {
    async stop() {
      const rate = ctx.sampleRate;
      release();
      const seconds = Math.min(samples / rate, ASK_MAX_AUDIO_SECONDS);
      if (seconds < 0.4) return null;
      const pcm = toPcm16(chunks, rate);
      return base64(pcmToWav(pcm.subarray(0, Math.floor(RATE * ASK_MAX_AUDIO_SECONDS) * 2), RATE));
    },
    cancel: release,
  };
}
