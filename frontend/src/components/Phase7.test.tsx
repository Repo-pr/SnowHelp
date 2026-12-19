import { describe, expect, it, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import { HomeScreen } from './HomeScreen';
import { Walkthrough } from './Walkthrough';
import { EmergencyBar } from './EmergencyBar';
import { Bi } from './Bi';

const noop = () => {};

describe('Home screen', () => {
  it('offers exactly the three paths, stranded last', () => {
    const html = renderToString(<HomeScreen onGo={noop} tripActive={false} sosActive={false} onNumbers={noop} onWalkthrough={noop} onSurvive={noop} slug={null} onPick={noop} />);
    const titles = [...html.matchAll(/class="path-title">(.*?)<\/span>/g)].map((m) => m[1]);
    expect(titles[0]).toBe('Plan my trip');
    expect(titles[1]).toBe('I’m travelling now');
    expect(titles[2]).toContain('I’m stranded');
    expect(html.match(/class="path[ "]/g)).toHaveLength(3);
  });
  it('says when a trip or an SOS is already running', () => {
    const html = renderToString(<HomeScreen onGo={noop} tripActive sosActive onNumbers={noop} onWalkthrough={noop} onSurvive={noop} slug={null} onPick={noop} />);
    expect(html).toContain('Your trip timer is running');
    expect(html).toContain('Your SOS is open');
  });
  it('labels the stranded path in Hindi too, marked as Hindi', () => {
    const html = renderToString(<HomeScreen onGo={noop} tripActive={false} sosActive={false} onNumbers={noop} onWalkthrough={noop} onSurvive={noop} slug={null} onPick={noop} />);
    expect(html).toContain('lang="hi"');
    expect(html).toContain('मुझे मदद चाहिए');
  });
});

describe('Home screen content', () => {
  it('keeps the paths first, then destination, bulletin, checklist and quick links', () => {
    const html = renderToString(<HomeScreen onGo={noop} tripActive={false} sosActive={false} onNumbers={noop} onWalkthrough={noop} onSurvive={noop} slug={null} onPick={noop} />);
    const order = ['class="paths"', 'Your destination', 'Official bulletin', 'Before you go', 'Emergency numbers'].map((t) => html.indexOf(t));
    expect(order.every((n) => n >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(html).toContain('Loading the latest official alerts');
  });
  it('lists the winter checklist with a count', () => {
    const html = renderToString(<HomeScreen onGo={noop} tripActive={false} sosActive={false} onNumbers={noop} onWalkthrough={noop} onSurvive={noop} slug={null} onPick={noop} />);
    expect(html.replace(/<!-- -->/g, '')).toContain('0 of 8');
    expect(html.match(/class="check-row /g)).toHaveLength(8);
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
