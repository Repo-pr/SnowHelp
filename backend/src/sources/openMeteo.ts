import type { District, ForecastSeries, WeatherSource } from './types';
import { istLocalToIso, nowIst } from '../lib/time';

/**
 * Open-Meteo forecast adapter (https://open-meteo.com).
 * Free, no API key, JSON. Data licence CC BY 4.0: credited in the app and docs/SOURCES.md.
 * Fetches 3 days of hourly snowfall, temperature, wind and surface pressure
 * for the district's reference point, plus 7 past days of surface pressure, which the
 * storm warning uses to learn the usual daily pressure swing (see lib/pressure.ts).
 */
const SOURCE = 'Open-Meteo forecast';
export const PAST_DAYS = 7;

interface OpenMeteoResponse {
  elevation?: number;
  hourly?: {
    time: string[];
    snowfall: (number | null)[];
    temperature_2m: (number | null)[];
    wind_speed_10m: (number | null)[];
    surface_pressure: (number | null)[];
  };
}

export function openMeteoUrl(lat: number, lon: number): string {
  const p = new URLSearchParams({
    latitude: String(lat),
    longitude: String(lon),
    hourly: 'snowfall,temperature_2m,wind_speed_10m,surface_pressure',
    forecast_days: '3',
    past_days: String(PAST_DAYS),
    timezone: 'Asia/Kolkata',
  });
  return `https://api.open-meteo.com/v1/forecast?${p}`;
}

/** Pure: Open-Meteo JSON -> our series (times converted to full IST ISO strings) */
export function toSeries(json: OpenMeteoResponse, fetchedAt: string): ForecastSeries | null {
  const h = json.hourly;
  if (!h || !Array.isArray(h.time) || h.time.length === 0) return null;
  // Open-Meteo puts the past days first. Everything before today (IST) is history:
  // only its pressure is kept, so the rest of the app sees the same 3-day forecast as before.
  const today = fetchedAt.slice(0, 10);
  let cut = h.time.findIndex((t) => t.slice(0, 10) >= today);
  if (cut < 0) cut = h.time.length;
  const fore = <T>(a: T[]) => a.slice(cut);
  const series: ForecastSeries = {
    source: SOURCE,
    fetched_at: fetchedAt,
    elevation_m: json.elevation ?? null,
    hourly: {
      time: fore(h.time).map(istLocalToIso),
      snowfall_cm: fore(h.snowfall),
      temperature_c: fore(h.temperature_2m),
      wind_kmh: fore(h.wind_speed_10m),
      pressure_hpa: fore(h.surface_pressure),
    },
  };
  if (series.hourly.time.length === 0) return null;
  if (cut > 0)
    series.pressure_history = {
      time: h.time.slice(0, cut).map(istLocalToIso),
      pressure_hpa: h.surface_pressure.slice(0, cut),
    };
  return series;
}

export class OpenMeteoSource implements WeatherSource {
  readonly name = SOURCE;

  async fetchForecast(district: District): Promise<ForecastSeries | null> {
    const { lat, lon } = district.ref_point;
    try {
      const res = await fetch(openMeteoUrl(lat, lon), { signal: AbortSignal.timeout(10_000) });
      if (!res.ok) {
        console.warn(`Open-Meteo: HTTP ${res.status} for ${district.slug}`);
        return null;
      }
      return toSeries((await res.json()) as OpenMeteoResponse, nowIst());
    } catch (err) {
      console.warn(`Open-Meteo: ${district.slug} failed: ${(err as Error).message}`);
      return null;
    }
  }
}
