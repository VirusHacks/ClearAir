/**
 * Geographic extent of the Delhi pilot area: central Delhi, about 10 × 10 km
 * around Connaught Place, ITO and Mandi House, to the Yamuna in the east.
 * Shared by the offline geography pipeline (scripts/geo) and the app.
 * Chosen on 2026-12-18 so at least 3 live CPCB / DPCC stations fall inside
 * (docs/PROGRESS.md, Stage 3).
 */
import { createProjection } from "./projection.ts";

/** Everything drawn, and where buildings are extracted. */
export const DELHI_GEO_BOUNDS = { minLat: 28.585, maxLat: 28.675, minLon: 77.18, maxLon: 77.282 } as const;

/** Projection origin: the centre of the box. */
export const DELHI_ORIGIN = { lat: 28.63, lon: 77.231 } as const;

const P = createProjection(DELHI_ORIGIN, DELHI_GEO_BOUNDS);

export const delhiToWorld = P.toWorld;
export const delhiToGeo = P.toGeo;
export const DELHI_WORLD = P.world;
