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
const ROOT = 'https://drdo.gov.in/drdo/sites/default/files/';
const BASE = `${ROOT}avalanche_warning_bulletin/`;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const UA = 'SnowHelp/0.1 (winter road-safety hackathon project)';

/** DRDO's hosts: drdo.gov.in and its Hindi domain डीआरडीओ.रक्षा.भारत (punycode) */
const IDN_HOST = 'xn--m1b0a2bb8esed.xn--11b7cb3a6a.xn--h2brj9c';
const DRDO_HOST = /^(www\.)?(drdo\.gov\.in|xn--m1b0a2bb8esed\.xn--11b7cb3a6a\.xn--h2brj9c)$/i;
const FULL_MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];

/** DGRE's own pages that list bulletin PDFs, newest first */
export const LISTING_PAGES = [
  'https://drdo.gov.in/drdo/en/documents/avalanche-warning-bulletin',
  `https://${IDN_HOST}/drdo/en/documents/avalanche-warning-bulletin`,
  'https://drdo.gov.in/drdo/en/documents/avalanche-warning-bulletin-archive',
];

/**
 * drdo.gov.in refuses connections from outside India. When DGRE_RELAY_URL is
 * set (a tiny proxy running in Mumbai, see relay/README.md), requests go
 * through it; the proxy only fetches drdo.gov.in, so the data is unchanged.
 */
export async function dgreGet(url: string, timeoutMs = 20_000): Promise<Response> {
  const relay = process.env.DGRE_RELAY_URL;
  const target = relay ? `${relay}${relay.includes('?') ? '&' : '?'}url=${encodeURIComponent(url)}` : url;
  return fetch(target, { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(timeoutMs) });
}

