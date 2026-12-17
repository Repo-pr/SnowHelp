import { describe, expect, it } from 'vitest';
import { RESCUE_STEPS, elapsed, phaseAt } from './avalanche';

describe('avalanche golden-hour timer', () => {
  it('follows the published survival phases', () => {
    expect(phaseAt(0).phase).toBe('target');
    expect(phaseAt(9.9).phase).toBe('target');
    expect(phaseAt(10).phase).toBe('survival');
    expect(phaseAt(18).phase).toBe('asphyxia');
    expect(phaseAt(34.9).phase).toBe('asphyxia');
    expect(phaseAt(35).phase).toBe('latent');
    expect(phaseAt(500).phase).toBe('latent');
    expect(phaseAt(-1).phase).toBe('target');
  });

  it('shows elapsed time', () => {
    expect(elapsed(0)).toBe('0:00');
    expect(elapsed(65_000)).toBe('1:05');
    expect(elapsed(3_725_000)).toBe('1:02:05');
  });

  it('starts the rescue checklist by watching and calling 112', () => {
    expect(RESCUE_STEPS[0].text).toMatch(/last place/);
    expect(RESCUE_STEPS[1].text).toMatch(/112/);
  });
});
