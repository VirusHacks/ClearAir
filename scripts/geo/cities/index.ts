/** Geography pipeline cities, by id: `node scripts/geo/<script>.ts <city>`. */
import { DELHI_DISTRICT_PACKS, DELHI_GEO } from "./delhi.ts";
import { MUMBAI_GEO } from "./mumbai.ts";
import type { GeoCityConfig } from "./types.ts";

export const GEO_CITIES: Readonly<Record<string, GeoCityConfig>> = { mumbai: MUMBAI_GEO, delhi: DELHI_GEO, ...DELHI_DISTRICT_PACKS };

/** The city named by the first command-line argument; exits with usage otherwise. */
export function cityFromArgs(argv: readonly string[] = process.argv.slice(2)): GeoCityConfig {
  const city = GEO_CITIES[argv[0] ?? ""];
  if (!city) {
    console.error(`usage: node scripts/geo/<script>.ts <${Object.keys(GEO_CITIES).join("|")}> [...]`);
    process.exit(2);
  }
  return city;
}
