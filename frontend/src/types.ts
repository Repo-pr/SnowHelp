// Mirrors docs/API.md. Keep in sync with the backend.

export type Verdict = 'open' | 'caution' | 'closed' | 'unknown';
export type RoadStatus = 'open' | 'caution' | 'closed';

export interface DistrictSummary {
  slug: string;
  name: string;
  state: string;
}

export interface Avalanche {
  level: 'green' | 'yellow' | 'orange' | 'red' | 'black';
  danger_level: number;
  above_m: number | null;
  source: string;
  bulletin_id: string;
  issued_at: string;
  valid_until: string;
  url: string;
}

export interface Road {
  name: string;
  status: RoadStatus;
  reason: string | null;
  source: string;
  as_of: string;
  demo_data?: boolean;
}

export interface Forecast {
  snow_next_24h: boolean;
  snowfall_cm_24h?: number;
  temp_min_c?: number | null;
  wind_max_kmh?: number | null;
  source: string;
  as_of?: string;
}

export interface Status {
  district: string;
  state: string;
  date?: string;
  as_of: string;
  verdict: Verdict;
  headline: string;
  avalanche: Avalanche | null;
  roads: Road[];
  forecast: Forecast | null;
  coverage: { complete: boolean; note: string };
  reports: { text: string; verified: boolean; count: number; at: string }[];
  demo_data?: boolean;
}

export type Plan = 'ok' | 'caution' | 'risky' | 'closed' | 'unknown';

export interface Departure {
  district: string;
  plan: Plan;
  summary: string;
  depart: string;
  arrive: string;
  leave_before: string | null;
  heavy_snow_from: string | null;
  snow_during_trip_cm: number | null;
  sunset: string | null;
  reasons: { kind: string; text: string }[];
  demo_data?: boolean;
  note: string;
}
