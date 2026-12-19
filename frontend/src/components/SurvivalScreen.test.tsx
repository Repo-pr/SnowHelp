import { beforeEach, describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';
import { SurvivalScreen } from './SurvivalScreen';
import { GUIDE, SURVIVAL_SOURCES } from '../lib/survival';
import { saveTimer, startTimer } from '../lib/coTimer';

// Minimal stand-in for the browser's localStorage (tests run in Node)
const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  (globalThis as unknown as { localStorage: Storage }).localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
    clear: () => store.clear(),
    key: () => null,
    length: 0,
  };
});

describe('Survive tab', () => {
  it('renders the alarm, the calculator and every guide topic', () => {
    const html = renderToString(<SurvivalScreen />);
    expect(html).toContain('Carbon monoxide safety timer');
    expect(html).toContain('Start: engine is ON');
    expect(html).toContain('How long will my fuel keep us warm?');
    expect(html).toContain('Heat for about'); // default inputs give a result
    for (const t of GUIDE) expect(html).toContain(t.title.replace('(', '').split(' ')[0]);
    expect(html).toContain('In an emergency call 112');
  });

  it('shows a running timer after a reload', () => {
    saveTimer(startTimer(Date.now(), true));
    const html = renderToString(<SurvivalScreen />);
    expect(html).toContain('Carbon monoxide safety timer: running');
    expect(html).toContain('I switched the engine off');
  });

  it('cites a real source for every guide line', () => {
    for (const t of GUIDE)
      for (const b of t.blocks)
        for (const l of b.lines) {
          expect(l.src.length).toBeGreaterThan(0);
          for (const id of l.src) expect(SURVIVAL_SOURCES[id]?.url).toMatch(/^https:\/\/(www\.)?(weather\.gov|cdc\.gov|ndma\.gov\.in)\//);
        }
  });

  it('has the new tools: cold risk, avalanche timer and the guide language switch', () => {
    const html = renderToString(<SurvivalScreen />);
    expect(html).toContain('Cold risk: frostbite and hypothermia');
    expect(html).toContain('FEELS LIKE'); // default -10 °C, 20 km/h gives a result
    expect(html).toContain('Start timer: someone is buried');
    expect(html).toContain('do not replace avalanche');
    expect(html).toContain('हिंदी');
    expect(html.replace(/<!-- -->/g, '')).toContain('run the engine 10 minutes');
  });

  it('remembers a running avalanche timer', () => {
    store.set('snowhelp:avalanche-start', String(Date.now() - 12 * 60_000));
    const html = renderToString(<SurvivalScreen />);
    expect(html).toContain('BURIED FOR');
    expect(html).toContain('Every minute counts');
  });

  it('shows the guide in Hindi when chosen, with a Hindi line for every English one', () => {
    const devanagari = /[\u0900-\u097F]/;
    for (const t of GUIDE) {
      expect(t.titleHi).toMatch(devanagari);
      expect(t.gistHi).toMatch(devanagari);
      for (const b of t.blocks) {
        expect(b.headingHi).toMatch(devanagari);
        for (const l of b.lines) expect(l.hi).toMatch(devanagari);
      }
    }
    store.set('snowhelp:guide-lang', 'hi');
    const html = renderToString(<SurvivalScreen />);
    expect(html).toContain('बर्फ़ में गाड़ी फँस जाए');
    expect(html).toContain('सामान्य जानकारी');
  });
});
