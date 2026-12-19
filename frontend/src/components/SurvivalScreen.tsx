import { useEffect, useState } from 'react';
import { SpeakButton } from './SpeakButton';
import { saveForOffline, speakUrl } from '../lib/voice';
import { AvalancheTimer } from './AvalancheTimer';
import { CoTimer } from './CoTimer';
import { ColdRisk } from './ColdRisk';
import { OfflineReady } from './OfflineReady';
import { ENGINE_MIN_PER_HOUR, ENGINE_OPTIONS, GAUGE_OPTIONS, SAFETY_MARGIN, formatHours, fuelRuntime, type EngineClass } from '../lib/fuel';
import { GUIDE, GUIDE_UI, SURVIVAL_CHECKED_ON, SURVIVAL_SOURCES, type GuideLang } from '../lib/survival';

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
        <OfflineReady />
        <nav className="row-links jump" aria-label="Tools on this page">
          <a href="#co-alarm">CO safety timer</a>
          <a href="#fuel">Fuel</a>
          <a href="#cold">Cold risk</a>
          <a href="#avalanche">Avalanche</a>
          <a href="#guide">Guide · हिंदी</a>
        </nav>
      </div>
      <div id="co-alarm"><CoTimer /></div>
      <FuelCalculator />
      <ColdRisk />
      <AvalancheTimer />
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
  const ownRate = p.customLph.trim() !== '';
  const lph = ownRate ? Number(p.customLph) : (opt.litresPerHour ?? Number.NaN);
  const fuelLitres = p.mode === 'gauge' ? Number(p.tank) * p.gauge : Number(p.litres);
  const filled = p.mode === 'gauge' ? p.tank.trim() !== '' : p.litres.trim() !== '';
  const r = filled && (opt.litresPerHour !== null || ownRate)
    ? fuelRuntime({ fuelLitres, keepLitres: Number(p.keep || 0), litresPerHour: lph })
    : null;

  return (
    <div className="section" id="fuel">
      <h2>How long will my fuel keep us warm?</h2>
      <div className="form">
        <label>
          Your car
          <select value={p.engine} onChange={(e) => set({ engine: e.target.value as EngineClass })}>
            {ENGINE_OPTIONS.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
          </select>
        </label>
        <label>
          Idling fuel use, litres per hour with the heater on{opt.litresPerHour !== null ? ` (default ${opt.litresPerHour})` : ''}
          <input
            inputMode="decimal"
            value={p.customLph}
            onChange={(e) => set({ customLph: e.target.value })}
            placeholder={opt.litresPerHour !== null ? `${opt.litresPerHour} (leave empty to use this)` : 'e.g. 1.2'}
          />
        </label>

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
          {r.engineHours > 0 && (
            <p className="small">
              <strong>Plan:</strong> run the engine {ENGINE_MIN_PER_HOUR} minutes, then off for {60 - ENGINE_MIN_PER_HOUR} minutes.
              Repeat each hour. The CO safety timer above keeps time for you.
            </p>
          )}
          {r.engineHours === 0 && <p className="small"><strong>No fuel to spare for heat.</strong> Rely on layers, blankets and staying close together.</p>}
        </div>
      )}

      <p className="small"><strong>What this assumes:</strong></p>
      <ul className="source">
        <li>Idling uses {ownRate ? `${p.customLph} L/h, the figure you entered` : opt.litresPerHour !== null ? `${opt.litresPerHour} L/h (${opt.basis})` : 'the figure you enter'}.</li>
        <li>To stay on the safe side, SnowHelp adds {Math.round((SAFETY_MARGIN - 1) * 100)}% to that, for a cold engine, the heater fan or an older car. Your real time may be longer.</li>
        <li>The engine runs {ENGINE_MIN_PER_HOUR} minutes in each hour, as the US National Weather Service and CDC advise.</li>
        <li>The gauge reading is rough. Near E, the real amount can be less than it shows.</li>
      </ul>
      <p className="source">
        Rough estimate. Idling figures are from US Department of Energy (Argonne National Laboratory) tests of cars idling with
        accessories on. Sources:{' '}
        <a href="https://www.anl.gov/sites/www/files/2018-02/idling_worksheet.pdf" target="_blank" rel="noreferrer">Argonne idling worksheet</a>,{' '}
        <a href="https://www.weather.gov/safety/winter-during" target="_blank" rel="noreferrer">US National Weather Service</a>.
        Clear the exhaust pipe before every run.
      </p>
    </div>
  );
}

// ---------------- Feature 11: survival guide ----------------

const LANG_KEY = 'snowhelp:guide-lang';

function SurvivalGuide() {
  const [lang, setLang] = useState<GuideLang>(() => (localStorage.getItem(LANG_KEY) === 'hi' ? 'hi' : 'en'));
  useEffect(() => localStorage.setItem(LANG_KEY, lang), [lang]);
  const ui = GUIDE_UI[lang];
  const hi = lang === 'hi';
  return (
    <div className="section" id="guide" lang={lang}>
      <h2>{ui.title}</h2>
      <div className="seg" role="group" aria-label="Language">
        <button className={!hi ? 'on' : ''} onClick={() => setLang('en')} lang="en">English</button>
        <button className={hi ? 'on' : ''} onClick={() => setLang('hi')} lang="hi">हिंदी</button>
      </div>
      <p className="small"><strong>{ui.general}</strong> {ui.tap}</p>
      <SaveVoice lang={lang} />
      {GUIDE.map((t) => (
        <details className="guide" key={t.id}>
          <summary>
            <span className="guide-title">{hi ? t.titleHi : t.title}</span>
            <span className="guide-gist">{hi ? t.gistHi : t.gist}</span>
          </summary>
          <SpeakButton url={speakUrl({ what: 'guide', id: t.id, lang })} label={hi ? 'सुनें' : 'Listen'} lang={lang} />
          {t.blocks.map((b) => (
            <div key={b.heading} className="guide-block">
              <h3>{hi ? b.headingHi : b.heading}</h3>
              <ul>
                {b.lines.map((l) => (
                  <li key={l.text}>
                    {hi ? l.hi : l.text}
                    <span className="guide-src">
                      {' '}
                      {l.ours ? ui.ours : ''}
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

/** Download the spoken guide (Amazon Polly) once, so it plays with no signal */
function SaveVoice({ lang }: { lang: 'en' | 'hi' }) {
  const [state, setState] = useState<'idle' | 'saving' | string>('idle');
  const hi = lang === 'hi';
  return (
    <p className="small">
      <button
        className="btn btn-small btn-ghost"
        disabled={state === 'saving' || !navigator.onLine}
        onClick={async () => {
          setState('saving');
          const n = await saveForOffline(GUIDE.map((t) => t.id), lang);
          setState(hi ? `${GUIDE.length} में से ${n} आवाज़ें सेव हुईं` : `Saved ${n} of ${GUIDE.length} spoken topics on this phone`);
        }}
      >
        {state === 'saving' ? '⏳…' : hi ? '🔊 आवाज़ ऑफ़लाइन के लिए सेव करें' : '🔊 Save the spoken guide for offline'}
      </button>{' '}
      {state !== 'idle' && state !== 'saving' && <span>{state}</span>}
    </p>
  );
}
