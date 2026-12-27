/** Map contexts for tests and the offline review: what the Map tab sends with a question. */

/** South Delhi around District Park Nanakpura, as the Map tab showed it. */
export const SOUTH_VIEW = {
  district: { id: "south-delhi", name: "South Delhi" },
  point: { lat: 28.578, lon: 77.177 },
  here: { name: "District Park Nanakpura", aqi: 349, tempC: 17, feelsLikeC: 18, lowTonightC: 15 },
  places: [
    { id: "p-nanakpura", name: "District Park Nanakpura", kind: "park", metres: 12, turn: 0, aqi: 349, tempC: 17 },
    { id: "g-moti-bagh", name: "Gurudwara Moti Bagh Sahib", kind: "sight", metres: 240, turn: -90, aqi: 339, tempC: 17 },
    { id: "p-smriti", name: "Smriti Vatika", kind: "park", metres: 300, turn: -45, aqi: 341, tempC: 17 },
    { id: "s-vishweshwaraiah", name: "Sir M. Vishweshwaraiah Moti Bagh", kind: "sight", metres: 700, turn: 45, aqi: 355, tempC: 17 },
    { id: "p-tikona", name: "Tikona Park", kind: "park", metres: 710, turn: 44, aqi: 336, tempC: 17 },
    { id: "m-moti-bagh", name: "Moti Bagh", kind: "transit", metres: 950, turn: 170, aqi: 350, tempC: 17 },
    { id: "h-safdarjung", name: "Safdarjung Hospital", kind: "hospital", metres: 1800, turn: 120, aqi: 360, tempC: 17 },
  ],
  filter: "explore",
  camera: "aerial",
};
