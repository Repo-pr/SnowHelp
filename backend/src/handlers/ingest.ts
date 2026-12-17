import { DISTRICTS } from '../lib/districts';
import { hasRecord, saveAvalanche, saveForecast, saveRoads } from '../lib/store';
import { addDays, todayIst } from '../lib/time';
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
      log.push(`avalanche ${date}: ${d.name} not found in bulletin ${b.bulletin_id}`);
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
    if (covered.length && (await hasRecord(covered[0].slug, `avalanche#${date}`))) {
      log.push(`avalanche ${date}: already stored`);
      continue;
    }
    const b = await source.fetchBulletin(date);
    if (!b) {
      log.push(`avalanche ${date}: not available or not parseable`);
      continue;
    }
    log.push(...(await saveBulletin(date, b)));
  }
  return log;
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
