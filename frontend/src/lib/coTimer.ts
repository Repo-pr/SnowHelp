/**
 * Feature 17: carbon monoxide (CO) alert timer.
 *
 * Two alarms, both loud, both need a tap to stop:
 *  1. "Turn the engine off": 10 minutes after you say the engine is on.
 *     NWS and CDC advise running the engine only about 10 minutes each hour.
 *  2. "Check the exhaust pipe": every 30 minutes while the timer runs, engine on
 *     or off, because falling or drifting snow can block the pipe again and push
 *     exhaust (CO) into the car. (Owner's spec: a 30-minute CO alarm.)
 *
 * Timing is based on clock time saved on the phone, not on a running counter,
 * so closing or reloading the app does not lose it: an alarm that came due while
 * the app was closed rings as soon as it is opened again.
 *
 * Pure logic only: the screen and the sound are in components/CoTimer.tsx.
 */

export const ENGINE_ON_MAX_MS = 10 * 60_000;
export const EXHAUST_CHECK_MS = 30 * 60_000;
/** Earliest suggested restart: one engine run per hour */
export const ENGINE_CYCLE_MS = 60 * 60_000;

export interface CoTimerState {
  /** when the timer was started (ms since epoch) */
  startedAt: number;
  /** when the engine was last switched on, or null when off */
  engineOnSince: number | null;
  /** when the last finished engine run started, or null if none yet */
  lastRunStart: number | null;
  /** when the exhaust was last checked (starts at startedAt) */
  lastExhaustCheck: number;
}

export type AlarmKind = 'engine_off' | 'exhaust';

export interface Due {
  kind: AlarmKind;
  at: number;
}

export function startTimer(now: number, engineOn: boolean): CoTimerState {
  return { startedAt: now, engineOnSince: engineOn ? now : null, lastRunStart: null, lastExhaustCheck: now };
}

export function engineOn(s: CoTimerState, now: number): CoTimerState {
  // Turning the engine on means you have just checked the pipe (the screen asks you to)
  return { ...s, engineOnSince: now, lastExhaustCheck: now };
}

export function engineOff(s: CoTimerState, now: number): CoTimerState {
  return { ...s, engineOnSince: null, lastRunStart: s.engineOnSince ?? s.lastRunStart };
}

export function exhaustChecked(s: CoTimerState, now: number): CoTimerState {
  return { ...s, lastExhaustCheck: now };
}

/** The next alarm times, whether due yet or not, soonest first */
export function schedule(s: CoTimerState): Due[] {
  const out: Due[] = [{ kind: 'exhaust', at: s.lastExhaustCheck + EXHAUST_CHECK_MS }];
  if (s.engineOnSince !== null) out.push({ kind: 'engine_off', at: s.engineOnSince + ENGINE_ON_MAX_MS });
  return out.sort((a, b) => a.at - b.at);
}

/** Alarms ringing now. "Engine off" comes first: it matters most. */
export function dueNow(s: CoTimerState, now: number): Due[] {
  return schedule(s)
    .filter((d) => d.at <= now)
    .sort((a, b) => (a.kind === b.kind ? 0 : a.kind === 'engine_off' ? -1 : 1));
}

/** When the next engine run would keep to about 10 minutes per hour (null if engine is on or never ran) */
export function nextEngineRun(s: CoTimerState): number | null {
  if (s.engineOnSince !== null || s.lastRunStart === null) return null;
  // About 10 minutes in each hour: the next run starts an hour after the last one started
  return s.lastRunStart + ENGINE_CYCLE_MS;
}

/** "9:59", "0:05" */
export function countdown(ms: number): string {
  const t = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(t / 60);
  const sec = t % 60;
  return `${m}:${String(sec).padStart(2, '0')}`;
}

// ---------- Saved on the phone ----------

const KEY = 'snowhelp:co-timer';

export function loadTimer(): CoTimerState | null {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null') as CoTimerState | null;
    if (s && typeof s.startedAt === 'number' && typeof s.lastExhaustCheck === 'number') return s;
  } catch {
    /* ignore */
  }
  return null;
}

export function saveTimer(s: CoTimerState | null) {
  if (s) localStorage.setItem(KEY, JSON.stringify(s));
  else localStorage.removeItem(KEY);
}
