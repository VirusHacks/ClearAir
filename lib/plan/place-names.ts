/** Hindi names for the places a trip can start or end at: metro stations and the pilot landmarks. */
import metroHi from "../../data/delhi-metro-hi.json";
import type { Lang } from "../cold/copy";

const LANDMARK_HI: Readonly<Record<string, string>> = {
  "Connaught Place": "कनॉट प्लेस", "India Gate": "इंडिया गेट", ITO: "आईटीओ", "Mandi House": "मंडी हाउस",
  "Khan Market": "खान मार्केट", "Lodhi Garden": "लोधी गार्डन", "Karol Bagh": "करोल बाग", "Chandni Chowk": "चाँदनी चौक",
};
const NAMES: Readonly<Record<string, string>> = { ...metroHi.names, ...LANDMARK_HI };

/** The Hindi name, or null when ClearAir has none. */
export const placeNameHi = (name: string): string | null => NAMES[name] ?? null;

/** The place's name for the screen language; an unknown name stays as written. */
export const placeTitle = (name: string, lang: Lang): string => (lang === "hi" ? NAMES[name] ?? name : name);
