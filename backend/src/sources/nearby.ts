import { GeoPlacesClient, SearchNearbyCommand, type SearchNearbyResultItem } from '@aws-sdk/client-geo-places';
import type { District } from './types';

/**
 * Nearest help (hospitals, police stations, fuel) around a district's forecast point,
 * from Amazon Location Service Places (SearchNearby). Stored per district and sent to the
 * phone inside /api/status, so the list is on the phone before the signal goes.
 *
 * IntendedUse "Storage" because we keep the results (required by the service terms).
 * Places don't change from day to day, so the ingest refreshes a district at most weekly.
 */

export const NEARBY_SOURCE = 'Amazon Location Service Places (SearchNearby)';
export const NEARBY_RADIUS_KM = 60;
export const NEARBY_REFRESH_DAYS = 7;

export type HelpKind = 'hospital' | 'police' | 'fuel';

/** Amazon Location category IDs (developer guide, "Filtering" category table) */
export const CATEGORIES: Record<HelpKind, string[]> = {
  hospital: ['hospital', 'hospital_emergency_room', 'hospital_or_health_care_facility'],
  police: ['police_station'],
  fuel: ['fueling_station', 'petrol-gasoline_station'],
};

export interface HelpPlace {
  kind: HelpKind;
  name: string;
  lat: number;
  lon: number;
  distance_km: number; // from the district's forecast point
  address: string | null;
  phone: string | null;
}

export interface NearbyRecord {
  fetched_at: string;
  source: string;
  radius_km: number;
  from: string; // name of the point searched around
  places: HelpPlace[];
}

/** Pure: SearchNearby results -> our places (drops any without a name or position) */
export function toPlaces(items: SearchNearbyResultItem[], kind: HelpKind, limit = 5): HelpPlace[] {
  const out: HelpPlace[] = [];
  for (const it of items) {
    const [lon, lat] = it.Position ?? [];
    if (!it.Title || typeof lat !== 'number' || typeof lon !== 'number') continue;
    out.push({
      kind,
      name: it.Title,
      lat: Number(lat.toFixed(5)),
      lon: Number(lon.toFixed(5)),
      distance_km: Math.round(((it.Distance ?? 0) / 1000) * 10) / 10,
      address: it.Address?.Label ?? null,
      phone: it.Contacts?.Phones?.[0]?.Value ?? null,
    });
  }
  return out.sort((a, b) => a.distance_km - b.distance_km).slice(0, limit);
}

let client: GeoPlacesClient | null = null;

/** Network: up to 5 of each kind within NEARBY_RADIUS_KM of the district's forecast point. */
export async function fetchNearby(d: District, nowIso: string): Promise<NearbyRecord> {
  client ??= new GeoPlacesClient({});
  const places: HelpPlace[] = [];
  for (const kind of Object.keys(CATEGORIES) as HelpKind[]) {
    const res = await client.send(
      new SearchNearbyCommand({
        QueryPosition: [d.ref_point.lon, d.ref_point.lat],
        QueryRadius: NEARBY_RADIUS_KM * 1000,
        Filter: { IncludeCategories: CATEGORIES[kind] },
        MaxResults: 10,
        IntendedUse: 'Storage',
        AdditionalFeatures: ['Contact'],
      }),
    );
    places.push(...toPlaces(res.ResultItems ?? [], kind));
  }
  return { fetched_at: nowIso, source: NEARBY_SOURCE, radius_km: NEARBY_RADIUS_KM, from: d.ref_point.name, places };
}
