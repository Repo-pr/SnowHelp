import type { AvalancheReading, ForecastSeries, Verdict } from '../sources/types';
import { sunTimes } from './sun';
import { addHours } from './time';

/**
 * Departure window (feature 2): "if I leave at X and the drive takes N hours,
 * will I get there before the road turns dangerous? Leave before Y."
 *
 * What we can honestly predict:
 *  - when the weather model expects heavy snow at the destination (Open-Meteo, hourly)
 *  - when it gets dark (astronomy)
 *  - whether the avalanche warning runs out before you arrive (DGRE validity)
 * What we cannot predict: official road closures. Today's road status is used
 * as it is; if it is closed or unknown, we say so and don't invent a window.
 */

/** Hourly snowfall at or above this is treated as "heavy" (roads close or need chains) */
export const HEAVY_SNOW_CM_PER_H = 1;

export type Plan = 'ok' | 'caution' | 'risky' | 'closed' | 'unknown';

export interface DepartureInput {
  roadVerdict: Verdict; // the /api/status verdict for the departure date
  headline: string;
  depart: string; // ISO
  hours: number; // travel time
  forecast: ForecastSeries | null; // null = unavailable or stale
  avalanche: Pick<AvalancheReading, 'valid_until'> | null;
  lat: number;
  lon: number;
}

export interface Reason {
  kind: 'road_closed' | 'road_unknown' | 'road_caution' | 'snow' | 'light_snow' | 'dark' | 'avalanche_update' | 'no_forecast' | 'before_sunrise';
  text: string;
}

export interface DeparturePlan {
  plan: Plan;
  summary: string;
  depart: string;
  arrive: string;
  leave_before: string | null;
  heavy_snow_from: string | null;
  snow_during_trip_cm: number | null;
  sunset: string | null;
  reasons: Reason[];
}

