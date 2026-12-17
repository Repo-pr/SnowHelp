/**
 * Feature 16: fuel runtime calculator.
 *
 * How many hours can the engine run for warmth, and how long does that last if
 * you follow the official advice to run it only about 10 minutes each hour?
 *
 * Idling rates come from Argonne National Laboratory (US Department of Energy)
 * measurements of real cars idling "with load" (accessories such as the heater
 * fan on). We use the "with load" figures on purpose: a stranded car runs its
 * heater, so the lower "no load" figures would overstate how long fuel lasts.
 *   Ford Focus 2.0 L petrol:        0.29 US gal/h = 1.10 L/h
 *   Volkswagen Jetta 2.0 L diesel:  0.39 US gal/h = 1.48 L/h
 *   Ford Crown Victoria 4.6 L petrol: 0.59 US gal/h = 2.23 L/h
 * Source: ANL Idling Reduction Savings Calculator worksheet,
 * https://www.anl.gov/sites/www/files/2018-02/idling_worksheet.pdf
 *
 * Duty cycle: "Run the motor about 10 minutes each hour for heat" (US National
 * Weather Service, https://www.weather.gov/safety/winter-during) and "Run the
 * motor (and heater) for about 10 minutes per hour" (CDC,
 * https://www.cdc.gov/winter-weather/safety/stay-safe-during-after-a-winter-storm-safety.html).
 *
 * These are estimates from US measurements: a real car can use more (cold
 * engine, old engine, AC/defrost) or less. The UI says so.
 */

export const LITRES_PER_US_GALLON = 3.785411784;

export type EngineClass = 'petrol_small' | 'diesel_small' | 'large' | 'custom';

export interface EngineOption {
  id: EngineClass;
  label: string;
  /** litres per hour while idling with the heater on; null for custom */
  litresPerHour: number | null;
  basis: string;
}

const lph = (gal: number) => Math.round(gal * LITRES_PER_US_GALLON * 100) / 100;

export const ENGINE_OPTIONS: EngineOption[] = [
  {
    id: 'petrol_small',
    label: 'Petrol car, engine up to about 2 litres (most hatchbacks and sedans)',
    litresPerHour: lph(0.29),
    basis: 'Measured: 2.0 L petrol car idling with load, 0.29 US gal/h',
  },
  {
    id: 'diesel_small',
    label: 'Diesel car or SUV, engine up to about 2.2 litres',
    litresPerHour: lph(0.39),
    basis: 'Measured: 2.0 L diesel car idling with load, 0.39 US gal/h. A 2.2 L engine may use a little more.',
  },
  {
    id: 'large',
    label: 'Big engine (above 2.5 litres), large SUV, pickup or van',
    litresPerHour: lph(0.59),
    basis: 'Measured: 4.6 L petrol car idling with load, 0.59 US gal/h',
  },
  { id: 'custom', label: 'I know my car’s idling fuel use', litresPerHour: null, basis: 'Your own figure' },
];

/** Gauge positions people can read off the dashboard */
export const GAUGE_OPTIONS: [string, number][] = [
  ['Full', 1],
  ['3/4', 0.75],
  ['Half', 0.5],
  ['1/4', 0.25],
  ['Needle near E (1/8)', 0.125],
];

/** Minutes of engine per hour that NWS and CDC advise */
export const ENGINE_MIN_PER_HOUR = 10;

/**
 * SnowHelp's own safety margin, so the answer errs on the short side: we assume the
 * engine uses 25% more than the measured figure (cold engine, heater fan, older car).
 */
export const SAFETY_MARGIN = 1.25;

export interface FuelInput {
  /** litres in the tank now */
  fuelLitres: number;
  /** litres to keep back to drive out when the road opens (user's choice) */
  keepLitres: number;
  /** idling litres per hour */
  litresPerHour: number;
}

export type FuelResult =
  | {
      ok: true;
      usableLitres: number;
      /** hours of engine running time */
      engineHours: number;
      /** hours of waiting covered at 10 minutes of engine per hour */
      waitHours: number;
    }
  | { ok: false; error: string };

export function fuelRuntime(i: FuelInput): FuelResult {
  const bad = (x: number) => !Number.isFinite(x) || x < 0;
  if (bad(i.fuelLitres) || i.fuelLitres > 200) return { ok: false, error: 'Enter the fuel in litres (0 to 200).' };
  if (bad(i.keepLitres) || i.keepLitres > 200) return { ok: false, error: 'Enter the litres to keep back (0 or more).' };
  if (!Number.isFinite(i.litresPerHour) || i.litresPerHour < 0.2 || i.litresPerHour > 10)
    return { ok: false, error: 'Idling use should be between 0.2 and 10 litres per hour.' };
  const usableLitres = Math.max(0, i.fuelLitres - i.keepLitres);
  const engineHours = usableLitres / (i.litresPerHour * SAFETY_MARGIN);
  const waitHours = engineHours * (60 / ENGINE_MIN_PER_HOUR);
  return { ok: true, usableLitres, engineHours, waitHours };
}

/** "3 h 20 min", "45 min", "2 days 4 h" */
export function formatHours(h: number): string {
  if (!Number.isFinite(h) || h <= 0) return '0 min';
  const totalMin = Math.floor(h * 60);
  if (totalMin < 60) return `${totalMin} min`;
  const days = Math.floor(totalMin / (24 * 60));
  const hours = Math.floor((totalMin % (24 * 60)) / 60);
  const mins = totalMin % 60;
  if (days > 0) return `${days} ${days === 1 ? 'day' : 'days'}${hours ? ` ${hours} h` : ''}`;
  return `${hours} h${mins ? ` ${mins} min` : ''}`;
}
