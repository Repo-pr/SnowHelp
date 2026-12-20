import { describe, expect, it } from 'vitest';
import { toneNote, verdictTone } from './tone';

describe('verdictTone', () => {
  it('follows the official avalanche level for caution', () => {
    expect(verdictTone('caution', 1)).toBe('mild');
    expect(verdictTone('caution', 2)).toBe('caution');
    expect(verdictTone('caution', 3)).toBe('orange');
    expect(verdictTone('caution', null)).toBe('mild');
  });
  it('keeps closed red and unknown blue', () => {
    expect(verdictTone('closed', 2)).toBe('closed');
    expect(verdictTone('unknown', 3)).toBe('unknown');
  });
  it('names the alert', () => {
    expect(toneNote('caution', 3)).toBe('Orange avalanche alert (level 3)');
    expect(toneNote('unknown', 3)).toBeNull();
    expect(toneNote('closed', 2)).toBe('Road closure reported');
    expect(toneNote('closed', 4)).toBe('Red avalanche alert (level 4)');
  });
});
