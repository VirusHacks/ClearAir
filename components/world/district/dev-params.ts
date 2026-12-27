export type DevViewMode = "aerial" | "street";
export type DevQuality = "high" | "medium" | "low";

export type DevMapParams = {
  view?: DevViewMode;
  hour?: number;
  quality?: DevQuality;
  spot?: string;
  lang?: "en" | "hi";
};

/**
 * Development-only URL parameters for reproducible visual inspection and screenshots:
 * `?view=aerial|street&hour=0..23&quality=high|medium|low&spot=india-gate|street|shelter|<road>&lang=en|hi`
 *
 * Always returns an empty object outside `NODE_ENV === "development"`, so production
 * builds ignore every override.
 */
export function parseDevParams(search: string, nodeEnv: string | undefined = process.env.NODE_ENV): DevMapParams {
  if (nodeEnv !== "development") return {};
  const params = new URLSearchParams(search);
  const out: DevMapParams = {};

  const view = params.get("view");
  if (view === "aerial" || view === "street") out.view = view;

  const hourRaw = params.get("hour");
  if (hourRaw !== null && hourRaw.trim() !== "") {
    const h = Number(hourRaw);
    if (Number.isInteger(h) && h >= 0 && h <= 23) out.hour = h;
  }

  const quality = params.get("quality");
  if (quality === "high" || quality === "medium" || quality === "low") out.quality = quality;

  const spot = params.get("spot")?.trim();
  if (spot) out.spot = spot;

  const lang = params.get("lang");
  if (lang === "en" || lang === "hi") out.lang = lang;

  return out;
}

export function readBrowserDevParams(): DevMapParams {
  if (typeof window === "undefined") return {};
  return parseDevParams(window.location.search, process.env.NODE_ENV);
}
