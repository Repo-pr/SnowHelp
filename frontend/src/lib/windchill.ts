/**
 * Feature 18: wind chill, frostbite time and cold risk.
 *
 * Wind chill: the 2001 NWS / Environment Canada wind chill index, as published by the
 * US National Weather Service (https://www.weather.gov/gjt/windchill):
 *   WCT(°F) = 35.74 + 0.6215·T − 35.75·V^0.16 + 0.4275·T·V^0.16
 *   T = air temperature in °F, V = wind speed in mph (at 10 m), valid for V > 4 mph.
 * We convert °C and km/h in and out, which is the same equation in metric units.
 *
 * Risk levels and time to frostbite: Environment Canada wind chill hazard table
 * (https://www.canada.ca/en/services/environment/weather/severeweather/wind-chill-index.html).
 * Environment Canada also notes that wet skin cools faster and that frostbite can come
 * sooner than the table says in winds over 50 km/h. SnowHelp turns those two notes into
 * one rule of its own: raise the risk by one level. The screen says so.
 */

export const WIND_MIN_KMH = 4 * 1.609344; // the formula is valid above 4 mph
export const TEMP_MAX_C = 10; // SnowHelp only shows wind chill for cold air (10 °C or colder)

export type RiskLevel = 'low' | 'moderate' | 'high' | 'very_high' | 'severe' | 'extreme';
export const RISK_ORDER: RiskLevel[] = ['low', 'moderate', 'high', 'very_high', 'severe', 'extreme'];

export interface RiskBand {
  level: RiskLevel;
  label: string;
  /** wind chill (°C, rounded) at or below which this band starts */
  from: number;
  /** minutes to frostbite of exposed skin, [shortest, longest], or null if not stated */
  frostbiteMin: [number, number] | null;
  risk: string;
  action: string;
}

/** Environment Canada wind chill hazard table, coldest last */
export const RISK_BANDS: RiskBand[] = [
  { level: 'low', label: 'Low', from: Infinity, frostbiteMin: null,
    risk: 'Slight increase in discomfort.',
    action: 'Dress warmly and stay dry.' },
  { level: 'moderate', label: 'Moderate', from: -10, frostbiteMin: null,
    risk: 'Hypothermia and frostbite are possible with long exposure without protection.',
    action: 'Wear layers, a cap, gloves and something over your face. Keep dry.' },
  { level: 'high', label: 'High', from: -28, frostbiteMin: [10, 30],
    risk: 'High risk of frostbite. High risk of hypothermia with long exposure without enough clothing or shelter.',
    action: 'Cover all skin. Check face, fingers and toes often for numbness or whiteness. Limit time outside.' },
  { level: 'very_high', label: 'Very high', from: -40, frostbiteMin: [5, 10],
    risk: 'Very high risk of frostbite and hypothermia.',
    action: 'Stay in the car or shelter. If you must go out, keep it to a few minutes with all skin covered.' },
  { level: 'severe', label: 'Severe', from: -48, frostbiteMin: [2, 5],
    risk: 'Severe risk of frostbite and hypothermia.',
    action: 'Do not go out unless your life depends on it. Keep everyone together under every layer you have.' },
  { level: 'extreme', label: 'Extreme', from: -55, frostbiteMin: [0, 2],
    risk: 'Outdoor conditions are hazardous. Exposed skin can freeze in under 2 minutes.',
    action: 'Stay in shelter. Call 112 if anyone shows signs of hypothermia.' },
];

const cToF = (c: number) => (c * 9) / 5 + 32;
const fToC = (f: number) => ((f - 32) * 5) / 9;

/** Wind chill in °C. Below 4 mph of wind it equals the air temperature. */
export function windChillC(tempC: number, windKmh: number): number {
  if (!Number.isFinite(tempC) || !Number.isFinite(windKmh) || windKmh < 0) throw new Error('bad input');
  if (windKmh <= WIND_MIN_KMH) return tempC;
  const T = cToF(tempC);
  const v = Math.pow(windKmh / 1.609344, 0.16);
  return fToC(35.74 + 0.6215 * T - 35.75 * v + 0.4275 * T * v);
}

export function bandFor(windChill: number): RiskBand {
  const wc = Math.round(windChill);
  let band = RISK_BANDS[0];
  for (const b of RISK_BANDS) if (wc <= b.from) band = b;
  return band;
}

export interface ColdInput {
  tempC: number;
  windKmh: number;
  wet: boolean;
  /** minutes the person will be outside or exposed */
  exposureMin: number;
}

export type ColdResult =
  | {
      ok: true;
      windChill: number;
      band: RiskBand;
      /** band after SnowHelp's wet / strong-wind rule */
      level: RiskLevel;
      raisedBecause: string[];
      /** true when exposure reaches the shortest frostbite time of the band */
      frostbiteLikely: boolean;
      /** minutes before frostbite can start (shortest time in the band), if the band states one */
      frostbiteWithinMin: number | null;
    }
  | { ok: false; error: string };

export function coldRisk(i: ColdInput): ColdResult {
  if (!Number.isFinite(i.tempC) || i.tempC < -60 || i.tempC > 40) return { ok: false, error: 'Enter the air temperature in °C (−60 to 40).' };
  if (!Number.isFinite(i.windKmh) || i.windKmh < 0 || i.windKmh > 200) return { ok: false, error: 'Enter the wind speed in km/h (0 to 200).' };
  if (!Number.isFinite(i.exposureMin) || i.exposureMin < 0 || i.exposureMin > 24 * 60) return { ok: false, error: 'Enter the time outside in minutes (0 to 1440).' };
  if (i.tempC > TEMP_MAX_C) return { ok: false, error: `Wind chill only applies to cold air (${TEMP_MAX_C} °C or colder).` };

  const windChill = windChillC(i.tempC, i.windKmh);
  const band = bandFor(windChill);
  const raisedBecause: string[] = [];
  if (i.wet) raisedBecause.push('wet skin or clothing cools faster');
  if (i.windKmh > 50) raisedBecause.push('frostbite can come sooner in winds over 50 km/h');
  const idx = Math.min(RISK_ORDER.length - 1, RISK_ORDER.indexOf(band.level) + (raisedBecause.length ? 1 : 0));
  const level = RISK_ORDER[idx];
  const effective = RISK_BANDS[idx];
  const frostbiteWithinMin = effective.frostbiteMin ? effective.frostbiteMin[0] : null;
  const frostbiteLikely = frostbiteWithinMin !== null && i.exposureMin >= frostbiteWithinMin;
  return { ok: true, windChill, band, level, raisedBecause, frostbiteLikely, frostbiteWithinMin };
}

export const bandByLevel = (l: RiskLevel) => RISK_BANDS[RISK_ORDER.indexOf(l)];
