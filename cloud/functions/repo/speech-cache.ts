/**
 * Spoken warnings, kept in the private bucket under speech/<sha256>.wav for 7
 * days (a lifecycle rule), so the same warning is recorded once across every
 * Lambda instance. Keys are hashes of the voice and the text: nothing about
 * the person who asked is in the key, the object or its metadata.
 */
import { GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import type { SpeechCache } from "../../../lib/speak/handler";

export const SPEECH_PREFIX = "speech/";
const ENGINE_META = "engine";

export function s3SpeechCache(bucket: string, s3 = new S3Client({})): SpeechCache {
  const key = (k: string) => `${SPEECH_PREFIX}${k}.wav`;
  return {
    async get(k) {
      try {
        const res = await s3.send(new GetObjectCommand({ Bucket: bucket, Key: key(k) }));
        const bytes = await res.Body?.transformToByteArray();
        if (!bytes?.length) return null;
        return { wav: bytes, engine: res.Metadata?.[ENGINE_META] ?? "cached" };
      } catch (err) {
        if ((err as { name?: string }).name === "NoSuchKey") return null;
        throw err;
      }
    },
    async put(k, { wav, engine }) {
      await s3.send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: key(k),
          Body: wav,
          ContentType: "audio/wav",
          // S3 metadata is ASCII: provider names like "Sarvam (bulbul:v3)" are.
          Metadata: { [ENGINE_META]: engine.replace(/[^\x20-\x7e]/g, "") },
        }),
      );
    },
  };
}
