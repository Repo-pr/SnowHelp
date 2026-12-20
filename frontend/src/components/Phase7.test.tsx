import { describe, expect, it, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import { HomeScreen, stateGroup } from './HomeScreen';
import { Walkthrough } from './Walkthrough';
import { EmergencyBar } from './EmergencyBar';
import { Bi } from './Bi';

const noop = () => {};

const props = { onGo: noop, onNumbers: noop, onWalkthrough: noop, onSurvive: noop, onChoose: noop, onPick: noop, onOpen: noop, slug: null };

describe('Home screen', () => {
  const strip = (h: string) => h.replace(/<!-- -->/g, '');
  it('has no path cards: the bottom bar navigates', () => {
    const html = renderToString(<HomeScreen {...props} tripActive={false} sosActive={false} />);
    expect(html).not.toContain('class="paths"');
    expect(html).not.toContain('home-alert');
  });
  it('says when a trip or an SOS is already running', () => {
    const html = renderToString(<HomeScreen {...props} tripActive sosActive />);
    expect(html).toContain('Your trip timer is running');
    expect(html).toContain('Your SOS is open');
  });
  it('orders destination, bulletin, emergency help, checklist', () => {
    const html = strip(renderToString(<HomeScreen {...props} tripActive={false} sosActive={false} />));
    const order = ['Your destination', 'Official bulletin', 'Emergency help', 'id="h-check"'].map((t) => html.indexOf(t));
    expect(order.every((n) => n >= 0)).toBe(true);
    expect([...order].sort((x, y) => x - y)).toEqual(order);
    expect(html).toContain('href="tel:112"');
    expect(html).toContain('0 of 8');
    expect(html.match(/class="check-row /g)).toHaveLength(8);
  });
});

describe('Home tool map and FAQ', () => {
  it('lists every tool under before, on the road and if stuck, and ends with FAQs', () => {
    const html = renderToString(<HomeScreen {...props} tripActive={false} sosActive={false} />);
    for (const t of ['Before you go', 'On the road', 'If you’re stuck', 'Trip timer for your contacts', 'Send SOS, even with no signal']) expect(html).toContain(t);
    expect(html.indexOf('Questions and answers')).toBeGreaterThan(html.indexOf('Before you go'));
    expect(html).toContain('What do Low risk, Be careful, High risk and Danger mean, and why never Go?');
  });
});

describe('stateGroup', () => {
  it('matches state names to their number groups', () => {
    expect(stateGroup('Ladakh')?.items.length).toBeGreaterThan(0);
    expect(stateGroup('Jammu and Kashmir')?.title).toBe('Jammu & Kashmir');
    expect(stateGroup('Himachal Pradesh')?.items[0].number).toBe('1070');
    expect(stateGroup(undefined)).toBeNull();
  });
});

describe('First-run walkthrough', () => {
  it('is a labelled dialog with a Skip button on the first step', () => {
    const html = renderToString(<Walkthrough onDone={vi.fn()} />);
    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-modal="true"');
    expect(html).toContain('aria-labelledby="tour-title"');
    expect(html.replace(/<!-- -->/g, '')).toContain('Step 1 of 4');
    expect(html).toContain('>Skip<');
  });
});

describe('Bilingual emergency labels', () => {
  it('shows the 112 line in English and Hindi', () => {
    const html = renderToString(<EmergencyBar />);
    expect(html).toContain('In an emergency call 112');
    expect(html).toContain('आपातकाल में 112 पर कॉल करें');
    expect(html).toContain('href="tel:112"');
  });
  it('Bi keeps both languages as text', () => {
    const html = renderToString(<button><Bi en="Send SOS" hi="SOS भेजें" /></button>);
    expect(html).toContain('Send SOS');
    expect(html).toContain('<span class="hi" lang="hi">SOS भेजें</span>');
  });
});

import { cancelAskText, cancelNotice } from './StrandedScreen';
describe('Cancel SOS message', () => {
  it('only says emailed when a confirmed contact was emailed', () => {
    expect(cancelNotice({ told: 'no contacts given', contacts: 0, emailed: 0 })).toBe('SOS cancelled. No contacts were set, so nobody was told.');
    expect(cancelNotice({ told: 'published to 2 contact(s); 0 confirmed at send time', contacts: 2, emailed: 0 })).toMatch(/None of your contacts had confirmed/);
    expect(cancelNotice({ told: 'published to 2 contact(s); 2 confirmed at send time', contacts: 2, emailed: 2 })).toBe('SOS cancelled. SnowHelp emailed your 2 contacts that it was a mistake.');
    expect(cancelNotice({ told: 'no contacts given' })).toBe('SOS cancelled. No contacts were set, so nobody was told.');
  });
});

describe('Cancel SOS question', () => {
  it('uses the same rule as the message after cancelling', () => {
    expect(cancelAskText(true, 0, 0)).toContain('No contacts are set, so nobody will be told.');
    expect(cancelAskText(true, 2, 0)).toContain('None of your contacts has confirmed');
    expect(cancelAskText(true, 2, 1)).toContain('emails your contacts');
    expect(cancelAskText(false, 2, null)).toContain('nobody is emailed');
  });
});

import { contactProblem } from './TripScreen';
describe('Start trip contact check', () => {
  it('catches a missing or invalid email before the server', () => {
    expect(contactProblem([{ email: '' }])?.index).toBe(0);
    expect(contactProblem([{ email: 'priya' }])?.msg).toMatch(/doesn’t look like an email/);
    expect(contactProblem([{ email: '' }, { email: 'a@b' }])?.index).toBe(1);
    expect(contactProblem([{ email: 'a@b.com' }])).toBeNull();
  });
});
