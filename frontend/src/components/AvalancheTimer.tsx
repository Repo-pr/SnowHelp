import { useEffect, useState } from 'react';
import { AVALANCHE_SOURCES, PHASES, RESCUE_STEPS, elapsed, phaseAt } from '../lib/avalanche';

const KEY = 'snowhelp:avalanche-start';
const loadStart = () => {
  const v = Number(localStorage.getItem(KEY));
  return Number.isFinite(v) && v > 0 ? v : null;
};

/** Feature 13: avalanche golden-hour countdown and companion-rescue checklist. Educational only. */
export function AvalancheTimer() {
  const [start, setStart] = useState<number | null>(loadStart);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (start === null) return;
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [start]);

  const begin = () => {
    const t = Date.now();
    localStorage.setItem(KEY, String(t));
    setStart(t);
    setNow(t);
  };
  const stop = () => {
    if (!confirm('Stop the avalanche timer?')) return;
    localStorage.removeItem(KEY);
    setStart(null);
  };

  const mins = start === null ? 0 : (now - start) / 60_000;
  const ph = phaseAt(mins);
  return (
    <div className="section" id="avalanche">
      <h2>Someone buried by an avalanche</h2>
      <p className="small">
        <strong>Call 112.</strong> This timer and checklist are for learning and as a reminder. They do not replace avalanche
        training or professional rescue.
      </p>
      {start === null ? (
        <button className="btn btn-sos" onClick={begin}>Start timer: someone is buried</button>
      ) : (
        <div className={`aval-box aval-${ph.phase}`} role="timer" aria-live="polite">
          <div className="plan-label">BURIED FOR</div>
          <div className="co-big">{elapsed(now - start)}</div>
          <p><strong>{ph.title}.</strong> {ph.text}</p>
          <button className="btn btn-small btn-ghost" onClick={stop}>Stop the timer</button>
        </div>
      )}

      <h3>Companion rescue</h3>
      <ol className="small aval-steps">
        {RESCUE_STEPS.map((s) => <li key={s.text}>{s.text}</li>)}
      </ol>

      <details className="guide">
        <summary><span className="guide-title">Why time matters</span></summary>
        <div className="guide-block">
          <ul className="small">
            {PHASES.map((p) => (
              <li key={p.phase}><strong>{p.endsAt === null ? 'After 35 min' : `Up to ${p.endsAt} min`}:</strong> {p.text}</li>
            ))}
          </ul>
        </div>
      </details>
      <p className="source">
        Sources: <a href={AVALANCHE_SOURCES.curve} target="_blank" rel="noreferrer">Haegeli et al., CMAJ 2011</a> (survival curve),{' '}
        <a href={AVALANCHE_SOURCES.sac} target="_blank" rel="noreferrer">Sierra Avalanche Center</a> and{' '}
        <a href={AVALANCHE_SOURCES.kat} target="_blank" rel="noreferrer">Swiss KAT avalanche accident card</a> (rescue steps).
      </p>
    </div>
  );
}
