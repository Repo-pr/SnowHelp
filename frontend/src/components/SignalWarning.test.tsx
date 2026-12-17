import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { SignalWarning } from './SignalWarning';

describe('SignalWarning', () => {
  it('shows TRAI routes and the source for Leh', () => {
    const html = renderToString(<SignalWarning slug="leh" />);
    expect(html).toContain('Nubra Valley to Pangong');
    expect(html).toContain('pib.gov.in');
  });
  it('says plainly when there is no official test', () => {
    const html = renderToString(<SignalWarning slug="chamoli" />);
    expect(html).toContain('has not published a drive test');
    expect(html).not.toContain('% of readings');
  });
});
