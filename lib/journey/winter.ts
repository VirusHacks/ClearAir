import { hazeDensity, particleCount } from "../design/tokens";

export const WINTER_VISIBILITY_M = 100;
export function winterAir(pm: number | null, visibility: number | null, illustrate: boolean) {
  const metres = illustrate ? WINTER_VISIBILITY_M : visibility;
  // Beer–Lambert extinction at 5% contrast. One map unit spans ten metres.
  return {
    unknown: pm === null,
    haze: hazeDensity(pm),
    particles: particleCount(pm),
    mist: metres === null ? 0 : 30 / Math.max(25, metres),
  };
}
