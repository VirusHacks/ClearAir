/** Minimal WAV reading and writing for 16-bit PCM: enough to check a question's length and wrap raw speech. */

export interface WavInfo {
  sampleRate: number;
  channels: number;
  bitsPerSample: number;
  seconds: number;
}

const ascii = (b: Uint8Array, at: number, n: number) => String.fromCharCode(...b.subarray(at, at + n));

/** Reads a RIFF/WAVE header; null when the bytes are not 16-bit PCM WAV. */
export function readWav(bytes: Uint8Array): WavInfo | null {
  if (bytes.length < 44 || ascii(bytes, 0, 4) !== "RIFF" || ascii(bytes, 8, 4) !== "WAVE") return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let at = 12;
  let fmt: Omit<WavInfo, "seconds"> | null = null;
  while (at + 8 <= bytes.length) {
    const id = ascii(bytes, at, 4);
    const size = view.getUint32(at + 4, true);
    if (id === "fmt " && at + 24 <= bytes.length) {
      const format = view.getUint16(at + 8, true);
      fmt = { channels: view.getUint16(at + 10, true), sampleRate: view.getUint32(at + 12, true), bitsPerSample: view.getUint16(at + 22, true) };
      if (format !== 1 || fmt.bitsPerSample !== 16 || !fmt.channels || !fmt.sampleRate) return null;
    } else if (id === "data") {
      if (!fmt) return null;
      const length = Math.min(size, bytes.length - at - 8);
      return { ...fmt, seconds: length / (fmt.sampleRate * fmt.channels * 2) };
    }
    at += 8 + size + (size % 2);
  }
  return null;
}

/** Wraps 16-bit little-endian mono PCM in a WAV header. */
export function pcmToWav(pcm: Uint8Array, sampleRate: number): Uint8Array {
  const out = new Uint8Array(44 + pcm.length);
  const view = new DataView(out.buffer);
  const write = (at: number, s: string) => [...s].forEach((c, i) => (out[at + i] = c.charCodeAt(0)));
  write(0, "RIFF");
  view.setUint32(4, 36 + pcm.length, true);
  write(8, "WAVE");
  write(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  write(36, "data");
  view.setUint32(40, pcm.length, true);
  out.set(pcm, 44);
  return out;
}

/** Speech from a provider as a WAV file: kept as is when it already is one, wrapped when it is raw PCM. */
export function asWav(bytes: Uint8Array, mimeType: string): Uint8Array {
  if (readWav(bytes)) return bytes;
  const rate = Number(/rate=(\d+)/.exec(mimeType)?.[1] ?? 24000);
  return pcmToWav(bytes, rate);
}
