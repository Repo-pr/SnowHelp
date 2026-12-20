import { DISTRICTS } from '../lib/districts';
import { loadWarnings, nearbyFetchedAt, saveAvalanche, saveForecast, saveIncidents, saveNearby, saveRoads, saveWarnings } from '../lib/store';
import { closureReported, fetchRoadIncidents } from '../sources/roadIncidents';
import { NEARBY_REFRESH_DAYS, fetchNearby } from '../sources/nearby';
import { addDays, nowIst, todayIst } from '../lib/time';
import { fetchSachetAlerts, readingsFromAlerts } from '../sources/sachetAvalanche';
import { WARNINGS_SOURCE, fetchWarnings, mergeWarnings, warningsFor } from '../sources/sachetWarnings';
import { DgreBulletinSource } from '../sources/dgreBulletin';
import { OpenMeteoSource } from '../sources/openMeteo';
import { DemoRoadReportSource } from '../sources/roadReports';
import type { AvalancheBulletin, AvalancheSource, RoadReportSource, WeatherSource } from '../sources/types';
import { DANGER_COLORS } from '../sources/types';

/**
 * Ingest: runs every hour (EventBridge) and can be run by hand.
 * Pulls every source through its adapter and stores normalised records.
 * Each source is independent: one failing does not stop the others.
 *
 * To swap in a real source, change the adapter here. Nothing else changes.
 */
const avalancheSource: AvalancheSource = new DgreBulletinSource();
const roadSources: RoadReportSource[] = [new DemoRoadReportSource()];
const weatherSource: WeatherSource = new OpenMeteoSource();

/** Store one parsed bulletin as one record per covered district. Shared with scripts/relayDgre.ts. */
export async function saveBulletin(date: string, b: AvalancheBulletin): Promise<string[]> {
  const log: string[] = [];
  let saved = 0;
  for (const d of DISTRICTS.filter((d) => d.dgre_name)) {
    const row = b.levels[d.dgre_name!.toLowerCase()];
    if (!row) {
      // DGRE lists areas at level 2 and above, so a covered district that isn't listed is at level 1
      // in this same bulletin: store it with the bulletin's own dates and ID, so it never looks older.
      await saveAvalanche(d.slug, date, {
        level: DANGER_COLORS[1],
        danger_level: 1,
        above_m: null,
        source: `${b.source} (not listed, so level 1)`,
        bulletin_id: b.bulletin_id,
        issued_at: b.issued_at,
        valid_until: b.valid_until,
        url: b.url,
        inferred: true,
      });
      log.push(`avalanche ${date}: ${d.name} not listed in bulletin ${b.bulletin_id}, saved as level 1`);
      saved++;
      continue;
    }
    await saveAvalanche(d.slug, date, {
      level: DANGER_COLORS[row.level],
      danger_level: row.level,
      above_m: row.above_m,
      source: b.source,
      bulletin_id: b.bulletin_id,
      issued_at: b.issued_at,
      valid_until: b.valid_until,
      url: b.url,
    });
    saved++;
  }
  log.push(`avalanche ${date}: bulletin ${b.bulletin_id} saved for ${saved} districts`);
  return log;
}

/**
 * Fetch today's and yesterday's bulletins (unless already stored) and save them.
 * Today's bulletin appears around 17:00 IST; until then yesterday's is the valid one.
 */
export async function ingestAvalanche(source: AvalancheSource = avalancheSource): Promise<string[]> {
  const log: string[] = [];
  const covered = DISTRICTS.filter((d) => d.dgre_name);
  const today = todayIst();
  for (const date of [today, addDays(today, -1)]) {
    // Every new bulletin rewrites every covered district, even when a level is unchanged
    const b = await source.fetchBulletin(date);
    if (!b) {
      const notes = (source as { lastNotes?: string[] }).lastNotes;
      log.push(`avalanche ${date}: not available or not parseable${notes?.length ? ` (${notes.join('; ')})` : ''}`);
      continue;
    }
    log.push(...(await saveBulletin(date, b)));
  }
  return log;
}

/**
 * DGRE alerts via NDMA SACHET: works from AWS Sydney, so this is what keeps
 * avalanche data current every day without anyone's laptop.
 */
