import type { HelpKind, Nearby } from '../types';
import { lastFix, mapsLink } from '../lib/distress';
import { kmBetween } from '../lib/geo';
import { Bi } from './Bi';
import { MapPin, Phone } from 'lucide-react';

const KIND: Record<HelpKind, { icon: string; en: string; hi: string }> = {
  hospital: { icon: '🏥', en: 'Hospitals', hi: 'अस्पताल' },
  police: { icon: '🚓', en: 'Police', hi: 'पुलिस' },
  fuel: { icon: '⛽', en: 'Fuel', hi: 'पेट्रोल पंप' },
};

const when = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short' });

/**
 * Nearest help for the chosen district, from Amazon Location Places, saved on the phone with
 * the district's status so it still shows with no signal. Distances are from your last GPS fix
 * when SnowHelp has one, otherwise from the district's reference point.
 */
const BRANDS: [RegExp, string][] = [
  [/indian ?oil|iocl/i, 'Indian Oil'], [/bharat petroleum|bpcl/i, 'Bharat Petroleum'], [/hindustan petroleum|hpcl|\bhp\b/i, 'HP'],
  [/reliance|jio-bp|jio bp/i, 'Jio-bp'], [/nayara|essar/i, 'Nayara'], [/shell/i, 'Shell'],
];

/**
 * A company's national number listed for a single station (a toll-free 1800 number, or the same
 * number on several places), labelled e.g. "Indian Oil helpline (national)" rather than as the station's.
 */
export function nationalHelpline(name: string, phone: string, all: { phone: string | null }[]): string | null {
  const digits = phone.replace(/[^\d]/g, '').replace(/^91(?=1800|1860|1906)/, '');
  const shared = all.filter((x) => x.phone && x.phone.replace(/[^\d]/g, '') === phone.replace(/[^\d]/g, '')).length > 1;
  if (!/^(1800|1860|1906)/.test(digits) && !shared) return null;
  const brand = BRANDS.find(([re]) => re.test(name))?.[1];
  return brand ? `${brand} helpline (national)` : 'Company helpline (national)';
}

export function NearbyHelp({ data, district }: { data: Nearby | null | undefined; district: string | null }) {
  if (data === undefined) return null; // older backend
  // Measure from your own last GPS fix only if it is recent and you are actually in this area;
  // otherwise (planning from home, or an old fix) measure from the district's reference point.
  const fix = lastFix();
  const recent = fix && Date.now() - Date.parse(fix.at) < 6 * 3_600_000;
  const near = recent && data?.places.length ? Math.min(...data.places.map((p) => kmBetween(fix, p))) < (data.radius_km ?? 60) * 1.5 : false;
  const from = recent && near ? { lat: fix!.lat, lon: fix!.lon } : null;
  return (
    <section className="card nearby" aria-labelledby="nearby-title">
      <div className="section">
        <h2 id="nearby-title"><Bi en={district ? `Nearest help near ${district}` : 'Nearest help'} hi="सबसे पास मदद" inline /></h2>
        {district && <p className="small muted">For {district}, the district chosen in Plan my trip. Change it there if you are somewhere else.</p>}
        {!district ? (
          <p className="small">Choose your district in Plan my trip and SnowHelp saves the nearest hospitals, police and fuel on this phone.</p>
        ) : data === null ? (
          <p className="small">Not looked up yet for {district}. SnowHelp checks once a week.</p>
        ) : data.places.length === 0 ? (
          <p className="small">Amazon Location found no hospital, police station or fuel within {data.radius_km} km of {data.from}. Call 112.</p>
        ) : (
          (Object.keys(KIND) as HelpKind[]).map((k) => {
            const seen = new Set<string>();
            // one row per place name (a hospital and its emergency room are often listed twice)
            const list = data.places.filter((p) => p.kind === k && !seen.has(p.name.replace(/[-\s]*ER$/i, '').toLowerCase()) && seen.add(p.name.replace(/[-\s]*ER$/i, '').toLowerCase())).slice(0, 3);
            return (
              <div className="help-group" key={k}>
                <h3><span aria-hidden="true">{KIND[k].icon} </span><Bi en={KIND[k].en} hi={KIND[k].hi} inline /></h3>
                {list.length === 0 ? (
                  <p className="small muted">None found within {data.radius_km} km of {data.from}.</p>
                ) : (
                  <ul className="help-list">
                    {list.map((p) => {
                      const km = from ? kmBetween(from, p) : p.distance_km;
                      const national = p.phone ? nationalHelpline(p.name, p.phone, data.places) : null;
                      return (
                        <li key={`${p.name}-${p.lat}`} className="help-row">
                          <div className="help-main">
                            <strong className="help-name">{p.name}</strong>
                            <span className="muted small">{km.toFixed(km < 10 ? 1 : 0)} km {from ? 'from you' : `from ${data.from}`}{!p.phone ? ' · no phone number listed' : ''}</span>
                            {national && <span className="small help-national">{national}: rings the company, not this station</span>}
                          </div>
                          <div className="help-actions">
                            {p.phone && <a className="icon-btn icon-btn-call" href={`tel:${p.phone.replace(/[^\d+]/g, '')}`} aria-label={national ? `Call ${national}` : `Call ${p.name}`}><Phone size={18} aria-hidden="true" /></a>}
                            <a className="icon-btn" href={mapsLink(p.lat, p.lon)} target="_blank" rel="noreferrer" aria-label={`${p.name} on the map`}><MapPin size={18} aria-hidden="true" /></a>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            );
          })
        )}
        {data && (
          <p className="source">
            Source: {data.source}, looked up {when(data.fetched_at)}. Distances are straight-line; by road it is further.
            Places can be closed or listed wrongly, so call first if you can. Amazon Location does not list a phone number for every place; where none is shown, use the map or call 112.
          </p>
        )}
      </div>
    </section>
  );
}
