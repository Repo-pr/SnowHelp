import type { District, ForecastSeries, WeatherSource } from './types';
import { istLocalToIso, nowIst } from '../lib/time';

/**
 * Open-Meteo forecast adapter (https://open-meteo.com).
 * Free, no API key, JSON. Data licence CC BY 4.0: credited in the app and docs/SOURCES.md.
 * Fetches 3 days of hourly snowfall, temperature, wind and surface pressure
 * for the district's reference point.
 */
const SOURCE = 'Open-Meteo forecast';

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
    timezone: 'Asia/Kolkata',
  });
  return `https://api.open-meteo.com/v1/forecast?${p}`;
}

/** Pure: Open-Meteo JSON -> our series (times converted to full IST ISO strings) */
export function toSeries(json: OpenMeteoResponse, fetchedAt: string): ForecastSeries | null {
  const h = json.hourly;
  if (!h || !Array.isArray(h.time) || h.time.length === 0) return null;
  return {
    source: SOURCE,
    fetched_at: fetchedAt,
    elevation_m: json.elevation ?? null,
    hourly: {
      time: h.time.map(istLocalToIso),
      snowfall_cm: h.snowfall,
      temperature_c: h.temperature_2m,
      wind_kmh: h.wind_speed_10m,
      pressure_hpa: h.surface_pressure,
    },
  };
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
