/**
 * Daily at 09:00 IST: DUSIB's night-shelter occupancy (one public page) →
 * winter/shelters.json in the archive bucket, merged with the shelter map
 * points from data/delhi-shelter-locations.json. When DUSIB is down or its page
 * changes, the previous copy stays in place (the API shows its age) and the
 * run fails visibly. Personal contacts on DUSIB's page are never stored.
 */
import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import locationsFile from "../../../data/delhi-shelter-locations.json";
import { fetchShelterReport } from "../../../lib/cold/dusib";
import { mergeShelters, type ShelterData } from "../../../lib/cold/shelters";
import type { GeoPoint } from "../../../types/api";
import { log, metric } from "../shared/log";

export const SHELTERS_KEY = "winter/shelters.json";

export async function ingestShelters(o: { fetchFn: typeof fetch; put: (d: ShelterData) => Promise<void>; locations: Record<number, GeoPoint | null>; now: Date }): Promise<ShelterData> {
  const data = mergeShelters(await fetchShelterReport(o.fetchFn), o.locations, o.now.toISOString());
  await o.put(data);
  return data;
}

const s3 = new S3Client({});

export async function handler() {
  const bucket = process.env.ARCHIVE_BUCKET;
  if (!bucket) throw new Error("ARCHIVE_BUCKET is not set");
  try {
    const data = await ingestShelters({
      fetchFn: fetch,
      locations: locationsFile.locations as unknown as Record<number, GeoPoint | null>,
      now: new Date(),
      put: async (d) => {
        await s3.send(new PutObjectCommand({ Bucket: bucket, Key: SHELTERS_KEY, Body: JSON.stringify(d), ContentType: "application/json" }));
      },
    });
    metric("ShelterIngestSuccess", 1);
    metric("SheltersListed", data.shelters.length);
    log.info("Shelter report stored", { reportedAt: data.reportedAt, shelters: data.shelters.length });
    return { reportedAt: data.reportedAt, shelters: data.shelters.length };
  } catch (err) {
    metric("ShelterIngestFailures", 1);
    log.error("Shelter report not updated; keeping the previous copy", { error: (err as Error).name });
    throw err;
  }
}
