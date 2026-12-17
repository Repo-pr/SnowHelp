import { useEffect, useState } from 'react';
import { CoTimer } from './CoTimer';
import { ENGINE_MIN_PER_HOUR, ENGINE_OPTIONS, GAUGE_OPTIONS, formatHours, fuelRuntime, type EngineClass } from '../lib/fuel';
import { GUIDE, SURVIVAL_CHECKED_ON, SURVIVAL_SOURCES } from '../lib/survival';

/**
 * "Survive" tab: the third layer of SnowHelp, for while you wait for help.
 * Everything here is part of the app itself, so it works with no signal.
 */
export function SurvivalScreen() {
  return (
    <section className="card">
      <div className="section">
        <h2>While you wait for help</h2>
        <p className="small">
          Tools for the two dangers of waiting in a stuck car: <strong>carbon monoxide</strong> from the engine, and the{' '}
          <strong>cold</strong>. They work with no signal. <strong>If you can call 112, call 112 first.</strong>
        </p>
      </div>
      <CoTimer />
      <FuelCalculator />
      <SurvivalGuide />
      <div className="section">
        <p className="source">
          SnowHelp is not an emergency service and not medical advice. In an emergency call 112.
        </p>
      </div>
    </section>
  );
}

// ---------------- Feature 16: fuel runtime ----------------

interface FuelPrefs {
  engine: EngineClass;
  customLph: string;
  mode: 'gauge' | 'litres';
  tank: string;
  gauge: number;
  litres: string;
  keep: string;
}
const FUEL_KEY = 'snowhelp:fuel';
const DEFAULT_FUEL: FuelPrefs = { engine: 'petrol_small', customLph: '', mode: 'gauge', tank: '35', gauge: 0.25, litres: '', keep: '5' };

function loadFuel(): FuelPrefs {
  try {
    return { ...DEFAULT_FUEL, ...(JSON.parse(localStorage.getItem(FUEL_KEY) ?? '{}') as Partial<FuelPrefs>) };
  } catch {
    return DEFAULT_FUEL;
  }
}

