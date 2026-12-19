import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import districts from '../../data/districts.json';
import demo from '../../data/demo-roads.json';
import routes from '../../data/routes.json';
import { parseDgreText } from '../src/sources/dgreBulletin';

const bulletin = parseDgreText(readFileSync(join(__dirname, 'fixtures/dgre-awb-2026-27-45.txt'), 'utf8'), 'u')!;
const slugs = districts.districts.map((d) => d.slug);

describe('district reference data', () => {
  it('covers the two Sikkim districts', () => {
    expect(slugs).toEqual(expect.arrayContaining(['mangan', 'gangtok']));
    expect(districts.districts.filter((d) => d.state === 'Sikkim')).toHaveLength(2);
  });
  it('every dgre_name is a row in a real DGRE bulletin', () => {
    for (const d of districts.districts) {
      if (d.dgre_name) expect(bulletin.levels[d.dgre_name.toLowerCase()], d.slug).toBeDefined();
    }
    expect(bulletin.levels['mangan']).toEqual({ level: 1, above_m: null });
    expect(bulletin.levels['gangtok']).toEqual({ level: 1, above_m: null });
  });
  it('slugs are unique and every district has a road scenario', () => {
    expect(new Set(slugs).size).toBe(slugs.length);
    const withRoads = new Set(demo.reports.map((r) => r.district));
    for (const s of slugs) expect(withRoads.has(s), s).toBe(true);
  });
  it('demo roads and routes only name covered districts', () => {
    for (const r of demo.reports) expect(slugs).toContain(r.district);
    for (const r of routes.routes) for (const d of r.districts) expect(slugs).toContain(d);
  });
  it('demo roads stay labelled as demo data', () => {
    expect(demo.demo_data).toBe(true);
    expect(demo.source).toMatch(/demo data/);
  });
});
