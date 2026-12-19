import { useEffect, useRef, useState } from 'react';
import { fetchDeparture } from '../api';
import type { Confidence, Departure, Slot, Verdict } from '../types';

const VERDICT_LABEL: Record<Verdict, string> = {
  open: 'LIKELY OPEN',
  caution: 'RISKY',
  closed: 'LIKELY CLOSED',
  unknown: 'CAN’T TELL',
};
const CONF_LABEL: Record<Confidence, string> = { high: 'High confidence', medium: 'Medium confidence', low: 'Low confidence' };
const DURATIONS = [60, 90, 120, 180, 240, 300, 360, 480, 600, 720];
const SEV_ICON = { danger: '⛔', caution: '⚠️', missing: '❓', info: 'ℹ️' } as const;

const clock = (iso: string, withDay = true) =>
  new Date(iso).toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    ...(withDay ? { weekday: 'short' } : {}),
    hour: 'numeric',
    minute: '2-digit',
  });
const dur = (m: number) => (m < 60 ? `${m} min` : `${m / 60} ${m === 60 ? 'hour' : 'hours'}`);

type State = { s: 'loading' } | { s: 'done'; d: Departure } | { s: 'error'; msg: string };

export function TripPlanner({ slug, online }: { slug: string; online: boolean }) {
  const [duration, setDuration] = useState(240);
  const [timeline, setTimeline] = useState<Slot[]>([]);
  const [idx, setIdx] = useState(0);
  const [st, setSt] = useState<State>({ s: 'loading' });
  const timer = useRef<number>(undefined);
  const req = useRef(0);

  const load = (startIso: string | null, d: number) => {
    const n = ++req.current;
    setSt({ s: 'loading' });
    const step = 30 * 60_000;
    const first = new Date(Math.ceil(Date.now() / step) * step).toISOString(); // the timeline's first slot
    fetchDeparture(slug, startIso ?? first, d)
      .then((res) => {
        if (n !== req.current) return; // a newer request is on its way
        setTimeline(res.timeline);
        setSt({ s: 'done', d: res });
        if (!startIso) {
          const i = res.timeline.findIndex((x) => x.start === res.start);
          setIdx(Math.max(0, i));
          if (i < 0 && res.timeline[0]) load(res.timeline[0].start, d); // clock edge: ask again for slot 0
        }
      })
      .catch((e: Error) => n === req.current && setSt({ s: 'error', msg: e.message }));
  };

  // New district or drive time: reload from "now" (first slot = next half hour)
  useEffect(() => {
    if (online) load(null, duration);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug, duration, online]);

  const pick = (i: number) => {
    setIdx(i);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => load(timeline[i].start, duration), 300);
  };

  const slot = timeline[idx];
  const d = st.s === 'done' ? st.d : null;
  // While dragging, show the slot from the timeline; once loaded, the full answer for that time
  const shown = d && slot && d.start === slot.start ? d : null;
  const jump = (iso: string | null) => {
    if (!iso) return;
    const i = timeline.findIndex((x) => Date.parse(x.start) >= Date.parse(iso));
    if (i >= 0) pick(i);
  };

  return (
    <section className="card planner" aria-labelledby="planner-title">
      <div className="section">
        <h2 id="planner-title">When should I leave?</h2>
        <p className="small muted">Will the road still be open when you get there? Slide to choose when you leave.</p>
        <label className="duration">
          Drive takes
          <select value={duration} onChange={(e) => setDuration(Number(e.target.value))}>
            {DURATIONS.map((m) => (
              <option key={m} value={m}>
                {dur(m)}
              </option>
            ))}
          </select>
        </label>
      </div>

      {!online && <p className="section small muted">Trip planning needs signal. Check before you set off.</p>}
      {st.s === 'error' && (
        <p className="section error-text small" role="alert">
          {st.msg}
        </p>
      )}

      {timeline.length > 0 && online && (
        <div className="section">
          {/* The day at a glance: each block = leaving at that half hour */}
          <div className="strip" aria-hidden="true">
            {timeline.map((x, i) => (
              <button
                key={x.start}
                className={`strip-cell v-${x.verdict} ${i === idx ? 'sel' : ''}`}
                title={`${clock(x.start)}: ${VERDICT_LABEL[x.verdict]}`}
                onClick={() => pick(i)}
                tabIndex={-1}
              />
            ))}
          </div>
          <input
            className="slider"
            type="range"
            min={0}
            max={timeline.length - 1}
            value={idx}
            onChange={(e) => pick(Number(e.target.value))}
            aria-label="Departure time"
            aria-valuetext={slot ? `Leave ${clock(slot.start)}: ${VERDICT_LABEL[slot.verdict]}` : undefined}
          />
          <div className="strip-scale small muted">
            <span>{clock(timeline[0].start)}</span>
            <span>{clock(timeline[Math.floor(timeline.length / 2)].start)}</span>
            <span>{clock(timeline[timeline.length - 1].start)}</span>
          </div>
          <div className="legend small">
            <span className="v-open">Likely open</span>
            <span className="v-caution">Risky</span>
            <span className="v-closed">Likely closed</span>
            <span className="v-unknown">Can’t tell</span>
          </div>
        </div>
      )}

      {slot && online && (
        <div aria-live="polite">
          <div className={`plan-result verdict-${slot.verdict}`}>
            <div className="plan-label">{VERDICT_LABEL[slot.verdict]}</div>
            <div className="plan-times">
              Leave {clock(slot.start)} → arrive {clock(slot.arrive)} · {CONF_LABEL[slot.confidence]}
            </div>
            <div className="plan-summary">{shown ? shown.summary : slot.summary}</div>
            {shown?.wait_until && (
              <button className="btn btn-light" onClick={() => jump(shown.wait_until)}>
                Jump to {clock(shown.wait_until)}
              </button>
            )}
          </div>
          {shown ? (
            <>
              <ul className="reasons">
                {shown.reasons.map((r, i) => (
                  <li key={i} className={`sev-${r.severity}`}>
                    <span aria-hidden="true">{SEV_ICON[r.severity]}</span> {r.text}
                  </li>
                ))}
                {shown.reasons.length === 0 && <li>No warnings for this trip from the data we have.</li>}
              </ul>
              <p className="source plan-note">
                {shown.demo_data && <strong>Road status is DEMO DATA. </strong>}
                {shown.note} Rules: see “How SnowHelp decides” in our docs.
              </p>
            </>
          ) : (
            <p className="plan-note small muted">{st.s === 'loading' ? 'Loading the reasons…' : ''}</p>
          )}
        </div>
      )}
    </section>
  );
}
