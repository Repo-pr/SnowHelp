import type { AvalancheReading, ForecastSeries, RoadEntry, Verdict } from '../sources/types';
import { sunTimes } from './sun';
import { nowIst } from './time';

/**
 * Departure window (feature 2): "If I leave at X and the drive takes N minutes,
 * will the road still be open when I get there?"
 *
 * Evidence used, and only this:
 *  - today's road status and DGRE avalanche level (as /api/status picks them)
 *  - the DGRE warning's valid_until (after that, the danger level is unknown)
 *  - hourly snowfall from the Open-Meteo forecast for the district
 *  - sunrise and sunset (calculated)
 * Two closure patterns are applied as SnowHelp's own conservative rules of thumb
 * (documented in docs/VERDICT_RULES.md, not official data):
 *  - roads are often closed during heavy snow, and stay blocked for some hours
 *    after it stops until they are cleared;
 *  - driving hill roads in the dark is far riskier (black ice, no help passing).
 * Road closures themselves are never predicted: a road closed now stays "closed".
 */

export const HEAVY_SNOW_CM_PER_H = 1; // an hour with this much snow is "heavy"
export const CLEARING_HOURS = 6; // assume a road may stay blocked this long after heavy snow stops
const HOUR = 3_600_000;

export type Confidence = 'low' | 'medium' | 'high';
export type Severity = 'danger' | 'caution' | 'missing' | 'info';

export interface Reason {
  kind:
    | 'road_closed' | 'road_unknown' | 'road_caution' | 'avalanche' | 'avalanche_missing' | 'avalanche_expires'
    | 'heavy_snow' | 'recent_snow' | 'light_snow' | 'dark' | 'no_forecast' | 'old_forecast' | 'far_ahead' | 'demo_data';
  severity: Severity;
  text: string;
}

/** What /api/status says for one date: road reports and the avalanche reading */
export interface DayPicture {
  roads: Pick<RoadEntry, 'name' | 'status' | 'reason'>[] | null; // null = no road report
  roadsAreDemo: boolean;
  avalanche: (Pick<AvalancheReading, 'danger_level' | 'level' | 'above_m' | 'valid_until'> & { issued_at?: string; assumed_from?: string }) | null;
  avalancheCovered: boolean;
}

export interface DepartureContext {
  now: string; // ISO
  day: (date: string) => DayPicture; // date = YYYY-MM-DD (IST)
  forecast: ForecastSeries | null;
  lat: number;
  lon: number;
}

export interface Assessment {
  start: string;
  arrive: string;
  verdict_on_arrival: Verdict;
  confidence: Confidence;
  summary: string;
  reasons: Reason[];
  heavy_snow_from: string | null;
  snow_during_trip_cm: number | null;
  sunset: string | null;
  dark: boolean;
}

export interface TimelineSlot {
  start: string;
  arrive: string;
  verdict: Verdict;
  confidence: Confidence;
  summary: string;
  /** part of the drive is between sunset and sunrise */
  dark: boolean;
  reasons: Reason[];
}

export interface DeparturePlan extends Assessment {
  leave_before: string | null;
  wait_until: string | null;
  timeline: TimelineSlot[];
  /** best start in the next 24 h: daylight only, never worse than caution; null = no clearly safe time */
  best: { start: string; arrive: string; verdict: Verdict } | null;
}

// ---------- helpers ----------
const t = (iso: string) => Date.parse(iso);
const iso = (ms: number) => nowIst(new Date(ms));
const dateOf = (x: string) => x.slice(0, 10);
const RANK: Record<Verdict, number> = { open: 0, caution: 1, unknown: 2, closed: 3 };
const LEVELS: Confidence[] = ['low', 'medium', 'high'];

/** "2:30 PM", or "Fri 2:30 PM" when not on `sameDayAs` */
export function clock(x: string, sameDayAs?: string): string {
  const d = new Date(t(x) + 5.5 * HOUR);
  const h = d.getUTCHours();
  const s = `${h % 12 || 12}:${String(d.getUTCMinutes()).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`;
  if (!sameDayAs || dateOf(x) === dateOf(sameDayAs)) return s;
  return `${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getUTCDay()]} ${s}`;
}