function FuelCalculator() {
  const [p, setP] = useState<FuelPrefs>(loadFuel);
  useEffect(() => localStorage.setItem(FUEL_KEY, JSON.stringify(p)), [p]);
  const set = (k: Partial<FuelPrefs>) => setP((x) => ({ ...x, ...k }));

  const opt = ENGINE_OPTIONS.find((o) => o.id === p.engine) ?? ENGINE_OPTIONS[0];
  const lph = opt.litresPerHour ?? Number(p.customLph);
  const fuelLitres = p.mode === 'gauge' ? Number(p.tank) * p.gauge : Number(p.litres);
  const filled = p.mode === 'gauge' ? p.tank.trim() !== '' : p.litres.trim() !== '';
  const r = filled && (opt.litresPerHour !== null || p.customLph.trim() !== '')
    ? fuelRuntime({ fuelLitres, keepLitres: Number(p.keep || 0), litresPerHour: lph })
    : null;

  return (
    <div className="section">
      <h2>How long will my fuel keep us warm?</h2>
      <div className="form">
        <label>
          Your car
          <select value={p.engine} onChange={(e) => set({ engine: e.target.value as EngineClass })}>
            {ENGINE_OPTIONS.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
          </select>
        </label>
        {p.engine === 'custom' && (
          <label>
            Idling fuel use (litres per hour, with the heater on)
            <input inputMode="decimal" value={p.customLph} onChange={(e) => set({ customLph: e.target.value })} placeholder="e.g. 1.2" />
          </label>
        )}

        <div className="seg">
          <button className={p.mode === 'gauge' ? 'on' : ''} onClick={() => set({ mode: 'gauge' })}>From the fuel gauge</button>
          <button className={p.mode === 'litres' ? 'on' : ''} onClick={() => set({ mode: 'litres' })}>I know the litres</button>
        </div>
        {p.mode === 'gauge' ? (
          <div className="two">
            <label>
              Tank size (litres)
              <input inputMode="decimal" value={p.tank} onChange={(e) => set({ tank: e.target.value })} />
            </label>
            <label>
              Gauge shows
              <select value={p.gauge} onChange={(e) => set({ gauge: Number(e.target.value) })}>
                {GAUGE_OPTIONS.map(([t, v]) => <option key={t} value={v}>{t}</option>)}
              </select>
            </label>
          </div>
        ) : (
          <label>
            Fuel left (litres)
            <input inputMode="decimal" value={p.litres} onChange={(e) => set({ litres: e.target.value })} placeholder="e.g. 12" />
          </label>
        )}
        <label>
          Keep back to drive out when the road opens (litres)
          <input inputMode="decimal" value={p.keep} onChange={(e) => set({ keep: e.target.value })} />
        </label>
      </div>

      {r && !r.ok && <p className="error-text small">{r.error}</p>}
      {r && r.ok && (
        <div className="fuel-result">
          <div className="plan-label">ESTIMATE</div>
          <div className="co-big">Heat for about {formatHours(r.waitHours)}</div>
          <p className="small">
            {Math.round(r.usableLitres * 10) / 10} litres to use = about <strong>{formatHours(r.engineHours)} of engine time</strong>.
            Run it only about {ENGINE_MIN_PER_HOUR} minutes each hour (official advice), and that covers about{' '}
            <strong>{formatHours(r.waitHours)}</strong> of waiting.
          </p>
          {r.engineHours === 0 && <p className="small"><strong>No fuel to spare for heat.</strong> Rely on layers, blankets and staying close together.</p>}
        </div>
      )}

      <p className="source">
        Rough estimate. {opt.litresPerHour !== null && <>Uses {opt.litresPerHour} L/h ({opt.basis}). </>}
        Figures are from US Department of Energy (Argonne National Laboratory) tests of cars idling with accessories on; a cold,
        old or larger engine can use more. Sources:{' '}
        <a href="https://www.anl.gov/sites/www/files/2018-02/idling_worksheet.pdf" target="_blank" rel="noreferrer">Argonne idling worksheet</a>,{' '}
        <a href="https://www.weather.gov/safety/winter-during" target="_blank" rel="noreferrer">US National Weather Service</a>.
        Clear the exhaust pipe before every run.
      </p>
    </div>
  );
}

// ---------------- Feature 11: survival guide ----------------

function SurvivalGuide() {
  return (
    <div className="section">
      <h2>Survival guide</h2>
      <p className="small">Tap a topic. Works offline.</p>
      {GUIDE.map((t) => (
        <details className="guide" key={t.id}>
          <summary>
            <span className="guide-title">{t.title}</span>
            <span className="guide-gist">{t.gist}</span>
          </summary>
          {t.blocks.map((b) => (
            <div key={b.heading} className="guide-block">
              <h3>{b.heading}</h3>
              <ul>
                {b.lines.map((l) => (
                  <li key={l.text}>
                    {l.text}
                    <span className="guide-src">
                      {' '}
                      {l.ours ? 'SnowHelp advice, based on ' : ''}
                      {l.src.map((id, i) => (
                        <span key={id}>
                          {i > 0 && ', '}
                          <a href={SURVIVAL_SOURCES[id].url} target="_blank" rel="noreferrer">{shortName(id)}</a>
                        </span>
                      ))}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </details>
      ))}
      <p className="source">
        Taken from official sources, checked {SURVIVAL_CHECKED_ON}:{' '}
        {Object.values(SURVIVAL_SOURCES).map((s, i) => (
          <span key={s.id}>
            {i > 0 && ' · '}
            <a href={s.url} target="_blank" rel="noreferrer">{s.name}</a>
          </span>
        ))}
        .
      </p>
    </div>
  );
}

const shortName = (id: string) =>
  ({ nws: 'NWS', cdcStorm: 'CDC', cdcCo: 'CDC', niosh: 'CDC NIOSH', cdcCold: 'CDC', ndma: 'NDMA' })[id] ?? id;
