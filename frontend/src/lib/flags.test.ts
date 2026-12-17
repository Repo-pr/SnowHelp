import { beforeEach, describe, expect, it } from 'vitest';
import { isOn } from './flags';

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  (globalThis as unknown as { localStorage: Pick<Storage, 'getItem'> }).localStorage = { getItem: (k) => store.get(k) ?? null };
});

describe('feature switches', () => {
  it('are on by default', () => {
    expect(isOn('crowdReports')).toBe(true);
    expect(isOn('ble')).toBe(true);
  });
  it('can be switched off on one phone without a rebuild', () => {
    store.set('snowhelp:flags', JSON.stringify({ p2p: false }));
    expect(isOn('p2p')).toBe(false);
    expect(isOn('routeAlerts')).toBe(true);
  });
  it('ignore a broken setting', () => {
    store.set('snowhelp:flags', '{oops');
    expect(isOn('p2p')).toBe(true);
  });
});