/** "20 Dec" from an ISO date or time */
function dayMonth(x: string): string {
  const [, m, d] = x.slice(0, 10).split('-').map(Number);
  return `${d} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m - 1]}`;
}

function listNames(names: string[]) {
  return names.length <= 2 ? names.join(' and ') : `${names.slice(0, 2).join(', ')} and ${names.length - 2} more`;
}

/** Hourly snowfall as [hourStartMs, cm] pairs (Open-Meteo values are totals for the hour ENDING at `time`) */
function snowHours(f: ForecastSeries): [number, number][] {
  return f.hourly.time.map((x, i) => [t(x) - HOUR, f.hourly.snowfall_cm[i] ?? 0]);
}

// ---------- one departure time ----------
export function assess(ctx: DepartureContext, start: string, durationMin: number): Assessment {
  const s = t(start);
  const a = s + durationMin * 60_000;
  const arrive = iso(a);
  const reasons: Reason[] = [];
  let verdict = 'open' as Verdict; // widened: worse() changes it
  const worse = (v: Verdict) => {
    if (RANK[v] > RANK[verdict]) verdict = v;
  };
  let conf = 2 as number; // index into LEVELS
  const down = (n = 1) => (conf = Math.max(0, conf - n));

  // 1. Road status and avalanche level (today's official picture for the arrival date)
  const day = ctx.day(dateOf(arrive));
  let noRoads = false;
  if (day.roadsAreDemo) {
    // Demo roads never decide the verdict (same rule as computeVerdict R2)
    noRoads = true;
    down();
    reasons.push({ kind: 'demo_data', severity: 'missing', text: 'No official road report exists for this district. Live traffic data is not an official report: ask the local police before you go.' });
  } else if (day.roads === null) {
    noRoads = true;
    down();
    reasons.push({ kind: 'road_unknown', severity: 'missing', text: 'There is no current official road report for this district, so we cannot say if the road is open.' });
  } else {
    const closed = day.roads.filter((r) => r.status === 'closed');
    const caution = day.roads.filter((r) => r.status === 'caution');
    if (closed.length) {
      worse('closed');
      reasons.push({
        kind: 'road_closed', severity: 'danger',
        text: `${listNames(closed.map((r) => r.name))} ${closed.length > 1 ? 'are' : 'is'} closed now. We cannot predict when ${closed.length > 1 ? 'they' : 'it'} will reopen, so plan as if ${closed.length > 1 ? 'they are' : 'it is'} still closed.`,
      });
    }
    if (caution.length) {
      worse('caution');
      reasons.push({
        kind: 'road_caution', severity: 'caution',
        text: `Take care on ${listNames(caution.map((r) => r.name))}${caution[0].reason ? `: ${caution[0].reason}` : ''}.`,
      });
    }
  }

  // Carry the latest bulletin over after it runs out, until a newer one arrives (labelled as assumed)
  const av = day.avalanche;
  const carried = !!av && t(av.valid_until) < s;
  if (av) {
    const where = av.above_m ? ` above ${av.above_m} m` : '';
    if (av.danger_level >= 4) {
      worse('closed');
      reasons.push({ kind: 'avalanche', severity: 'danger', text: `Avalanche danger is level ${av.danger_level} (${av.level})${where}. DGRE advises no movement.` });
    } else if (av.danger_level >= 2) {
      worse('caution');
      reasons.push({ kind: 'avalanche', severity: 'caution', text: `Avalanche danger is level ${av.danger_level} (${av.level})${where}. Avoid stopping under snow-loaded slopes.` });
    }
    if (carried || av.assumed_from) {
      down();
      reasons.push({
        kind: 'avalanche_expires', severity: 'info',
        text: `Assuming the avalanche level issued ${dayMonth(av.assumed_from ?? av.issued_at ?? av.valid_until)} holds. DGRE usually issues a new bulletin each day; until one arrives we assume the last level holds.`,
      });
    } else if (t(av.valid_until) < a) {
      down();
      reasons.push({
        kind: 'avalanche_expires', severity: 'info',
        text: `The avalanche warning runs out at ${clock(av.valid_until, ctx.now)}, before you arrive. DGRE usually issues a new bulletin each day; until one arrives we assume the last level holds.`,
      });
    }
  } else if (day.avalancheCovered) {
    worse('caution');
    down();
    reasons.push({ kind: 'avalanche_missing', severity: 'missing', text: 'No current avalanche warning covers your trip, so the avalanche danger is unknown.' });
  }
  // No official road report: an official avalanche reading makes it caution, otherwise unknown (computeVerdict R2)
  if (noRoads) {
    worse(av ? 'caution' : 'unknown');
    conf = 0; // never more than low confidence without an official road report
  }

  // 2. Snow timing (weather model)
  let heavyFrom: string | null = null;
  let tripSnow: number | null = null;
  const f = ctx.forecast;
  const lastHour = f ? t(f.hourly.time[f.hourly.time.length - 1] ?? '') : NaN;
  if (!f || !(lastHour >= a)) {
    worse('caution');
    down(2);
    reasons.push({ kind: 'no_forecast', severity: 'missing', text: 'No weather forecast covers your arrival time, so we cannot tell if snow will close the road.' });
  } else {
    const hours = snowHours(f);
    if ((t(ctx.now) - t(f.fetched_at)) / HOUR > 6) {
      down();
      reasons.push({ kind: 'old_forecast', severity: 'info', text: `The weather forecast is from ${clock(f.fetched_at, ctx.now)}; it may have changed.` });
    }
    const heavy = hours.filter(([h, cm]) => cm >= HEAVY_SNOW_CM_PER_H);
    // Heavy snow during the drive, or recently enough that roads may not be cleared yet
    const during = heavy.filter(([h]) => h < a && h + HOUR > s);
    const recent = heavy.filter(([h]) => h + HOUR <= s && h + HOUR + CLEARING_HOURS * HOUR > a);
    tripSnow = Math.round(hours.filter(([h]) => h < a && h + HOUR > s).reduce((x, [, cm]) => x + cm, 0) * 10) / 10;
    const next = heavy.find(([h]) => h + HOUR > s);
    heavyFrom = next ? iso(Math.max(next[0], s)) : null;

    if (during.length) {
      worse('closed');
      down();
      const cm = Math.round(during.reduce((x, [, c]) => x + c, 0));
      reasons.push({
        kind: 'heavy_snow', severity: 'danger',
        text: `Heavy snow (about ${cm} cm) is forecast from ${clock(iso(Math.max(during[0][0], s)), ctx.now)}, before you arrive at ${clock(arrive, ctx.now)}. Hill roads are often closed during heavy snow, so expect this road may be blocked.`,
      });
    } else if (recent.length) {
      worse('closed');
      down();
      reasons.push({
        kind: 'recent_snow', severity: 'danger',
        text: `Heavy snow is forecast to stop at ${clock(iso(recent[recent.length - 1][0] + HOUR), ctx.now)}. Roads can stay blocked for hours after snow stops while they are cleared (we assume at least ${CLEARING_HOURS} hours).`,
      });
    } else if (tripSnow > 0) {
      worse('caution');
      reasons.push({ kind: 'light_snow', severity: 'caution', text: `Light snow is possible during the drive (about ${tripSnow} cm). Carry chains and drive slowly.` });
    }
  }

  // 3. Darkness
  const sunStart = sunTimes(dateOf(start), ctx.lat, ctx.lon);
  const sunEnd = sunTimes(dateOf(arrive), ctx.lat, ctx.lon);
  const sunset = sunEnd?.sunset ?? null;
  const dark: string[] = [];
  if (sunStart && s < t(sunStart.sunrise)) dark.push(`you would start before sunrise (${clock(sunStart.sunrise)})`);
  if (sunStart && s > t(sunStart.sunset)) dark.push(`you would start after sunset (${clock(sunStart.sunset)})`);
  else if (sunEnd && a > t(sunEnd.sunset)) dark.push(`you would arrive after sunset (${clock(sunEnd.sunset)})`);
  else if (dateOf(start) !== dateOf(arrive)) dark.push('you would drive through the night');
  if (dark.length) {
    worse('caution');
    reasons.push({
      kind: 'dark', severity: 'caution',
      text: `Part of the drive is in the dark: ${dark.join(' and ')}. Black ice is worst at night and early morning, and help is far away.`,
    });
  }

  // 4. How far ahead
  const lead = (s - t(ctx.now)) / HOUR;
  if (lead > 12) {
    down(lead > 36 ? 2 : 1);
    reasons.push({ kind: 'far_ahead', severity: 'info', text: `You are planning ${Math.round(lead)} hours ahead. Conditions can change a lot; check again before you leave.` });
  }

  if (verdict === 'unknown') conf = 0;
  const confidence = LEVELS[conf];
  const officiallyClosed = reasons.some((r) => r.kind === 'road_closed' || (r.kind === 'avalanche' && r.severity === 'danger'));
  const summary =
    verdict === 'open'
      ? `Likely open when you arrive at ${clock(arrive, ctx.now)}.`
      : verdict === 'caution'
        ? `Risky conditions when you arrive at ${clock(arrive, ctx.now)}. Go only if you must, with care.`
        : verdict === 'closed'
          ? officiallyClosed
            ? 'Closed now. Do not go.'
            : `Likely closed or blocked by snow when you arrive at ${clock(arrive, ctx.now)}.`
          : 'We cannot tell: there is no current official road report.';

  return { start, arrive, verdict_on_arrival: verdict, confidence, summary, reasons, heavy_snow_from: heavyFrom, snow_during_trip_cm: tripSnow, sunset, dark: dark.length > 0 };
}

