/**
 * Shared types and the source-adapter interfaces.
 *
 * How the pieces fit:
 *   adapters (this folder) --> ingest Lambda --> DynamoDB (normalised records)
 *   getStatus Lambda reads ONLY the normalised records, never a source directly.
 *
 * So a source can be swapped (e.g. demo road JSON -> a real parser) by writing
 * a new class that implements the same interface. The API does not change.
 */

export type Verdict = 'open' | 'caution' | 'closed' | 'unknown';
export type RoadStatus = 'open' | 'caution' | 'closed';
export type AvalancheColor = 'green' | 'yellow' | 'orange' | 'red' | 'black';
export type DangerLevel = 1 | 2 | 3 | 4 | 5;

export const DANGER_COLORS: Record<DangerLevel, AvalancheColor> = {
  1: 'green',
  2: 'yellow',
  3: 'orange',
  4: 'red',
  5: 'black',
};

export interface District {
  slug: string;
  name: string;
  state: string;
  /** Name as printed in DGRE bulletins, or null if not covered */
  dgre_name: string | null;
  /** Spellings used in CAP alert area descriptions (e.g. "Lahul and Spiti") */
  alert_names?: string[];
  ref_point: { name: string; lat: number; lon: number };
}

// ---------- Avalanche ----------

export interface AvalancheBulletin {
  source: string;
  bulletin_id: string;
  issued_at: string; // ISO, +05:30
  valid_until: string;
  url: string;
  /** keyed by lower-case DGRE district name */
  levels: Record<string, { level: DangerLevel; above_m: number | null }>;
}

/** One district's slice of a bulletin, as stored and as returned by the API */
export interface AvalancheReading {
  level: AvalancheColor;
  danger_level: DangerLevel;
  above_m: number | null;
  source: string;
  bulletin_id: string;
  issued_at: string;
  valid_until: string;
  url: string;
  /** true = level 1 inferred from "no DGRE alert in force" (SACHET), not read from a bulletin */
  inferred?: boolean;
  /**
   * Set when no reading is valid at the time asked about, so the latest one is carried over
   * ("assuming the level issued <date> holds") until a newer bulletin arrives. The IST date it was issued.
   */
  assumed_from?: string;
}

export interface AvalancheSource {
  readonly name: string;
  /** The bulletin issued on `date` (YYYY-MM-DD, IST), or null if none can be fetched/parsed */
  fetchBulletin(date: string): Promise<AvalancheBulletin | null>;
}

// ---------- Roads ----------

export interface RoadEntry {
  name: string;
  status: RoadStatus;
  reason: string | null;
  source: string;
  as_of: string;
  demo_data: boolean;
}

export interface RoadReport {
  district: string; // slug
  /** YYYY-MM-DD for a real dated report, or "demo" for a demo scenario */
  date: string;
  as_of: string;
  source: string;
  demo_data: boolean;
  roads: RoadEntry[];
}

export interface RoadReportSource {
  readonly name: string;
  fetchReports(date: string): Promise<RoadReport[]>;
}

// ---------- Weather ----------

export interface ForecastSeries {
  source: string;
  fetched_at: string;
  elevation_m: number | null;
  hourly: {
    time: string[]; // ISO, +05:30
    snowfall_cm: (number | null)[];
    temperature_c: (number | null)[];
    wind_kmh: (number | null)[];
    pressure_hpa: (number | null)[];
  };
  /**
   * Surface pressure for the 7 days before today (Open-Meteo past_days), used only to learn
   * the usual daily pressure swing at this point. Optional: records saved before 17 Dec 2026 lack it.
   */
  pressure_history?: {
    time: string[]; // ISO, +05:30
    pressure_hpa: (number | null)[];
  };
}

export interface ForecastSummary {
  snow_next_24h: boolean;
  snowfall_cm_24h: number;
  temp_min_c: number | null;
  wind_max_kmh: number | null;
  pressure_change_hpa_24h: number | null;
  source: string;
  as_of: string;
}

export interface WeatherSource {
  readonly name: string;
  fetchForecast(district: District): Promise<ForecastSeries | null>;
}
