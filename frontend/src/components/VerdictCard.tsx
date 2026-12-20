import { TONE_ADVICE, TONE_WORD, toneNote, verdictTone } from '../lib/tone';
import type { Road, Status, Verdict } from '../types';
import { ConditionsRow } from './ConditionsRow';

const VERDICT_TEXT: Record<Verdict, { label: string; icon: string; advice: string }> = {
  open: {
    label: 'OPEN',
    icon: '✓',
    advice: 'Roads are reported open. Mountain weather changes fast, so check again just before you leave.',
  },
  caution: {
    label: 'CAUTION',
    icon: '!',
    advice:
      'Travel only if you need to. Carry snow chains, warm clothes, food, water and a full tank. Start early, tell someone your route, and if there is no official road report, ask the local police before you go.',
  },
  closed: {
    label: 'CLOSED',
    icon: '✕',
    advice: 'Do not travel on the closed roads. Wait for them to reopen. Never try to drive past a closure.',
  },
  unknown: {
    label: 'CHECK LOCALLY',
    icon: '?',
    advice:
      'We have no current official road report. Do not assume the road is open. Ask the local police or district control room before you leave.',
  },
};

/** Demo wording stays inside "Show demo scenario"; elsewhere say what is true for every district */
export const NO_ROAD_REPORT = 'No official road report exists for this district. Live traffic data is not an official report: ask the local police before you go.';
export function noDemoWording(text: string): string {
  return text.replace(/Road status is demo data \(hand-entered scenario, not an official report\)\.?/g, NO_ROAD_REPORT);
}

function roadSummary(roads: Road[]): string {
  if (!roads.length) return 'No report';
  const c = roads.filter((r) => r.status === 'closed').length;
  const w = roads.filter((r) => r.status === 'caution').length;
  return [`${roads.length} road${roads.length > 1 ? 's' : ''}`, c && `${c} closed`, w && `${w} take care`].filter(Boolean).join(' · ');
}

const ROAD_LABEL: Record<Road['status'], string> = { open: 'Open', caution: 'Take care', closed: 'Closed' };

const AVALANCHE_ADVICE: Record<number, string> = {
  1: 'Generally safe. Take care on snow-loaded slopes.',
  2: 'Avoid snow-loaded slopes. Stay on valley roads.',
  3: 'Unsafe. Move only on safer valley routes, with extreme care.',
  4: 'Highly unsafe. DGRE advises suspending all movement.',
  5: 'Extremely unsafe. Stay out of avalanche areas.',
};

function time(iso: string): string {
  return new Date(iso).toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });
}

interface Props {
  status: Status;
  savedAt: string;
  offline: boolean;
  onRefresh: () => void;
}

