/**
 * Open-Meteo: CAMS atmospheric-composition model (PM2.5 / PM10, hourly, ~4 day
 * forecast), current weather and the hourly fog inputs (visibility, humidity,
 * weather code). Free, no API key.
 *
 * This is MODEL output on a coarse grid, not a measurement. It is used for:
 * - zones with no fresh ground station nearby (labelled "modelled"), and
 * - the 24 h forecast shape, scaled to each zone's current value.
 *
 * Attribution required: "CAMS ENSEMBLE data provider" + Open-Meteo.
 * Docs: https://open-meteo.com/en/docs/air-quality-api
 */
import type { GeoPoint } from "../../../types/api";
import type { ColdForecast, ColdHour, FogForecast, FogHour, LiveWeather } from "../../../types/live";
import { type FetchFn, getJson, isFiniteNumber } from "../http";

export const OPEN_METEO_AQ_URL = "https://air-quality-api.open-meteo.com/v1/air-quality";
export const OPEN_METEO_WEATHER_URL = "https://api.open-meteo.com/v1/forecast";

export interface ModelSeriesPoint {
  /** ISO hour, UTC. */
  time: string;
  pm25: number;
  pm10: number;
}

export interface ModelPointResult {
  /** Model value for the current hour. */
  current: (ModelSeriesPoint & { gases?: Partial<Record<"no2" | "so2" | "o3" | "co", number>> }) | null;
  /** Hourly values from the current hour onward (up to 24 h). */
  hourly: ModelSeriesPoint[];
}

interface AqResponse {
  current?: {
    time?: string;
    pm2_5?: number | null;
    pm10?: number | null;
    nitrogen_dioxide?: number | null;
    sulphur_dioxide?: number | null;
    ozone?: number | null;
    carbon_monoxide?: number | null;
  };
  hourly?: { time?: string[]; pm2_5?: (number | null)[]; pm10?: (number | null)[] };
}

/** Open-Meteo returns naive ISO times in the requested timezone; we request GMT. */
const utc = (t: string) => (t.endsWith("Z") ? t : t.length === 16 ? `${t}:00Z` : `${t}Z`);

function parseAq(body: AqResponse, now: Date): ModelPointResult {
  const c = body.current;
  const gases: Partial<Record<"no2" | "so2" | "o3" | "co", number>> = {};
  if (c) {
    if (isFiniteNumber(c.nitrogen_dioxide)) gases.no2 = c.nitrogen_dioxide;
    if (isFiniteNumber(c.sulphur_dioxide)) gases.so2 = c.sulphur_dioxide;
    if (isFiniteNumber(c.ozone)) gases.o3 = c.ozone;
    if (isFiniteNumber(c.carbon_monoxide)) gases.co = c.carbon_monoxide;
  }
  const current =
    c && c.time && isFiniteNumber(c.pm2_5) && isFiniteNumber(c.pm10)
      ? { time: new Date(utc(c.time)).toISOString(), pm25: c.pm2_5, pm10: c.pm10, ...(Object.keys(gases).length ? { gases } : {}) }
      : null;
  const h = body.hourly;
  const hourly: ModelSeriesPoint[] = [];
  const start = now.getTime() - 3600_000;
  if (h?.time && h.pm2_5 && h.pm10) {
    h.time.forEach((t, i) => {
      const pm25 = h.pm2_5?.[i];
      const pm10 = h.pm10?.[i];
      const time = new Date(utc(t));
      if (!isFiniteNumber(pm25) || !isFiniteNumber(pm10) || Number.isNaN(time.getTime())) return;
      if (time.getTime() < start) return;
      hourly.push({ time: time.toISOString(), pm25, pm10 });
    });
  }
  return { current, hourly: hourly.slice(0, 25) };
}

