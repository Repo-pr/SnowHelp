import type { ContactState, Departure, DistrictSummary, Overview, Status, Trip } from './types';

export const API_URL = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') ?? '';

const SAVED_PREFIX = 'snowhelp:status:';
const DISTRICTS_KEY = 'snowhelp:districts';

export interface Saved<T> {
  data: T;
  savedAt: string;
}

async function getJson<T>(path: string): Promise<T> {
  if (!API_URL) throw new Error('App is not configured: VITE_API_URL is missing.');
  const res = await fetch(`${API_URL}${path}`, { signal: AbortSignal.timeout(10_000) });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((body as { error?: string }).error ?? `Server error (${res.status})`);
  return body as T;
}

function save<T>(key: string, data: T) {
  try {
    localStorage.setItem(key, JSON.stringify({ data, savedAt: new Date().toISOString() }));
  } catch {
    /* storage full or blocked: not fatal */
  }
}

function load<T>(key: string): Saved<T> | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as Saved<T>) : null;
  } catch {
    return null;
  }
}

/** Fresh status from the API. On failure, the last saved copy is returned with `offline: true`. */
export async function fetchStatus(slug: string): Promise<{ status: Status; savedAt: string; offline: boolean }> {
  try {
    const status = await getJson<Status>(`/api/status?district=${encodeURIComponent(slug)}`);
    save(SAVED_PREFIX + slug, status);
    return { status, savedAt: new Date().toISOString(), offline: false };
  } catch (err) {
    const saved = load<Status>(SAVED_PREFIX + slug);
    if (saved) return { status: saved.data, savedAt: saved.savedAt, offline: true };
    throw err;
  }
}

const OVERVIEW_KEY = 'snowhelp:overview';

/** Home bulletin. On failure, the last saved copy is returned with `offline: true`. */
export async function fetchOverview(): Promise<{ overview: Overview; savedAt: string; offline: boolean }> {
  try {
    const overview = await getJson<Overview>('/api/overview');
    save(OVERVIEW_KEY, overview);
    return { overview, savedAt: new Date().toISOString(), offline: false };
  } catch (err) {
    const saved = load<Overview>(OVERVIEW_KEY);
    if (saved) return { overview: saved.data, savedAt: saved.savedAt, offline: true };
    throw err;
  }
}

/** The last saved status for a district, without a network call. */
export function savedStatus(slug: string): { status: Status; savedAt: string } | null {
  const s = load<Status>(SAVED_PREFIX + slug);
  return s ? { status: s.data, savedAt: s.savedAt } : null;
}

export async function fetchDistricts(): Promise<DistrictSummary[]> {
  try {
    const { districts } = await getJson<{ districts: DistrictSummary[] }>('/api/districts');
    save(DISTRICTS_KEY, districts);
    return districts;
  } catch (err) {
    const saved = load<DistrictSummary[]>(DISTRICTS_KEY);
    if (saved) return saved.data;
    throw err;
  }
}

export function lastDistrict(): string | null {
  return localStorage.getItem('snowhelp:lastDistrict');
}
export function rememberDistrict(slug: string) {
  localStorage.setItem('snowhelp:lastDistrict', slug);
}

/** Departure window for one start time, plus a 24-hour timeline. Needs signal. */
export function fetchDeparture(slug: string, startIso: string, durationMin: number): Promise<Departure> {
  const q = new URLSearchParams({ district: slug, start: startIso, duration_min: String(durationMin) });
  return getJson<Departure>(`/api/departure?${q}`);
}

// ---------- Starting point and drive time (Amazon Location) ----------
export interface PlaceHit { name: string; label: string; lat: number; lon: number }
export interface DriveTime { duration_min: number; distance_km: number; source: string; to?: string }

export function searchPlaces(q: string, near?: { lat: number; lon: number } | null): Promise<{ places: PlaceHit[] }> {
  const p = new URLSearchParams({ q });
  if (near) p.set('near', `${near.lat},${near.lon}`);
  return getJson<{ places: PlaceHit[] }>(`/api/places?${p}`);
}

export function fetchDriveTime(from: { lat: number; lon: number }, slug: string): Promise<DriveTime> {
  const p = new URLSearchParams({ from: `${from.lat},${from.lon}`, district: slug });
  return getJson<DriveTime>(`/api/route?${p}`);
}

// ---------- Trips (dead man's switch) ----------
async function send<T>(method: string, path: string, body?: unknown, token?: string): Promise<T> {
  if (!API_URL) throw new Error('App is not configured: VITE_API_URL is missing.');
  const res = await fetch(`${API_URL}${path}`, {
    method,
    headers: {
      ...(body ? { 'content-type': 'application/json' } : {}),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(15_000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error ?? `Server error (${res.status})`);
  return data as T;
}

export type Contacts = Record<string, ContactState>;

export const tripApi = {
  start: (body: unknown) => send<{ trip: Trip; token: string; contacts: Contacts }>('POST', '/api/trips', body),
  get: (id: string, token: string) => send<{ trip: Trip; contacts: Contacts }>('GET', `/api/trips/${id}`, undefined, token),
  checkIn: (id: string, token: string, body: unknown) => send<{ trip: Trip }>('POST', `/api/trips/${id}/checkin`, body, token),
  safe: (id: string, token: string) => send<{ trip: Trip; all_clear_sent: boolean }>('POST', `/api/trips/${id}/safe`, {}, token),
};

/** The active trip lives on this phone only (with its secret token). */
export interface SavedTrip {
  trip: Trip;
  token: string;
  contacts: Contacts;
  syncedAt: string;
}
const TRIP_KEY = 'snowhelp:trip';
export function loadTrip(): SavedTrip | null {
  try {
    const raw = localStorage.getItem(TRIP_KEY);
    return raw ? (JSON.parse(raw) as SavedTrip) : null;
  } catch {
    return null;
  }
}
export function storeTrip(t: SavedTrip | null) {
  if (t) localStorage.setItem(TRIP_KEY, JSON.stringify(t));
  else localStorage.removeItem(TRIP_KEY);
}

// ---------- Crowd reports (unverified, feature 15) ----------
export interface CrowdReport {
  id: string;
  kind: string;
  label: string;
  text: string;
  at: string;
  verified: false;
}
export const REPORT_KINDS: { id: string; label: string }[] = [
  { id: 'blocked', label: 'Road blocked' },
  { id: 'snow', label: 'Heavy snow on the road' },
  { id: 'ice', label: 'Ice or black ice' },
  { id: 'landslide', label: 'Landslide or falling rocks' },
  { id: 'stuck', label: 'Vehicles stuck' },
  { id: 'open', label: 'Road open, traffic moving' },
  { id: 'other', label: 'Other' },
];
export const reportsApi = {
  list: (slug: string) =>
    getJson<{ note: string; reports: CrowdReport[]; summary: { text: string; count: number; at: string }[] }>(
      `/api/reports?district=${encodeURIComponent(slug)}`,
    ),
  add: (body: { district: string; kind: string; text: string; device: string }) =>
    send<{ report: CrowdReport }>('POST', '/api/reports', body),
};

// ---------- Route alerts (feature 14) ----------
export const watchApi = {
  add: (body: { email: string; district?: string; route?: string; device: string }) =>
    send<{ id: string; watching: string; email_state: ContactState; note: string }>('POST', '/api/watch', body),
};
