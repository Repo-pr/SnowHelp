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
    expect(html).toContain('Carbon monoxide alarm');
    expect(html).toContain('Start: engine is ON');
    expect(html).toContain('How long will my fuel keep us warm?');
    expect(html).toContain('Heat for about'); // default inputs give a result
    for (const t of GUIDE) expect(html).toContain(t.title.replace('(', '').split(' ')[0]);
    expect(html).toContain('In an emergency call 112');
  });

  it('shows a running timer after a reload', () => {
    saveTimer(startTimer(Date.now(), true));
    const html = renderToString(<SurvivalScreen />);
    expect(html).toContain('Carbon monoxide alarm: running');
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
});
