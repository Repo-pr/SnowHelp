import type { Departure, DistrictSummary, Status } from './types';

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

/** "Leave before X" for one trip. Needs signal: a plan from stale data would be misleading. */
export function fetchDeparture(slug: string, departIso: string, hours: number): Promise<Departure> {
  const q = new URLSearchParams({ district: slug, depart: departIso, hours: String(hours) });
  return getJson<Departure>(`/api/departure?${q}`);
}
