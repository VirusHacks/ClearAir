/**
 * Reads DUSIB at most once a day and always has an answer: a fresh copy, or
 * the last good one with its own dates (the response shows its age), or null
 * when there has never been one. Storage is injected: a local file in
 * development, S3 in the cloud.
 */
import type { GeoPoint } from "../../types/api";
import type { FetchFn } from "../live-data/http";
import { fetchShelterReport } from "./dusib";
import { mergeShelters, withLocations, type ShelterData } from "./shelters";

export const SHELTER_REFRESH_MS = 24 * 3600_000;

export interface ShelterStore {
  read(): Promise<ShelterData | null>;
  write(data: ShelterData): Promise<void>;
  fetchFn: FetchFn;
  locations: Record<number, GeoPoint | null>;
}

export function createShelterLoader(store: ShelterStore) {
  let inFlight: Promise<ShelterData | null> | null = null;
  return async function load(now: Date): Promise<ShelterData | null> {
    // A stored copy also takes pins approved since it was saved.
    const saved = await store.read().catch(() => null);
    const stored = saved && withLocations(saved, store.locations);
    if (stored && now.getTime() - Date.parse(stored.fetchedAt) < SHELTER_REFRESH_MS) return stored;
    inFlight ??= (async () => {
      try {
        const fresh = mergeShelters(await fetchShelterReport(store.fetchFn), store.locations, now.toISOString());
        await store.write(fresh).catch(() => undefined);
        return fresh;
      } catch {
        // DUSIB down or its page changed: the last good copy carries its own age.
        return stored;
      } finally {
        inFlight = null;
      }
    })();
    return inFlight;
  };
}