export function VerdictCard({ status: s, savedAt, offline, onRefresh }: Props) {
  const v = VERDICT_TEXT[s.verdict];
  const tone = verdictTone(s.verdict, s.avalanche?.danger_level);
  const demo = s.demo_data || s.roads.some((r) => r.demo_data);

  return (
    <section className="card verdict-card" aria-live="polite">
      <div className={`verdict verdict-${s.verdict} tone-${tone}`}>
        <div className="verdict-top">
          <span className="verdict-icon" aria-hidden="true">
            {tone === 'orange' ? '!' : v.icon}
          </span>
          <span className="verdict-label">{TONE_WORD[tone]}</span>
        </div>
        {toneNote(s.verdict, s.avalanche?.danger_level) && <div className="verdict-alert">{toneNote(s.verdict, s.avalanche?.danger_level)}</div>}
        <div className="verdict-place">
          {s.district}, {s.state}
        </div>
        <div className="verdict-headline">{s.headline}</div>
      </div>
      <ConditionsRow status={s} />

      <div className="glance" role="list" aria-label="At a glance">
        <div className="glance-tile" role="listitem">
          <span className="glance-label">Avalanche</span>
          <span className="glance-value">{s.avalanche ? `Level ${s.avalanche.danger_level}` : '—'}</span>
          <span className="glance-note">{s.avalanche ? s.avalanche.level : 'no bulletin'}</span>
        </div>
        <div className="glance-tile" role="listitem">
          <span className="glance-label">Snow, 24 h</span>
          <span className="glance-value">{s.forecast ? `${s.forecast.snowfall_cm_24h ?? 0} cm` : '—'}</span>
          <span className="glance-note">forecast</span>
        </div>
        <div className="glance-tile" role="listitem">
          <span className="glance-label">Lowest</span>
          <span className="glance-value">{s.forecast?.temp_min_c != null ? `${Math.round(s.forecast.temp_min_c)}°C` : '—'}</span>
          <span className="glance-note">next 24 h</span>
        </div>
        <div className="glance-tile" role="listitem">
          <span className="glance-label">Wind</span>
          <span className="glance-value">{s.forecast?.wind_max_kmh != null ? `${Math.round(s.forecast.wind_max_kmh)}` : '—'}</span>
          <span className="glance-note">km/h max</span>
        </div>
      </div>

      <p className="advice">{TONE_ADVICE[tone]}</p>

      {s.live_roads && s.live_roads.routes.length > 0 && (
        <section className="live-roads" aria-labelledby="h-live-roads">
          <h2 id="h-live-roads">Live road check</h2>
          <ul className="roads">
            {s.live_roads.routes.map((r) => {
              const closed = r.incidents.find((i) => i.type === 'RoadClosure');
              const other = r.incidents.filter((i) => i.type !== 'RoadClosure');
              return (
                <li key={r.name}>
                  <span className={`chip ${!r.found ? 'chip-unknown' : closed ? 'chip-closed' : other.length ? 'chip-caution' : 'chip-live-ok'}`}>
                    {!r.found ? 'No route' : closed ? 'Closure reported' : other.length ? `${other.length} incident${other.length > 1 ? 's' : ''}` : 'No closure reported'}
                  </span>
                  <span className="road-name">
                    {r.name}
                    {(closed ?? other[0])?.description && <span className="muted">: {(closed ?? other[0])!.description}</span>}
                  </span>
                </li>
              );
            })}
          </ul>
          <p className="small muted">
            Live traffic data from Amazon Location Service (HERE), checked {new Date(s.live_roads.fetched_at).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' })} IST, refreshed every hour. Not an official government report: a road with no closure reported may still be blocked by snow.
          </p>
        </section>
      )}

      {demo ? (
        /* Demo roads are hidden unless asked for: they never decide the verdict */
        <details className="section demo-toggle">
          <summary>Show demo scenario</summary>
          <div className="demo-flag">
            <strong>DEMO DATA</strong>: these roads are a hand-entered example, not an official report, so they don't decide the verdict above.
          </div>
          {s.roads.length > 0 && (
            <ul className="roads">
              {s.roads.map((r) => (
                <li key={r.name}>
                  <span className={`chip chip-${r.status}`}>{ROAD_LABEL[r.status]}</span>
                  <span className="road-name">
                    {r.name}
                    {r.reason && <span className="muted">: {r.reason}</span>}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </details>
      ) : (
        <details className="section vsec">
          <summary className="vsec-row"><h2>Roads</h2><span className="vsec-sub">{roadSummary(s.roads)}</span></summary>
          {s.roads.length === 0 ? (
            <p className="muted">No road report available.</p>
          ) : (
            <ul className="roads">
              {s.roads.map((r) => (
                <li key={r.name}>
                  <span className={`chip chip-${r.status}`}>{ROAD_LABEL[r.status]}</span>
                  <span className="road-name">
                    {r.name}
                    {r.reason && <span className="muted">: {r.reason}</span>}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </details>
      )}

      {/* Avalanche */}
      <details className="section vsec">
        <summary className="vsec-row"><h2>Avalanche danger</h2><span className="vsec-sub">{s.avalanche ? `Level ${s.avalanche.danger_level} · ${s.avalanche.level}${s.avalanche.above_m ? ` above ${s.avalanche.above_m} m` : ''}` : 'No current bulletin'}</span></summary>
        {s.avalanche ? (
          <>
            <p>
              <span className={`chip chip-av-${s.avalanche.level}`}>
                Level {s.avalanche.danger_level} · {s.avalanche.level}
              </span>{' '}
              {s.avalanche.above_m ? `above ${s.avalanche.above_m} m` : 'whole district'}
            </p>
            <p className="small">{AVALANCHE_ADVICE[s.avalanche.danger_level]}</p>
            <p className="source">
              {s.avalanche.source} {s.avalanche.bulletin_id}, valid until {time(s.avalanche.valid_until)} ·{' '}
              <a href={s.avalanche.url} target="_blank" rel="noreferrer">
                official source
              </a>
            </p>
          </>
        ) : (
          <p className="muted">No current avalanche bulletin.</p>
        )}
      </details>

      {/* Weather */}
      <details className="section vsec">
        <summary className="vsec-row"><h2>Next 24 hours</h2><span className="vsec-sub">{s.storm_warning ? `Storm check: ${s.storm_warning.level === 'none' ? 'no sharp pressure drop' : s.storm_warning.level}` : s.forecast ? 'Forecast and storm check' : 'Forecast unavailable'}</span></summary>
        {s.forecast ? (
          <>
            <div className="stats">
              <div>
                <span className="stat">{s.forecast.snowfall_cm_24h ?? 0} cm</span>
                <span className="stat-label">snow</span>
              </div>
              {s.forecast.temp_min_c != null && (
                <div>
                  <span className="stat">{Math.round(s.forecast.temp_min_c)}°C</span>
                  <span className="stat-label">lowest</span>
                </div>
              )}
              {s.forecast.wind_max_kmh != null && (
                <div>
                  <span className="stat">{Math.round(s.forecast.wind_max_kmh)} km/h</span>
                  <span className="stat-label">max wind</span>
                </div>
              )}
            </div>
            <p className="source">{s.forecast.source} (model forecast)</p>
          </>
        ) : (
          <p className="muted">Weather forecast unavailable.</p>
        )}
        {s.storm_warning && <StormLine w={s.storm_warning} />}
      </details>

      {/* Coverage */}
      <div className={`coverage ${s.coverage.complete ? 'complete' : ''}`}>
        <strong>{s.coverage.complete ? 'All sources current.' : 'What we don’t know:'}</strong>{' '}
        {!s.coverage.complete && noDemoWording(s.coverage.note)}
      </div>

      <div className="updated">
        <span>
          {offline ? 'Saved' : 'Updated'} {time(offline ? savedAt : s.as_of)}
          {offline && ' (offline)'}
        </span>
        <button className="btn btn-small" onClick={onRefresh}>
          Refresh
        </button>
      </div>
    </section>
  );
}

/** Feature 19: pressure-drop storm warning, shown under the 24-hour weather */
function StormLine({ w }: { w: NonNullable<Status['storm_warning']> }) {
  const icon = { warning: '⛈️', watch: '⚠️', none: '✓', unknown: '❓' }[w.level];
  const when =
    w.at && (w.level === 'warning' || w.level === 'watch')
      ? ` From about ${new Date(w.at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'short', hour: 'numeric', minute: '2-digit' })}.`
      : '';
  return (
    <p className={`storm storm-${w.level}`}>
      <strong>{icon} Storm check (next {w.window_hours} h):</strong> {w.text}
      {when}
      {w.source && <span className="source"> Pressure from {w.source}.</span>}
    </p>
  );
}