/** CAMS PM2.5 / PM10 for many points in one request (Open-Meteo accepts coordinate lists). */
export async function fetchModelPoints(
  points: readonly GeoPoint[],
  fetchFn: FetchFn,
  now: Date = new Date(),
): Promise<ModelPointResult[]> {
  if (points.length === 0) return [];
  const params = new URLSearchParams({
    latitude: points.map((p) => p.lat.toFixed(4)).join(","),
    longitude: points.map((p) => p.lon.toFixed(4)).join(","),
    current: "pm2_5,pm10,nitrogen_dioxide,sulphur_dioxide,ozone,carbon_monoxide",
    hourly: "pm2_5,pm10",
    forecast_days: "2",
    timezone: "GMT",
  });
  const body = await getJson<AqResponse | AqResponse[]>(fetchFn, `${OPEN_METEO_AQ_URL}?${params}`, { timeoutMs: 15_000 });
  const list = Array.isArray(body) ? body : [body];
  if (list.length !== points.length) throw new Error(`expected ${points.length} points, got ${list.length}`);
  return list.map((b) => parseAq(b, now));
}

interface WeatherResponse {
  hourly?: {
    time?: string[];
    visibility?: (number | null)[];
    relative_humidity_2m?: (number | null)[];
    weather_code?: (number | null)[];
  };
  current?: {
    time?: string;
    temperature_2m?: number;
    wind_speed_10m?: number;
    wind_direction_10m?: number;
    relative_humidity_2m?: number;
    precipitation?: number;
    surface_pressure?: number;
    cloud_cover?: number;
  };
}

const FOG_LABEL = "Open-Meteo weather model forecast (visibility, humidity, weather code)";
const FOG_HOURS = 25;

/**
 * Hourly fog inputs from the current hour on (up to 25 h). Visibility comes
 * from the weather forecast API: the air-quality API does not provide it.
 * Returns null when the response has no hourly block.
 */
export function parseFogForecast(body: WeatherResponse, point: GeoPoint, now: Date): FogForecast | null {
  const h = body.hourly;
  if (!h?.time || h.time.length === 0) return null;
  const start = now.getTime() - 3600_000;
  const num = (v: number | null | undefined) => (isFiniteNumber(v) ? v : null);
  const hourly: FogHour[] = [];
  h.time.forEach((t, i) => {
    const time = new Date(utc(t));
    if (Number.isNaN(time.getTime()) || time.getTime() < start) return;
    const visibility = num(h.visibility?.[i]);
    hourly.push({
      time: time.toISOString(),
      visibilityM: visibility === null ? null : Math.round(visibility),
      humidity: num(h.relative_humidity_2m?.[i]),
      weatherCode: num(h.weather_code?.[i]),
    });
  });
  if (hourly.length === 0) return null;
  return {
    kind: "forecast",
    source: "open-meteo",
    label: FOG_LABEL,
    issuedAt: now.toISOString(),
    at: { lat: point.lat, lon: point.lon },
    hourly: hourly.slice(0, FOG_HOURS),
  };
}

function parseWeather(body: WeatherResponse, point: GeoPoint): LiveWeather {
  const c = body.current;
  if (!c?.time || !isFiniteNumber(c.temperature_2m) || !isFiniteNumber(c.wind_speed_10m) || !isFiniteNumber(c.wind_direction_10m)) {
    throw new Error("weather response incomplete");
  }
  return {
    temperature: Math.round(c.temperature_2m * 10) / 10,
    windSpeed: Math.round(c.wind_speed_10m * 10) / 10,
    windFrom: Math.round(c.wind_direction_10m),
    observedAt: new Date(utc(c.time)).toISOString(),
    ...(isFiniteNumber(c.relative_humidity_2m) ? { humidity: Math.round(c.relative_humidity_2m) } : {}),
    ...(isFiniteNumber(c.precipitation) ? { precipitation: Math.round(c.precipitation * 10) / 10 } : {}),
    ...(isFiniteNumber(c.surface_pressure) ? { pressure: Math.round(c.surface_pressure) } : {}),
    ...(isFiniteNumber(c.cloud_cover) ? { cloudCover: Math.round(c.cloud_cover) } : {}),
    at: { lat: point.lat, lon: point.lon },
  };
}

/**
 * Current temperature and 10 m wind (m/s, direction it blows FROM) at one
 * point, plus the hourly fog forecast, in one request.
 */
