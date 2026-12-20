import { extractText, getDocumentProxy } from 'unpdf';
import type { AvalancheBulletin, AvalancheSource, DangerLevel } from './types';
import { dgreToIso } from '../lib/time';

/**
 * DGRE (DRDO) Avalanche Warning Bulletin adapter.
 *
 * What we found (17 Dec 2026): DGRE publishes one bulletin a day, valid
 * 1700 IST to 1700 IST next day, as a PDF on drdo.gov.in. The PDF contains
 * real text (not a scan), so the district table can be read automatically.
 * File names are not perfectly consistent, so we try a few patterns.
 *
 * If anything looks wrong (missing ID, missing validity, too few rows) the
 * parser returns null and SnowHelp shows the avalanche part as unavailable.
 * It never guesses a level.
 */

const SOURCE = 'DGRE Avalanche Warning Bulletin';
const BASE = 'https://drdo.gov.in/drdo/sites/default/files/avalanche_warning_bulletin/';
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Candidate URLs for the bulletin issued on `date` (YYYY-MM-DD) */
export function candidateUrls(date: string): string[] {
  const [y, m, d] = date.split('-');
  const mon = MONTHS[Number(m) - 1];
  return [
    `${BASE}DGRE_AWB_${d}-${mon}-${y}.pdf`, // seen: DGRE_AWB_16-Dec-2026.pdf
    `${BASE}DGRE_AWB${d}${mon}${y}.pdf`, // seen: DGRE_AWB24Nov2025.pdf
    `${BASE}DGRE_AWB_${d}${mon}${y}.pdf`,
  ];
}

/** Pure function: bulletin text -> structured bulletin, or null if it can't be trusted. */
export function parseDgreText(text: string, url: string): AvalancheBulletin | null {
  const t = text.replace(/\s+/g, ' ');

  const id = t.match(/AWB No:?\s*(\d{4}-\d{2})\s+(\d{1,4})/i);
  const valid = t.match(
    /Valid from\s+(\d{2}-\d{2}-\d{4})\s*\((\d{4})\s*hrs IST\)\s*TO\s+(\d{2}-\d{2}-\d{4})\s*\((\d{4})\s*hrs IST\)/i,
  );
  if (!id || !valid) return null;

  // Only read the district table, which comes after the validity line.
  const table = t.slice(t.search(/Valid from/i));

  // Rows look like "2. Lahaul-Spiti 2 Above 2900 m" or "5. Shimla 1".
  // (?!\s*\.) stops us reading the next row's serial number ("Kargil 2. Leh")
  // as a level if a level cell were ever empty.
  const row = /\b\d{1,2}\.\s+([A-Z][A-Za-z-]+(?: [A-Z][A-Za-z-]+)?)\s+([1-5])(?!\s*\.)(?:\s+Above\s+(\d{3,4})\s*m)?/g;

  const levels: AvalancheBulletin['levels'] = {};
  for (const m of table.matchAll(row)) {
    const name = m[1].toLowerCase();
    if (levels[name]) continue; // keep first occurrence
    levels[name] = {
      level: Number(m[2]) as DangerLevel,
      above_m: m[3] ? Number(m[3]) : null,
    };
  }
  if (Object.keys(levels).length < 5) return null; // a real bulletin lists 20+ districts

  return {
    source: SOURCE,
    bulletin_id: `${id[1]}/${id[2]}`,
    issued_at: dgreToIso(valid[1], valid[2]),
    valid_until: dgreToIso(valid[3], valid[4]),
    url,
    levels,
  };
}

export async function pdfToText(bytes: Uint8Array): Promise<string> {
  const pdf = await getDocumentProxy(bytes);
  const { text } = await extractText(pdf, { mergePages: true });
  return text;
}

export class DgreBulletinSource implements AvalancheSource {
  readonly name = SOURCE;

  async fetchBulletin(date: string, urls: string[] = candidateUrls(date)): Promise<AvalancheBulletin | null> {
    for (const url of urls) {
      try {
        const res = await fetch(url, {
          headers: { 'user-agent': 'SnowHelp/0.1 (winter road-safety hackathon project)' },
          signal: AbortSignal.timeout(20_000),
        });
        if (!res.ok || !(res.headers.get('content-type') ?? '').includes('pdf')) {
          if (process.env.DGRE_VERBOSE) console.warn(`DGRE: ${url} -> HTTP ${res.status} ${res.headers.get('content-type') ?? ''}`);
          continue;
        }
        const text = await pdfToText(new Uint8Array(await res.arrayBuffer()));
        const bulletin = parseDgreText(text, url);
        if (!bulletin) console.warn(`DGRE: fetched ${url} but could not parse it reliably`);
        return bulletin;
      } catch (err) {
        const e = err as Error & { cause?: { code?: string; message?: string } };
        console.warn(`DGRE: ${url} failed: ${e.message} (${e.cause?.code ?? ''} ${e.cause?.message ?? ''})`);
      }
    }
    return null;
  }
}
