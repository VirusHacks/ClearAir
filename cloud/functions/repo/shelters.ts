/** Reads winter/shelters.json (written daily by shelter-ingest), cached for 10 minutes. */
import { GetObjectCommand, S3Client } from "@aws-sdk/client-s3";
import type { ShelterData } from "../../../lib/cold/shelters";

const TTL_MS = 10 * 60_000;

export function s3Shelters(bucket: string, key = "winter/shelters.json", s3 = new S3Client({})) {
  let cache: { at: number; data: ShelterData | null } | null = null;
  return async (): Promise<ShelterData | null> => {
    if (cache && Date.now() - cache.at < TTL_MS) return cache.data;
    try {
      const res = await s3.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
      const data = JSON.parse((await res.Body?.transformToString()) ?? "null") as ShelterData | null;
      cache = { at: Date.now(), data };
      return data;
    } catch (err) {
      if ((err as { name?: string }).name === "NoSuchKey") {
        cache = { at: Date.now(), data: null };
        return null;
      }
      throw err;
    }
  };
}
