/**
 * Development: DUSIB shelters for the Next.js winter routes, read at most once
 * a day and kept in .cache/winter/shelters.json (git-ignored) with its dates.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import locationsFile from "../../data/delhi-shelter-locations.json";
import { createShelterLoader } from "./shelter-loader";
import type { ShelterData } from "./shelters";

const FILE = join(process.cwd(), ".cache/winter/shelters.json");

export const SHELTER_LOCATIONS = locationsFile.locations as unknown as Record<number, { lat: number; lon: number } | null>;

export const localShelters = createShelterLoader({
  read: async () => JSON.parse(await readFile(FILE, "utf8")) as ShelterData,
  write: async (data) => {
    await mkdir(dirname(FILE), { recursive: true });
    await writeFile(FILE, JSON.stringify(data));
  },
  fetchFn: fetch,
  locations: SHELTER_LOCATIONS,
});