// ---------- the whole plan: one assessment, a 24-hour timeline and a suggestion ----------
export const STEP_MIN = 30;
export const TIMELINE_HOURS = 24;

export function planDeparture(ctx: DepartureContext, start: string, durationMin: number): DeparturePlan {
  const main = assess(ctx, start, durationMin);

  // Timeline: every 30 minutes for the next 24 hours, from the next half hour
  const step = STEP_MIN * 60_000;
  const first = Math.ceil(t(ctx.now) / step) * step;
  const timeline = Array.from({ length: (TIMELINE_HOURS * 60) / STEP_MIN }, (_, i) => {
    const x = assess(ctx, iso(first + i * step), durationMin);
    return { start: x.start, arrive: x.arrive, verdict: x.verdict_on_arrival, confidence: x.confidence, summary: x.summary, dark: x.dark, reasons: x.reasons };
  });

  // Best start: daylight only (leave after sunrise, arrive before sunset), never "can't tell" or
  // closed, open before caution, then the earliest. Null = no clearly safe time in the next 24 h.
  const okay = timeline.filter((x) => !x.dark && (x.verdict === 'open' || x.verdict === 'caution'));
  okay.sort((p, q) => RANK[p.verdict] - RANK[q.verdict] || t(p.start) - t(q.start));
  const best = okay[0] ? { start: okay[0].start, arrive: okay[0].arrive, verdict: okay[0].verdict } : null;

  // leave_before: latest start that still arrives before heavy snow and before dark
  let leaveBefore: string | null = null;
  let lbWhy = 'dark';
  if (main.verdict_on_arrival === 'open' || main.verdict_on_arrival === 'caution') {
    const limits = [
      { at: main.heavy_snow_from, why: 'heavy snow' },
      { at: main.sunset, why: 'dark' },
    ].filter((x): x is { at: string; why: string } => !!x.at && t(x.at) > t(main.start));
    limits.sort((x, y) => t(x.at) - t(y.at));
    if (limits.length) {
      const lb = t(limits[0].at) - durationMin * 60_000;
      if (lb > t(main.start)) {
        leaveBefore = iso(lb);
        lbWhy = limits[0].why;
      }
    }
  }

  // wait_until: the first later start that is better (open if possible). Never offered for an
  // official closure, because we cannot know when it reopens.
  let waitUntil: string | null = null;
  const official = main.reasons.some((r) => r.kind === 'road_closed');
  if (main.verdict_on_arrival !== 'open' && !official) {
    const later = timeline.filter((x) => t(x.start) > t(main.start));
    const better = later.find((x) => x.verdict === 'open' && !x.dark) ?? later.find((x) => !x.dark && RANK[x.verdict] < RANK[main.verdict_on_arrival]);
    waitUntil = better?.start ?? null;
  }

  const summary = waitUntil
    ? `${main.summary} Safer: wait and leave at ${clock(waitUntil, ctx.now)}.`
    : leaveBefore
      ? `${main.summary} Leave before ${clock(leaveBefore, ctx.now)} to arrive before ${lbWhy}.`
      : main.summary;

  return { ...main, summary, leave_before: leaveBefore, wait_until: waitUntil, timeline, best };
}
