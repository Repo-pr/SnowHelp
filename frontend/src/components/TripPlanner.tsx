import { useEffect, useState } from 'react';
import { fetchDeparture } from '../api';
import type { Departure, Plan } from '../types';

const PLAN_TEXT: Record<Plan, { label: string; css: string }> = {
  ok: { label: 'GOOD TO GO', css: 'open' },
  caution: { label: 'GO WITH CARE', css: 'caution' },
  risky: { label: 'RISKY', css: 'closed' },
  closed: { label: 'DO NOT GO', css: 'closed' },
  unknown: { label: 'CAN’T TELL', css: 'unknown' },
};

const HOURS = [1, 2, 3, 4, 5, 6, 7, 8, 10, 12];

/** Next half hour, as the value a <input type="datetime-local"> wants (local time) */
function nextHalfHour(): string {
  const d = new Date(Date.now() + 30 * 60_000);
  d.setMinutes(d.getMinutes() < 30 ? 30 : 60, 0, 0);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const clock = (iso: string) =>
  new Date(iso).toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata', weekday: 'short', hour: 'numeric', minute: '2-digit',
  });

type State = { s: 'idle' } | { s: 'loading' } | { s: 'done'; d: Departure } | { s: 'error'; msg: string };

export function TripPlanner({ slug, online }: { slug: string; online: boolean }) {
  const [depart, setDepart] = useState(nextHalfHour);
  const [hours, setHours] = useState(4);
  const [st, setSt] = useState<State>({ s: 'idle' });

  useEffect(() => setSt({ s: 'idle' }), [slug]);

  const check = () => {
    if (!depart) return;
    setSt({ s: 'loading' });
    fetchDeparture(slug, new Date(depart).toISOString(), hours)
      .then((d) => setSt({ s: 'done', d }))
      .catch((e: Error) => setSt({ s: 'error', msg: e.message }));
  };

  return (
    <section className="card planner" aria-labelledby="planner-title">
      <div className="section">
        <h2 id="planner-title">Plan my trip</h2>
        <p className="small muted">Will the road still be safe when you get there?</p>
        <div className="planner-inputs">
          <label>
            Leaving at
            <input type="datetime-local" value={depart} onChange={(e) => setDepart(e.target.value)} />
          </label>
          <label>
            Drive takes
            <select value={hours} onChange={(e) => setHours(Number(e.target.value))}>
              {HOURS.map((h) => (
                <option key={h} value={h}>
                  {h} {h === 1 ? 'hour' : 'hours'}
                </option>
              ))}
            </select>
          </label>
        </div>
        <button className="btn btn-wide" onClick={check} disabled={!online || st.s === 'loading'}>
          {st.s === 'loading' ? 'Checking…' : 'Check my trip'}
        </button>
        {!online && <p className="small muted">Trip planning needs signal. Check before you set off.</p>}
        {st.s === 'error' && <p className="error-text small" role="alert">{st.msg}</p>}
      </div>

      {st.s === 'done' && (
        <div aria-live="polite">
          <div className={`plan-result verdict-${PLAN_TEXT[st.d.plan].css}`}>
            <div className="plan-label">{PLAN_TEXT[st.d.plan].label}</div>
            <div className="plan-summary">{st.d.summary}</div>
            <div className="plan-times">
              Leave {clock(st.d.depart)} → arrive {clock(st.d.arrive)}
            </div>
          </div>
          {st.d.reasons.length > 0 && (
            <ul className="reasons">
              {st.d.reasons.map((r) => (
                <li key={r.kind}>{r.text}</li>
              ))}
            </ul>
          )}
          <p className="source plan-note">
            {st.d.demo_data && <strong>Road status is DEMO DATA. </strong>}
            {st.d.note} Sunset is calculated; valleys get dark earlier.
          </p>
        </div>
      )}
    </section>
  );
}