const fmt = (iso: string) => {
  const d = new Date(Date.parse(iso) + 5.5 * 3_600_000);
  let h = d.getUTCHours();
  const m = String(d.getUTCMinutes()).padStart(2, '0');
  const ampm = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${h}:${m} ${ampm}`;
};
const dayOf = (iso: string) => iso.slice(0, 10);
const round = (x: number) => Math.round(x * 10) / 10;

export function planDeparture(input: DepartureInput): DeparturePlan {
  const { depart, hours } = input;
  const arrive = addHours(depart, hours);
  const reasons: Reason[] = [];
  const base = { depart, arrive, heavy_snow_from: null, snow_during_trip_cm: null } as const;

  // Sunset on the arrival day (and the departure day, for "leave before dark")
  const sun = sunTimes(dayOf(arrive), input.lat, input.lon);
  const sunset = sun?.sunset ?? null;

  if (input.roadVerdict === 'closed') {
    return {
      ...base, plan: 'closed', leave_before: null, sunset,
      summary: 'Do not go. A road on this route is closed now.',
      reasons: [{ kind: 'road_closed', text: `${input.headline}. Wait for it to be reopened; we can't predict when.` }],
    };
  }

  // --- Snow timing from the hourly forecast
  let heavyFrom: string | null = null;
  let tripSnow: number | null = null;
  let forecastCovers = false;
  if (input.forecast) {
    const { time, snowfall_cm } = input.forecast.hourly;
    const last = time[time.length - 1];
    forecastCovers = !!last && Date.parse(last) >= Date.parse(arrive);
    // Open-Meteo hourly values are the total for the hour ENDING at that time
    const tDep = Date.parse(depart);
    const tArr = Date.parse(arrive);
    let sum = 0;
    for (let i = 0; i < time.length; i++) {
      const t = Date.parse(time[i]);
      const s = snowfall_cm[i] ?? 0;
      if (t > tDep && t <= tArr + 3_600_000) sum += s;
      if (!heavyFrom && t > tDep - 3_600_000 && s >= HEAVY_SNOW_CM_PER_H) heavyFrom = addHours(time[i], -1);
    }
    tripSnow = forecastCovers ? round(sum) : null;
  }
  if (!input.forecast || !forecastCovers) {
    reasons.push({ kind: 'no_forecast', text: 'No weather forecast covers your arrival time, so we cannot tell when snow starts.' });
  }

  // --- Constraints -> latest safe departure
  const limits: { at: string; why: string }[] = [];
  if (heavyFrom) limits.push({ at: heavyFrom, why: 'heavy snow' });
  if (sunset) limits.push({ at: sunset, why: 'dark' });
  const earliest = limits.sort((a, b) => Date.parse(a.at) - Date.parse(b.at))[0];
  const leaveBefore = earliest ? addHours(earliest.at, -hours) : null;

  let plan = 'ok' as Plan; // widened: worse() changes it
  const worse = (p: Plan) => {
    const rank: Plan[] = ['ok', 'caution', 'risky', 'unknown', 'closed'];
    if (rank.indexOf(p) > rank.indexOf(plan)) plan = p;
  };

  if (heavyFrom && Date.parse(heavyFrom) < Date.parse(arrive)) {
    worse('risky');
    reasons.push({
      kind: 'snow',
      text: `Heavy snow is forecast from about ${fmt(heavyFrom)}${dayOf(heavyFrom) !== dayOf(depart) ? ` on ${dayOf(heavyFrom)}` : ''}, before you arrive at ${fmt(arrive)}.`,
    });
  } else if (heavyFrom) {
    reasons.push({ kind: 'snow', text: `Heavy snow is forecast from about ${fmt(heavyFrom)}, after you arrive.` });
  } else if (tripSnow !== null && tripSnow > 0) {
    worse('caution');
    reasons.push({ kind: 'light_snow', text: `Light snow is possible during the drive (about ${tripSnow} cm). Carry chains.` });
  }

  if (sunset && Date.parse(arrive) > Date.parse(sunset)) {
    worse('caution');
    reasons.push({ kind: 'dark', text: `You would arrive after sunset (${fmt(sunset)}). Hill roads are far more dangerous in the dark and in freezing night temperatures.` });
  }

  const startSun = sunTimes(dayOf(depart), input.lat, input.lon);
  if (startSun && Date.parse(depart) < Date.parse(startSun.sunrise)) {
    worse('caution');
    reasons.push({ kind: 'before_sunrise', text: `You would start before sunrise (${fmt(startSun.sunrise)}). Early morning is when black ice is worst.` });
  }

  if (input.roadVerdict === 'caution') {
    worse('caution');
    reasons.push({ kind: 'road_caution', text: `${input.headline}.` });
  }
  if (input.roadVerdict === 'unknown') {
    worse('unknown');
    reasons.push({ kind: 'road_unknown', text: 'There is no current official road report, so we cannot say if the road is open.' });
  }
  if (!input.forecast || !forecastCovers) worse('unknown');

  if (input.avalanche && Date.parse(arrive) > Date.parse(input.avalanche.valid_until)) {
    reasons.push({
      kind: 'avalanche_update',
      text: `The avalanche warning runs out at ${fmt(input.avalanche.valid_until)}; a new one is issued around then. Check again before you leave.`,
    });
  }

  const summary =
    plan === 'unknown'
      ? input.roadVerdict === 'unknown'
        ? 'We cannot judge this trip: there is no current road report. Ask the local police before you leave.'
        : 'We cannot judge this trip: no weather forecast covers your arrival time.'
      : leaveBefore && Date.parse(leaveBefore) < Date.parse(depart)
        ? `Too late to leave at ${fmt(depart)}. To arrive before ${earliest!.why === 'dark' ? 'dark' : 'heavy snow'}, you needed to leave before ${fmt(leaveBefore)}.`
        : leaveBefore
          ? `Leave before ${fmt(leaveBefore)} to arrive before ${earliest!.why === 'dark' ? 'dark' : 'heavy snow'}.`
          : 'No heavy snow is forecast for your trip.';

  return {
    depart, arrive, plan, summary,
    leave_before: leaveBefore,
    heavy_snow_from: heavyFrom,
    snow_during_trip_cm: tripSnow,
    sunset,
    reasons,
  };
}