export async function fetchWeatherAndFog(point: GeoPoint, fetchFn: FetchFn, now: Date = new Date()): Promise<{ weather: LiveWeather; fog: FogForecast | null }> {
  const params = new URLSearchParams({
    latitude: point.lat.toFixed(4),
    longitude: point.lon.toFixed(4),
    current: "temperature_2m,wind_speed_10m,wind_direction_10m,relative_humidity_2m,precipitation,surface_pressure,cloud_cover",
    hourly: "visibility,relative_humidity_2m,weather_code",
    forecast_days: "2",
    wind_speed_unit: "ms",
    timezone: "GMT",
  });
  const body = await getJson<WeatherResponse>(fetchFn, `${OPEN_METEO_WEATHER_URL}?${params}`);
  return { weather: parseWeather(body, point), fog: parseFogForecast(body, point, now) };
}

/** Current temperature and 10 m wind (m/s, direction it blows FROM) at one point. */
export async function fetchWeather(point: GeoPoint, fetchFn: FetchFn): Promise<LiveWeather> {
  return (await fetchWeatherAndFog(point, fetchFn)).weather;
}

// ---------------------------------------------------------------- Cold (winter safety)

interface ColdResponse {
  hourly?: { time?: string[]; temperature_2m?: (number | null)[]; apparent_temperature?: (number | null)[]; wind_speed_10m?: (number | null)[] };
}

const IST_MS = 5.5 * 3600_000;
const HOUR_MS = 3600_000;

/** The coming night in IST: before 08:00 the current one, otherwise 18:00 today to 08:00 tomorrow. */
function nightWindow(now: Date): [number, number] {
  const ist = now.getTime() + IST_MS;
  const midnight = Math.floor(ist / 86_400_000) * 86_400_000 - IST_MS;
  const hour = (ist % 86_400_000) / HOUR_MS;
  return hour < 8
    ? [Math.floor(now.getTime() / HOUR_MS) * HOUR_MS, midnight + 8 * HOUR_MS]
    : [midnight + 18 * HOUR_MS, midnight + 32 * HOUR_MS];
}

/**
 * One series per district from the current hour (up to 25 h), and tonight's
 * minimum. Values are rounded to 0.1; a missing value stays null.
 */
export function parseColdForecast(body: ColdResponse | ColdResponse[], points: { id: string; at: GeoPoint }[], now: Date): ColdForecast {
  const list = Array.isArray(body) ? body : [body];
  if (list.length !== points.length) throw new Error(`expected ${points.length} points, got ${list.length}`);
  const start = Math.floor(now.getTime() / HOUR_MS) * HOUR_MS;
  const [from, to] = nightWindow(now);
  const r1 = (v: number | null | undefined) => (isFiniteNumber(v) ? Math.round(v * 10) / 10 : null);
  return {
    kind: "forecast",
    source: "open-meteo",
    issuedAt: now.toISOString(),
    points: points.map((p, k) => {
      const h = list[k].hourly ?? {};
      const hourly: ColdHour[] = [];
      const night: number[] = [];
      (h.time ?? []).forEach((t, i) => {
        const time = Date.parse(utc(t));
        const tempC = r1(h.temperature_2m?.[i]);
        if (time >= from && time <= to && tempC !== null) night.push(tempC);
        if (time < start || hourly.length >= 25) return;
        hourly.push({ time: new Date(time).toISOString(), tempC, feelsLikeC: r1(h.apparent_temperature?.[i]), windMs: r1(h.wind_speed_10m?.[i]) });
      });
      return { id: p.id, at: p.at, hourly, minTonightC: night.length ? Math.min(...night) : null };
    }),
  };
}

/** Cold for several points in one request. Only district centres are sent, never a person's location. */
export async function fetchColdForecast(points: { id: string; at: GeoPoint }[], fetchFn: FetchFn, now: Date = new Date()): Promise<ColdForecast> {
  const params = new URLSearchParams({
    latitude: points.map((p) => p.at.lat.toFixed(3)).join(","),
    longitude: points.map((p) => p.at.lon.toFixed(3)).join(","),
    hourly: "temperature_2m,apparent_temperature,wind_speed_10m",
    forecast_days: "2",
    wind_speed_unit: "ms",
    timezone: "GMT",
  });
  return parseColdForecast(await getJson<ColdResponse | ColdResponse[]>(fetchFn, `${OPEN_METEO_WEATHER_URL}?${params}`), points, now);
}
