import { lastDistrict, savedStatus } from '../api';
import { useEffect, useState } from 'react';
import { RISK_BANDS, bandByLevel, coldRisk } from '../lib/windchill';

const KEY = 'snowhelp:cold';
interface Prefs { temp: string; wind: string; wet: boolean; minutes: string }
const DEFAULTS: Prefs = { temp: '-10', wind: '20', wet: false, minutes: '30' };
const load = (): Prefs => {
  try { return { ...DEFAULTS, ...(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Prefs>) }; } catch { return DEFAULTS; }
};

/** Feature 18: hypothermia and frostbite risk from temperature, wind, wetness and time outside. */
export function ColdRisk() {
  const [p, setP] = useState<Prefs>(load);
  const [fill, setFill] = useState<{ s: 'idle' | 'busy' | 'done' | 'error'; msg?: string }>({ s: 'idle' });
  useEffect(() => localStorage.setItem(KEY, JSON.stringify(p)), [p]);
  const set = (k: Partial<Prefs>) => setP((x) => ({ ...x, ...k }));

  const filled = p.temp.trim() !== '' && p.wind.trim() !== '' && p.minutes.trim() !== '';
  const r = filled ? coldRisk({ tempC: Number(p.temp), windKmh: Number(p.wind), wet: p.wet, exposureMin: Number(p.minutes) }) : null;

  // Optional: fill in the current temperature and wind for where the phone is, from Open-Meteo
  const autofill = () => {
    if (!navigator.onLine) return setFill({ s: 'error', msg: 'No signal. Enter the numbers yourself, or read them off a thermometer.' });
    if (!navigator.geolocation) return setFill({ s: 'error', msg: 'This phone cannot share its location.' });
    setFill({ s: 'busy' });
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const q = new URLSearchParams({
            latitude: pos.coords.latitude.toFixed(3),
            longitude: pos.coords.longitude.toFixed(3),
            current: 'temperature_2m,wind_speed_10m',
            wind_speed_unit: 'kmh',
          });
          const res = await fetch(`https://api.open-meteo.com/v1/forecast?${q}`, { signal: AbortSignal.timeout(10_000) });
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const j = (await res.json()) as { current?: { temperature_2m?: number; wind_speed_10m?: number; time?: string } };
          const t = j.current?.temperature_2m;
          const w = j.current?.wind_speed_10m;
          if (typeof t !== 'number' || typeof w !== 'number') throw new Error('no current weather in the reply');
          set({ temp: String(Math.round(t)), wind: String(Math.round(w)) });
          setFill({ s: 'done', msg: `Filled from Open-Meteo for your location (model estimate, ${j.current?.time ?? 'now'} local time). Real wind in a gap or on a pass can be stronger.` });
        } catch (e) {
          setFill({ s: 'error', msg: `Couldn't get the weather (${(e as Error).message}). Enter the numbers yourself.` });
        }
      },
      () => {
        // Location refused: fall back to the chosen district's saved forecast, if any
        const slug = lastDistrict();
        const st = slug ? savedStatus(slug)?.status : null;
        const t = st?.forecast?.temp_min_c;
        const w = st?.forecast?.wind_max_kmh;
        if (st && typeof t === 'number' && typeof w === 'number') {
          set({ temp: String(Math.round(t)), wind: String(Math.round(w)) });
          setFill({ s: 'done', msg: `Location not allowed, so these are the lowest temperature and strongest wind forecast for ${st.district} in the next 24 hours. Change them if you know better.` });
        } else setFill({ s: 'error', msg: 'Location not allowed. Enter the numbers yourself.' });
      },
      { enableHighAccuracy: false, timeout: 15_000, maximumAge: 10 * 60_000 },
    );
  };

  const shown = r && r.ok ? bandByLevel(r.level) : null;
  return (
    <div className="section" id="cold">
      <h2>Cold risk: frostbite and hypothermia</h2>
      <div className="form">
        <div className="two">
          <label>
            Air temperature (°C)
            <input inputMode="decimal" value={p.temp} onChange={(e) => set({ temp: e.target.value })} />
          </label>
          <label>
            Wind (km/h)
            <input inputMode="decimal" value={p.wind} onChange={(e) => set({ wind: e.target.value })} />
          </label>
        </div>
        <div className="two">
          <label>
            Time outside (minutes)
            <input inputMode="numeric" value={p.minutes} onChange={(e) => set({ minutes: e.target.value })} />
          </label>
          <label className="check">
            <input type="checkbox" checked={p.wet} onChange={(e) => set({ wet: e.target.checked })} /> Wet skin or clothes
          </label>
        </div>
        <button className="btn btn-small btn-ghost" onClick={autofill} disabled={fill.s === 'busy'}>
          {fill.s === 'busy' ? 'Getting the weather…' : 'Fill in the weather here (needs signal)'}
        </button>
        {fill.msg && <p className={fill.s === 'error' ? 'error-text small' : 'source'}>{fill.msg}</p>}
      </div>

      {r && !r.ok && <p className="error-text small">{r.error}</p>}
      {r && r.ok && shown && (
        <div className={`cold-result cold-${r.level}`}>
          <div className="plan-label">FEELS LIKE {Math.round(r.windChill)}°C · RISK: {shown.label.toUpperCase()}</div>
          {r.frostbiteWithinMin !== null ? (
            <div className="co-big">
              {r.frostbiteLikely ? 'Frostbite is likely in that time' : `Exposed skin can freeze in ${r.frostbiteWithinMin === 0 ? 'under 2' : r.frostbiteWithinMin} min`}
            </div>
          ) : (
            <div className="co-big">Frostbite unlikely in short exposure</div>
          )}
          <p className="small">{shown.risk}</p>
          <p className="small"><strong>Do this:</strong> {shown.action}</p>
          {r.raisedBecause.length > 0 && (
            <p className="small">Risk raised one level by SnowHelp because {r.raisedBecause.join(' and ')}.</p>
          )}
        </div>
      )}

      <details className="guide">
        <summary><span className="guide-title">How this is worked out</span></summary>
        <div className="guide-block">
          <p className="small">
            Wind chill uses the 2001 formula of the US National Weather Service and Environment Canada:
            WCT(°F) = 35.74 + 0.6215T − 35.75V<sup>0.16</sup> + 0.4275TV<sup>0.16</sup> (T in °F, V in mph at 10 m),
            converted to °C and km/h. Below about 6 km/h of wind it equals the air temperature.
          </p>
          <ul className="small">
            {RISK_BANDS.map((b) => (
              <li key={b.level}>
                <strong>{b.label}</strong>: {b.from === Infinity ? 'above −10' : `${b.from} or colder`}
                {b.frostbiteMin ? `, frostbite in ${b.frostbiteMin[0] === 0 ? 'under 2' : `${b.frostbiteMin[0]}–${b.frostbiteMin[1]}`} min` : ''}
              </li>
            ))}
          </ul>
          <p className="source">
            Sources: <a href="https://www.weather.gov/gjt/windchill" target="_blank" rel="noreferrer">NWS wind chill</a>,{' '}
            <a href="https://www.canada.ca/en/services/environment/weather/severeweather/wind-chill-index.html" target="_blank" rel="noreferrer">
              Environment Canada wind chill hazards
            </a>. Raising the risk for wet clothes or wind over 50 km/h is SnowHelp’s own rule, from Environment Canada’s notes
            that wet skin cools faster and that frostbite comes sooner in strong wind.
          </p>
        </div>
      </details>
    </div>
  );
}
