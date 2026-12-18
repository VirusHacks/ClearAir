/** Delhi metro stations, bundled from data/delhi-metro.json (scripts/delhi/fetch-metro.ts). */
import metro from "../../data/delhi-metro.json";
import type { MetroStation } from "./types";

export const DELHI_METRO: readonly MetroStation[] = metro.stations;
