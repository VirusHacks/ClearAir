/** Shelter map points taken from DUSIB's own detail pages, once. */
export interface LocationFile {
  source: string;
  downloadedAt: string;
  /** nsid → point, or null when DUSIB gives none we can trust. */
  locations: Record<number, { lat: number; lon: number } | null>;
  /** Shelters without a trusted point: listed by district, never pinned. */
  unmatched: number[];
}

/** A point shared by more than this many shelters is a placeholder (an office), not a shelter. */
const MAX_SHARED = 3;

export function toLocationFile(found: Record<number, { lat: number; lon: number } | null>, downloadedAt: Date): LocationFile {
  const key = (p: { lat: number; lon: number }) => `${p.lat},${p.lon}`;
  const uses = new Map<string, number>();
  for (const p of Object.values(found)) if (p) uses.set(key(p), (uses.get(key(p)) ?? 0) + 1);
  const locations: LocationFile["locations"] = {};
  const unmatched: number[] = [];
  for (const [id, p] of Object.entries(found).sort((a, b) => Number(a[0]) - Number(b[0]))) {
    const ok = p && (uses.get(key(p)) ?? 0) <= MAX_SHARED ? p : null;
    locations[Number(id)] = ok;
    if (!ok) unmatched.push(Number(id));
  }
  return { source: "DUSIB night shelter pages (map location)", downloadedAt: downloadedAt.toISOString().slice(0, 10), locations, unmatched };
}
