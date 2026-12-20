import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { candidateUrls, parseDgreText } from '../src/sources/dgreBulletin';

// Text extracted from the real DGRE bulletin 2026-27/45 (issued 16 Dec 2026), table part only.
const text = readFileSync(new URL('./fixtures/dgre-awb-2026-27-45.txt', import.meta.url), 'utf8');
const URL_ = 'https://drdo.gov.in/x.pdf';

describe('parseDgreText', () => {
  const b = parseDgreText(text, URL_)!;

  it('reads bulletin id and validity', () => {
    expect(b.bulletin_id).toBe('2026-27/45');
    expect(b.issued_at).toBe('2026-12-16T17:00:00+05:30');
    expect(b.valid_until).toBe('2026-12-17T17:00:00+05:30');
    expect(b.url).toBe(URL_);
  });

  it('reads every district in both columns, with altitude', () => {
    expect(Object.keys(b.levels)).toHaveLength(28);
    expect(b.levels['lahaul-spiti']).toEqual({ level: 2, above_m: 2900 });
    expect(b.levels['ganderbal']).toEqual({ level: 3, above_m: 2700 });
    expect(b.levels['leh']).toEqual({ level: 2, above_m: 4200 });
    expect(b.levels['shimla']).toEqual({ level: 1, above_m: null });
    expect(b.levels['uttarkashi']).toEqual({ level: 1, above_m: null });
    expect(b.levels['kargil']).toEqual({ level: 1, above_m: null });
    expect(b.levels['pakyong']).toEqual({ level: 1, above_m: null });
  });

  it('does not read the next row serial number as a level when a cell is empty', () => {
    const broken = text.replace('1. Kargil 1', '1. Kargil');
    const parsed = parseDgreText(broken, URL_)!;
    expect(parsed.levels['kargil']).toBeUndefined();
    expect(parsed.levels['leh']).toEqual({ level: 2, above_m: 4200 });
  });

  it('refuses text without an ID or validity line', () => {
    expect(parseDgreText(text.replace(/AWB No:.*\n/, ''), URL_)).toBeNull();
    expect(parseDgreText(text.replace(/Valid from.*\n/, ''), URL_)).toBeNull();
  });

  it('refuses a page with too few rows', () => {
    expect(parseDgreText('AWB No: 2026-27 1\nValid from 01-01-2027 (1700 hrs IST) TO 02-01-2027 (1700 hrs IST)\n1. Leh 2', URL_)).toBeNull();
  });
});

describe('candidateUrls', () => {
  it('covers the file-name patterns DGRE has used', () => {
    const urls = candidateUrls('2026-12-16');
    expect(urls[0]).toMatch(/DGRE_AWB_16-Dec-2026\.pdf$/);
    expect(urls).toContain('https://drdo.gov.in/drdo/sites/default/files/avalanche_warning_bulletin/DGRE_AWB16Dec2026.pdf');
    expect(urls).toContain('https://drdo.gov.in/drdo/sites/default/files/2026-12/DGRE_AWB_16-Dec-2026.pdf');
  });
});

import { pdfLinks, linkIsForDate } from '../src/sources/dgreBulletin';

describe('DGRE page link finder', () => {
  const page = 'https://drdo.gov.in/drdo/en/documents/avalanche-warning-bulletin';
  const html = `
    <a href="/drdo/sites/default/files/avalanche_warning_bulletin/DGRE_AWB_20-Dec-2026.pdf">View</a>
    <a href='https://www.drdo.gov.in/drdo/sites/default/files/2026-12/DGRE_AWB_19-Dec-2026_0.pdf?x=1'>View</a>
    <a href="https://evil.example/avalanche.pdf">bad</a>
    <a href="/drdo/sites/default/files/tender.pdf">tender</a>`;

  it('keeps only drdo.gov.in bulletin PDFs, as full links', () => {
    expect(pdfLinks(html, page)).toEqual([
      'https://drdo.gov.in/drdo/sites/default/files/avalanche_warning_bulletin/DGRE_AWB_20-Dec-2026.pdf',
      'https://www.drdo.gov.in/drdo/sites/default/files/2026-12/DGRE_AWB_19-Dec-2026_0.pdf',
    ]);
  });

  it('matches the date in the common file name styles', () => {
    expect(linkIsForDate('https://x/DGRE_AWB_20-Dec-2026.pdf', '2026-12-20')).toBe(true);
    expect(linkIsForDate('https://x/DGRE_AWB20Dec2026.pdf', '2026-12-20')).toBe(true);
    expect(linkIsForDate('https://x/DGRE_AWB_27-04-2021.pdf', '2021-04-27')).toBe(true);
    expect(linkIsForDate('https://x/DGRE_AWB_05-Dec-2026_0.pdf', '2026-12-05')).toBe(true);
    expect(linkIsForDate('https://x/DGRE_AWB_120-Dec-2026.pdf', '2026-12-20')).toBe(false);
    expect(linkIsForDate('https://x/DGRE_AWB_19-Dec-2026.pdf', '2026-12-20')).toBe(false);
  });
});

import { linksForDate, textHasDate } from '../src/sources/dgreBulletin';

describe('DGRE listing rows', () => {
  const page = 'https://drdo.gov.in/drdo/en/documents/avalanche-warning-bulletin';
  it('reads dates as DGRE writes them', () => {
    expect(textHasDate('Avalanche Warning Bulletin- 20 December 2026', '2026-12-20')).toBe(true);
    expect(textHasDate('Date: 20-12-2026', '2026-12-20')).toBe(true);
    expect(textHasDate('Avalanche Warning Bulletin- 19 December 2026', '2026-12-20')).toBe(false);
  });
  it('finds the row by its label on either DRDO domain, and a View page', () => {
    const html = `<tr><td>232</td><td>Avalanche Warning Bulletin- 20 December 2026</td>
      <td><a href="https://xn--m1b0a2bb8esed.xn--11b7cb3a6a.xn--h2brj9c/drdo/sites/default/files/2026-12/awb2012.pdf">View</a></td></tr>`;
    expect(linksForDate(html, page, '2026-12-20').pdfs).toEqual([
      'https://xn--m1b0a2bb8esed.xn--11b7cb3a6a.xn--h2brj9c/drdo/sites/default/files/2026-12/awb2012.pdf',
    ]);
    const node = `<td>Avalanche Warning Bulletin- 20 December 2026</td><td><a href="/drdo/en/documents/awb-20-dec">View</a></td>`;
    expect(linksForDate(node, page, '2026-12-20').pages).toEqual(['https://drdo.gov.in/drdo/en/documents/awb-20-dec']);
    expect(linksForDate(node, page, '2026-12-21').pages).toEqual([]);
  });
});
