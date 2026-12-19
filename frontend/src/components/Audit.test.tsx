import { describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';
import { emailedCount, NOBODY_EMAILED } from '../lib/distress';
import { CoTimer } from './CoTimer';

describe('SOS: received is not the same as emailed', () => {
  it('reads the emailed count from every server answer shape', () => {
    expect(emailedCount({ emailed: 0 })).toBe(0);
    expect(emailedCount({ emailed: 2 })).toBe(2);
    expect(emailedCount({ contacts: { 'a@x.in': 'confirmed', 'b@x.in': 'pending' } })).toBe(1);
    expect(emailedCount({ notified: 'published to 2 contact(s); 0 confirmed at send time' })).toBe(0);
    expect(emailedCount({ notified: 'no contacts given' })).toBe(0);
    expect(emailedCount({})).toBeNull();
  });
  it('says plainly that nobody was emailed', () => {
    expect(NOBODY_EMAILED).toMatch(/nobody was emailed/);
    expect(NOBODY_EMAILED).toMatch(/112/);
  });
});

describe('CO safety timer', () => {
  it('says it is a reminder, not a detector', () => {
    const html = renderToString(<CoTimer />).replace(/<!-- -->/g, '');
    expect(html).toContain('Carbon monoxide safety timer');
    expect(html).toContain('not a carbon monoxide detector');
  });
});
