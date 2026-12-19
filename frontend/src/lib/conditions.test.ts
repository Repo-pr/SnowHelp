import { describe, expect, it } from 'vitest';
import { conditionsOf } from './conditions';

const base = { avalanche: null, forecast: { snow_next_24h: false, snowfall_cm_24h: 0, temp_min_c: -2, wind_max_kmh: 10, source: 'x' }, storm_warning: undefined, weather_warnings: { fetched_at: '', source: '', items: [] } };

describe('conditionsOf', () => {
  it('is calm with light weather and no warnings', () => {
    expect(conditionsOf(base as never)?.level).toBe('calm');
  });
  it('takes care at avalanche level 2 or -12°C', () => {
    const r = conditionsOf({ ...base, avalanche: { danger_level: 2, level: 'yellow' }, forecast: { ...base.forecast, temp_min_c: -12 } } as never)!;
    expect(r.level).toBe('care');
    expect(r.reasons).toEqual(['avalanche level 2', '-12°C lowest']);
  });
  it('is risky at avalanche level 3 or heavy snow', () => {
    expect(conditionsOf({ ...base, avalanche: { danger_level: 3, level: 'orange' } } as never)!.level).toBe('risky');
    expect(conditionsOf({ ...base, forecast: { ...base.forecast, snowfall_cm_24h: 25 } } as never)!.level).toBe('risky');
  });
  it('gives nothing when there is no data at all', () => {
    expect(conditionsOf({ avalanche: null, forecast: null, weather_warnings: null } as never)).toBeNull();
  });
});
