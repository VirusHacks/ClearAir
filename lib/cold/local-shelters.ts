/**
 * Development: DUSIB shelters for the Next.js winter routes, read at most once
 * a day and kept in .cache/winter/shelters.json (git-ignored) with its dates.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { SHELTER_LOCATIONS } from "./shelter-locations";
import { createShelterLoader } from "./shelter-loader";
import type { ShelterData } from "./shelters";

const FILE = join(process.cwd(), ".cache/winter/shelters.json");

export { SHELTER_LOCATIONS };

export const localShelters = createShelterLoader({
  read: async () => JSON.parse(await readFile(FILE, "utf8")) as ShelterData,
  write: async (data) => {
    await mkdir(dirname(FILE), { recursive: true });
    await writeFile(FILE, JSON.stringify(data));
  },
  fetchFn: fetch,
  locations: SHELTER_LOCATIONS,
});
