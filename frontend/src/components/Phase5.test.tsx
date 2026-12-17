import { describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';
import { CrowdReports } from './CrowdReports';
import { RouteAlerts } from './RouteAlerts';
import { BleScreen } from './BleScreen';
import { NearbyScreen } from './NearbyScreen';

describe('phase 5 screens', () => {
  it('crowd reports are always labelled unverified and apart from the verdict', () => {
    const html = renderToString(<CrowdReports slug="leh" online={false} />);
    expect(html).toContain('Unverified');
    expect(html).toContain('do not change the verdict');
  });
  it('route alerts say which districts on a route have no data', () => {
    const html = renderToString(<RouteAlerts slug="leh" districtName="Leh" online={true} />);
    expect(html).toContain('Srinagar to Leh');
    expect(html).toContain('Email only');
  });
  it('the Bluetooth screen is labelled experimental and says it cannot send messages yet', () => {
    const html = renderToString(<BleScreen onClose={() => {}} />);
    expect(html).toContain('Experimental');
    expect(html).toContain('cannot send messages yet');
  });
  it('phone to phone says one phone must turn on its hotspot', () => {
    const html = renderToString(<NearbyScreen onClose={() => {}} />);
    expect(html).toContain('One phone turns on its hotspot');
    expect(html).toContain('does not call for help');
  });
});