/** Pure: every bulletin PDF link in a DGRE page's HTML, as full https links */
export function pdfLinks(html: string, pageUrl: string): string[] {
  const out: string[] = [];
  for (const m of html.matchAll(/href\s*=\s*["']([^"']+?\.pdf)(?:[?#][^"']*)?["']/gi)) {
    try {
      const u = new URL(m[1].replace(/&amp;/g, '&'), pageUrl);
      if (DRDO_HOST.test(u.hostname) && /awb|avalanche/i.test(u.pathname)) {
        u.protocol = 'https:';
        if (!out.includes(u.href)) out.push(u.href);
      }
    } catch {
      /* not a link */
    }
  }
  return out;
}

/** Pure: does this PDF link name the bulletin for `date` (YYYY-MM-DD)? */
export function linkIsForDate(link: string, date: string): boolean {
  const [y, m, d] = date.split('-');
  const name = decodeURIComponent(link.split('/').pop() ?? '').toLowerCase();
  const mon = MONTHS[Number(m) - 1].toLowerCase();
  const day = `0?${Number(d)}`;
  return (
    new RegExp(`(^|[^0-9])${day}[-_ ]?${mon}[a-z]*[-_ ]?${y}`).test(name) ||
    new RegExp(`(^|[^0-9])${day}[-_.]${m}[-_.]${y}`).test(name)
  );
}

/** Pure: does this text name `date` (YYYY-MM-DD), e.g. "20 December 2026", "20-12-2026"? */
export function textHasDate(text: string, date: string): boolean {
  const [y, m, d] = date.split('-');
  const t = text.toLowerCase().replace(/\s+/g, ' ');
  const day = `0?${Number(d)}`;
  const full = FULL_MONTHS[Number(m) - 1];
  const mon = full.slice(0, 3);
  return (
    new RegExp(`(^|[^0-9])${day}(st|nd|rd|th)?[ -]+(${full}|${mon})[ ,-]+${y}`).test(t) ||
    new RegExp(`(${full}|${mon}) ${day}(st|nd|rd|th)?,? ${y}`).test(t) ||
    new RegExp(`(^|[^0-9])${day}[-./]${m}[-./]${y}`).test(t)
  );
}

/**
 * Pure: links on a DGRE listing page for `date`: PDFs named or labelled with the
 * date, and the bulletin's own page when the row's "View" link isn't a PDF.
 */
export function linksForDate(html: string, pageUrl: string, date: string): { pdfs: string[]; pages: string[] } {
  const pdfs: string[] = [];
  const pages: string[] = [];
  for (const m of html.matchAll(/href\s*=\s*["']([^"'#]+)["']/gi)) {
    let u: URL;
    try {
      u = new URL(m[1].replace(/&amp;/g, '&'), pageUrl);
    } catch {
      continue;
    }
    if (!DRDO_HOST.test(u.hostname)) continue;
    u.protocol = 'https:';
    const i = m.index ?? 0;
    const before = html.slice(Math.max(0, i - 600), i + m[0].length + 200).replace(/<[^>]+>/g, ' ');
    const labelled = textHasDate(before, date) || textHasDate(decodeURIComponent(u.pathname).replace(/[-_]/g, ' '), date);
    if (/\.pdf$/i.test(u.pathname)) {
      if (linkIsForDate(u.href, date) || (labelled && /avalanche|awb/i.test(before + u.pathname))) {
        u.search = '';
        if (!pdfs.includes(u.href)) pdfs.push(u.href);
      }
    } else if (labelled && /^\/drdo\/(en|hi)\//.test(u.pathname) && !/avalanche-warning-bulletin(-archive)?$/.test(u.pathname)) {
      if (!pages.includes(u.href) && pages.length < 3) pages.push(u.href);
    }
  }
  return { pdfs, pages };
}

/** Reads DGRE's listing pages and returns the PDF links for `date` (empty if none) */
export async function findBulletinLinks(date: string, notes: string[] = []): Promise<string[]> {
  const found: string[] = [];
  for (const page of LISTING_PAGES) {
    try {
      const res = await dgreGet(page, 15_000);
      const tag = page.endsWith('archive') ? 'archive page' : 'bulletin page';
      if (!res.ok) {
        notes.push(`${tag} HTTP ${res.status}`);
        continue;
      }
      const html = await res.text();
      const all = pdfLinks(html, page);
      const { pdfs, pages } = linksForDate(html, page, date);
      for (const l of pdfs) if (!found.includes(l)) found.push(l);
      // The row's "View" may open the bulletin's own page, with the PDF on it
      for (const p of found.length ? [] : pages) {
        try {
          const r = await dgreGet(p, 15_000);
          if (!r.ok) continue;
          const inner = await r.text();
          for (const l of pdfLinks(inner, p)) if (!found.includes(l)) found.push(l);
          for (const l of linksForDate(inner, p, date).pdfs) if (!found.includes(l)) found.push(l);
        } catch {
          /* try the next */
        }
      }
      notes.push(`${tag}: ${html.length} chars, ${all.length} PDF links, ${pages.length} bulletin pages, ${found.length} for this date${all[0] ? `, newest ${all[0].split('/').pop()}` : ''}`);
      if (found.length) break;
    } catch (err) {
      notes.push(`listing failed: ${(err as Error).message}`);
    }
  }
  return found;
}

/** Candidate URLs for the bulletin issued on `date` (YYYY-MM-DD) */
export function candidateUrls(date: string): string[] {
  const [y, m, d] = date.split('-');
  const mon = MONTHS[Number(m) - 1];
  const month = `${ROOT}${y}-${m}/`; // DGRE also uploads to monthly folders, e.g. 2025-03/DGRE_AWB_27-Mar-2025.pdf
  return [
    `${BASE}DGRE_AWB_${d}-${mon}-${y}.pdf`, // seen: DGRE_AWB_16-Dec-2026.pdf
    `${month}DGRE_AWB_${d}-${mon}-${y}.pdf`,
    `${BASE}DGRE_AWB${d}${mon}${y}.pdf`, // seen: DGRE_AWB24Nov2025.pdf
    `${BASE}DGRE_AWB_${d}-${mon}-${y}_0.pdf`, // re-uploads get _0
    `${month}DGRE_AWB_${d}-${mon}-${y}_0.pdf`,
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
  /** Why the last fetchBulletin found nothing, for the ingest log */
  lastNotes: string[] = [];

  async fetchBulletin(date: string, given?: string[]): Promise<AvalancheBulletin | null> {
    // DGRE's own page first (exact link, whatever today's file name is), then our name guesses
    const notes: string[] = (this.lastNotes = [process.env.DGRE_RELAY_URL ? 'via relay' : 'direct']);
    const urls = given ?? [...new Set([...(await findBulletinLinks(date, notes)), ...candidateUrls(date)])];
    for (const url of urls) {
      try {
        const res = await dgreGet(url);
        if (!res.ok || !(res.headers.get('content-type') ?? '').includes('pdf')) {
          notes.push(`${url.split('/files/')[1] ?? url} HTTP ${res.status}`);
          if (process.env.DGRE_VERBOSE) console.warn(`DGRE: ${url} -> HTTP ${res.status} ${res.headers.get('content-type') ?? ''}`);
          continue;
        }
        const text = await pdfToText(new Uint8Array(await res.arrayBuffer()));
        const bulletin = parseDgreText(text, url);
        if (!bulletin) console.warn(`DGRE: fetched ${url} but could not parse it reliably`);
        if (bulletin && date && !bulletin.issued_at.startsWith(date)) {
          notes.push(`${url.split('/').pop()} is the ${bulletin.issued_at.slice(0, 10)} bulletin, not ${date}`);
          continue; // a link found by its label must really be that day's bulletin
        }
        return bulletin;
      } catch (err) {
        const e = err as Error & { cause?: { code?: string; message?: string } };
        notes.push(`${url.split('/files/')[1] ?? url} failed: ${e.message}`);
        console.warn(`DGRE: ${url} failed: ${e.message} (${e.cause?.code ?? ''} ${e.cause?.message ?? ''})`);
      }
    }
    return null;
  }
}