export async function ingestSachet(now: Date = new Date()): Promise<string[]> {
  const alerts = await fetchSachetAlerts();
  const records = readingsFromAlerts(alerts, DISTRICTS, nowIst(now));
  for (const r of records) await saveAvalanche(r.slug, r.key, r.reading);
  const summary = records
    .map((r) => `${r.slug}=${r.reading.inferred ? 'L1(no alert)' : `L${r.reading.danger_level}`}@${r.key.slice(7)}`)
    .join(', ');
  return [`sachet: ${alerts.length} DGRE avalanche alerts read; saved ${records.length} records: ${summary}`];
}

/** Official weather warnings (IMD and state authorities) via SACHET, stored per district. */
export async function ingestWarnings(now: Date = new Date()): Promise<string[]> {
  const { items: all, cancelled } = await fetchWarnings();
  const nowIso = nowIst(now);
  const counts: string[] = [];
  for (const d of DISTRICTS) {
    const previous = (await loadWarnings(d.slug))?.items ?? [];
    const items = warningsFor(mergeWarnings(all, previous, cancelled, nowIso), d, nowIso);
    await saveWarnings(d.slug, { fetched_at: nowIso, source: WARNINGS_SOURCE, items });
    counts.push(`${d.slug}=${items.length}`);
  }
  return [`warnings: ${all.length} weather alerts read; ${counts.join(', ')}`];
}

/** Nearest help via Amazon Location Places: only districts whose list is missing or a week old. */
export async function ingestNearby(now: Date = new Date()): Promise<string[]> {
  const nowIso = nowIst(now);
  const done: string[] = [];
  for (const d of DISTRICTS) {
    const at = await nearbyFetchedAt(d.slug);
    if (at && now.getTime() - Date.parse(at) < NEARBY_REFRESH_DAYS * 86_400_000) continue;
    try {
      const rec = await fetchNearby(d, nowIso);
      await saveNearby(d.slug, rec);
      done.push(`${d.slug}=${rec.places.length}`);
    } catch (err) {
      console.error(`nearby ${d.slug} failed`, err);
      done.push(`${d.slug}=ERROR ${(err as Error).name}`);
    }
  }
  return [`nearby: ${done.length ? done.join(', ') : 'all fresh'}`];
}

/** Live road incidents on each district's main road (Amazon Location Routes). */
export async function ingestIncidents(now: Date = new Date()): Promise<string[]> {
  const nowIso = nowIst(now);
  const done: string[] = [];
  for (const d of DISTRICTS) {
    try {
      const rec = await fetchRoadIncidents(d.slug, nowIso);
      if (!rec) continue;
      await saveIncidents(d.slug, rec);
      const n = rec.routes.reduce((a, r) => a + r.incidents.length, 0);
      done.push(`${d.slug}=${rec.routes.every((r) => r.found) ? n : 'no route'}${closureReported(rec) ? ' CLOSURE' : ''}`);
    } catch (err) {
      console.error(`incidents ${d.slug} failed`, err);
      done.push(`${d.slug}=ERROR ${(err as Error).name}`);
    }
  }
  return [`incidents: ${done.join(', ')}`];
}

async function ingestRoads(): Promise<string[]> {
  const log: string[] = [];
  const known = new Set(DISTRICTS.map((d) => d.slug));
  for (const source of roadSources) {
    const reports = await source.fetchReports(todayIst());
    for (const r of reports.filter((r) => known.has(r.district))) await saveRoads(r);
    log.push(`roads: ${reports.length} reports from ${source.name}`);
  }
  return log;
}

async function ingestWeather(): Promise<string[]> {
  const results = await Promise.all(
    DISTRICTS.map(async (d) => {
      const series = await weatherSource.fetchForecast(d);
      if (!series) return `${d.slug}: failed`;
      await saveForecast(d.slug, series);
      return `${d.slug}: ok`;
    }),
  );
  return [`weather: ${results.join(', ')}`];
}

export async function handler() {
  const summary: string[] = [];
  for (const [name, step] of [
    ['avalanche', () => ingestAvalanche()],
    ['sachet', () => ingestSachet()],
    ['warnings', () => ingestWarnings()],
    ['nearby', () => ingestNearby()],
    ['incidents', () => ingestIncidents()],
    ['roads', ingestRoads],
    ['weather', ingestWeather],
  ] as const) {
    try {
      summary.push(...(await step()));
    } catch (err) {
      console.error(`${name} ingest failed`, err);
      summary.push(`${name}: ERROR ${(err as Error).message}`);
    }
  }
  console.log(JSON.stringify(summary));
  return { ok: true, summary };
}
