/**
 * Distance and direction words for the map, with no map or store imports so
 * the server (lib/ask/map.ts, also in Lambda) and the Map tab share them.
 */

/** "<25 m", "240 m", "1.3 km". */
export function distanceLabel(m: number) {
  return m < 25 ? "<25 m" : m < 995 ? Math.round(m / 10) * 10 + " m" : (m / 1000).toFixed(1) + " km";
}

/** One of eight directions from the camera's heading, in English or Hindi. */
export function relativeDirection(bearing: number, heading: number, lang: "en" | "hi") {
  const sector = Math.round(((bearing - heading + 720) % 360) / 45) % 8;
  return (lang === "hi"
    ? ["आगे", "आगे दाएँ", "दाएँ", "पीछे दाएँ", "पीछे", "पीछे बाएँ", "बाएँ", "आगे बाएँ"]
    : ["ahead", "ahead right", "right", "behind right", "behind", "behind left", "left", "ahead left"])[sector];
}

export type ExploreFilter = "explore" | "parks" | "sights" | "transit" | "shelters";
