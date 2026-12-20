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
  /** IST date of the bulletin carried over after it ran out ("assuming the level issued <date> holds") */
  assumed_from?: string;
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

/** Feature 19: pressure-drop storm warning (additive field on /api/status) */
export interface StormWarning {
  level: 'none' | 'watch' | 'warning' | 'unknown';
  max_fall_hpa_3h: number | null;
  /** added 17 Dec 2026; older API responses lack them */
  usual_fall_hpa_3h?: number | null;
  beyond_usual_hpa_3h?: number | null;
  at: string | null;
  window_hours: number;
  text: string;
  source: string | null;
  as_of: string | null;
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
  /** optional: older saved copies and an older backend do not have it */
  storm_warning?: StormWarning;
  /** optional, additive (19 Dec): the district's forecast point */
  ref_point?: { name: string; lat: number; lon: number };
  /** optional, additive (19 Dec): official weather warnings via NDMA SACHET; null before the first read */
  weather_warnings?: WeatherWarnings | null;
  /** optional, additive (19 Dec): nearest hospitals, police and fuel from Amazon Location Places; null before the first fetch */
  nearby?: Nearby | null;
  /** Live road incidents on the main road (Amazon Location / HERE traffic data, not official); today only, while fresh */
  live_roads?: LiveRoads | null;
}

export type HelpKind = 'hospital' | 'police' | 'fuel';

export interface HelpPlace {
  kind: HelpKind;
  name: string;
  lat: number;
  lon: number;
  distance_km: number;
  address: string | null;
  phone: string | null;
}

export interface Nearby {
  fetched_at: string;
  source: string;
  radius_km: number;
  from: string;
  places: HelpPlace[];
}

export interface WeatherWarning {
  id: string;
  event: string;
  headline: string;
  severity: string | null;
  sender: string;
  effective: string;
  expires: string;
  area: string;
  url: string;
}

export interface WeatherWarnings {
  fetched_at: string;
  source: string;
  items: WeatherWarning[];
}

export type Confidence = 'low' | 'medium' | 'high';

export interface Reason {
  kind: string;
  severity: 'danger' | 'caution' | 'missing' | 'info';
  text: string;
}

export interface Slot {
  start: string;
  arrive: string;
  verdict: Verdict;
  confidence: Confidence;
  summary: string;
  /** part of the drive is between sunset and sunrise (added 20 Dec; older backends leave it out) */
  dark?: boolean;
  /** reasons for this departure time (added 20 Dec) */
  reasons?: Reason[];
}

export interface Departure {
  district: string;
  start: string;
  arrive: string;
  duration_min: number;
  verdict_on_arrival: Verdict;
  confidence: Confidence;
  summary: string;
  reasons: Reason[];
  leave_before: string | null;
  wait_until: string | null;
  timeline: Slot[];
  demo_data?: boolean;
  note: string;
}

export type TripStatus = 'active' | 'alerting' | 'alerted' | 'safe';
export type ContactState = 'confirmed' | 'pending' | 'not_subscribed';

export interface Contact {
  email: string;
  phone?: string;
}

export interface Trip {
  tripId: string;
  name: string;
  destination: string;
  district: string | null;
  contacts: Contact[];
  eta: string;
  graceMinutes: number;
  deadline: string;
  status: TripStatus;
  createdAt: string;
  lastCheckIn: string | null;
  lastKnownLocation: { lat: number; lon: number; accuracy_m: number | null; at: string } | null;
  trail?: { lat: number; lon: number; accuracy_m: number | null; at: string }[];
  viewKey?: string;
  checkIns: number;
  alertedAt?: string;
  endedAt?: string;
}

/** GET /api/track/{id}: what a contact sees */
export interface TrackView {
  name: string;
  destination: string;
  eta: string;
  deadline: string;
  status: TripStatus;
  alertedAt: string | null;
  endedAt: string | null;
  lastCheckIn: string | null;
  lastKnownLocation: { lat: number; lon: number; accuracy_m: number | null; at: string } | null;
  trail: { lat: number; lon: number; accuracy_m: number | null; at: string }[];
  server_time: string;
  note: string;
}

/** GET /api/overview: the home screen's bulletin, built from the same records as /api/status. */
export interface Overview {
  as_of: string;
  districts: { slug: string | null; name: string; state: string; verdict: Verdict; headline: string; avalanche_level: number | null; avalanche_label: string | null; avalanche_issued_at?: string | null; avalanche_carried?: boolean; warnings: number }[];
  avalanche_bulletin: { issued_at: string; bulletin_id: string | null; url: string | null; source: string; covers?: string[]; older?: { name: string; issued_at: string; carried: boolean }[] } | null;
  elevated_avalanche: { name: string; level: number | null; label: string | null }[];
  warnings: { district: string; event: string; headline: string; sender: string; severity: string | null; expires: string; url: string }[];
  demo_roads: boolean;
}

export interface LiveIncident { type: string; severity: string | null; description: string | null; start: string | null; end: string | null }
export interface LiveRoads { fetched_at: string; source: string; routes: { name: string; found: boolean; incidents: LiveIncident[] }[] }
