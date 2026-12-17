import { describe, expect, it } from 'vitest';
import { ENGINE_OPTIONS, formatHours, fuelRuntime } from './fuel';

describe('fuel runtime', () => {
  it('converts the Argonne figures to litres per hour', () => {
    const r = Object.fromEntries(ENGINE_OPTIONS.map((o) => [o.id, o.litresPerHour]));
    expect(r.petrol_small).toBe(1.1);
    expect(r.diesel_small).toBe(1.48);
    expect(r.large).toBe(2.23);
    expect(r.custom).toBeNull();
  });

  it('keeps back the reserve, adds the 25% safety margin and applies 10 minutes per hour', () => {
    const r = fuelRuntime({ fuelLitres: 16, keepLitres: 5, litresPerHour: 1.1 });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.usableLitres).toBe(11);
    expect(r.engineHours).toBeCloseTo(8, 5); // 11 / (1.1 * 1.25)
    expect(r.waitHours).toBeCloseTo(48, 5);
  });

  it('never goes negative when the reserve is more than the fuel', () => {
    const r = fuelRuntime({ fuelLitres: 3, keepLitres: 5, litresPerHour: 1.1 });
    expect(r.ok && r.engineHours).toBe(0);
  });

  it('rejects nonsense input', () => {
    expect(fuelRuntime({ fuelLitres: -1, keepLitres: 0, litresPerHour: 1 }).ok).toBe(false);
    expect(fuelRuntime({ fuelLitres: 10, keepLitres: 0, litresPerHour: 0 }).ok).toBe(false);
    expect(fuelRuntime({ fuelLitres: Number.NaN, keepLitres: 0, litresPerHour: 1 }).ok).toBe(false);
  });

  it('formats durations for people', () => {
    expect(formatHours(0)).toBe('0 min');
    expect(formatHours(0.75)).toBe('45 min');
    expect(formatHours(3 + 20 / 60)).toBe('3 h 20 min');
    expect(formatHours(2)).toBe('2 h');
    expect(formatHours(52)).toBe('2 days 4 h');
    expect(formatHours(24)).toBe('1 day');
  });
});
