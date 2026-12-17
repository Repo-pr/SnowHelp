import { describe, expect, it } from 'vitest';
import { countdown, dueNow, engineOff, engineOn, exhaustChecked, nextEngineRun, schedule, startTimer } from './coTimer';

const MIN = 60_000;
const T0 = Date.UTC(2026, 11, 17, 12, 0, 0);

describe('CO timer', () => {
  it('rings "engine off" after 10 minutes of engine', () => {
    const s = startTimer(T0, true);
    expect(dueNow(s, T0 + 9 * MIN)).toEqual([]);
    expect(dueNow(s, T0 + 10 * MIN)).toEqual([{ kind: 'engine_off', at: T0 + 10 * MIN }]);
  });

  it('rings the exhaust check every 30 minutes, engine on or off', () => {
    let s = startTimer(T0, false);
    expect(schedule(s)).toEqual([{ kind: 'exhaust', at: T0 + 30 * MIN }]);
    expect(dueNow(s, T0 + 30 * MIN).map((d) => d.kind)).toEqual(['exhaust']);
    s = exhaustChecked(s, T0 + 31 * MIN);
    expect(dueNow(s, T0 + 60 * MIN)).toEqual([]);
    expect(dueNow(s, T0 + 61 * MIN).map((d) => d.kind)).toEqual(['exhaust']);
  });

  it('puts "engine off" first when both are due (after the app was closed)', () => {
    const s = startTimer(T0, true);
    expect(dueNow(s, T0 + 45 * MIN).map((d) => d.kind)).toEqual(['engine_off', 'exhaust']);
  });

  it('switching the engine off stops its alarm and plans the next run an hour after it started', () => {
    let s = startTimer(T0, false);
    s = engineOn(s, T0 + 5 * MIN);
    expect(s.lastExhaustCheck).toBe(T0 + 5 * MIN); // starting the engine counts as a check
    s = engineOff(s, T0 + 15 * MIN);
    expect(dueNow(s, T0 + 20 * MIN)).toEqual([]);
    expect(nextEngineRun(s)).toBe(T0 + 65 * MIN);
  });

  it('has no next run while the engine is on or before it ever ran', () => {
    expect(nextEngineRun(startTimer(T0, true))).toBeNull();
    expect(nextEngineRun(startTimer(T0, false))).toBeNull();
  });

  it('formats a countdown', () => {
    expect(countdown(10 * MIN)).toBe('10:00');
    expect(countdown(5_000)).toBe('0:05');
    expect(countdown(-1)).toBe('0:00');
  });
});
