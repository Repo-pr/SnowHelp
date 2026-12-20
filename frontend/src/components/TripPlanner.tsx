import { NO_ROAD_REPORT } from './VerdictCard';
import { istToday, sunTimes } from '../lib/sun';
import { useEffect, useRef, useState } from 'react';
import { fetchDeparture, fetchDriveTime, type DriveTime } from '../api';
import { loadStart, StartPoint, type Start } from './StartPoint';
import type { Confidence, Departure, Slot, Verdict } from '../types';

const VERDICT_LABEL: Record<Verdict, string> = {
  open: 'LIKELY OPEN',
  caution: 'RISKY',
  closed: 'DO NOT GO',
  unknown: 'CHECK LOCALLY',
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
/** 5 h 40 min */
export const hm = (m: number) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`);

const RANK: Record<Verdict, number> = { open: 0, caution: 1, unknown: 2, closed: 3 };
const CRANK: Record<Confidence, number> = { high: 0, medium: 1, low: 2 };

/**
 * The preferred time to leave: the earliest run of departure slots with the best verdict on arrival,
 * and among those the best confidence (the planner already lowers confidence for driving in the dark).
 */
/** Leaves after sunrise and arrives before sunset (calculated for the district's forecast point). */
/** Older backends word the no-road-report and bulletin reasons differently: show the current wording */
function reasonText(r: { kind: string; text: string }): string {
  if (r.kind === 'demo_data') return NO_ROAD_REPORT;
  return r.text
    .replace(/holds[.:] DGRE (issues a new bulletin around 5 PM each day; check again|usually issues a new bulletin each day; until one arrives we assume the last level holds)\./, 'holds. DGRE usually issues a new bulletin around 5:30 PM each day.')
    .replace(/before you arrive\. (A new one is issued around then; check again|Until a new one arrives we assume the same level holds; check again|DGRE usually issues a new bulletin each day; until one arrives we assume the last level holds)\./, 'before you arrive. DGRE usually issues a new bulletin around 5:30 PM each day.');
}

/** True when this departure time is between sunset and sunrise at the district (for shading the timeline) */
export function isNight(startIso: string, point: { lat: number; lon: number }): boolean {
  const st = sunTimes(istToday(new Date(startIso)), point.lat, point.lon);
  if (!st) return false;
  const t = Date.parse(startIso);
  return t < st.sunrise.getTime() || t >= st.sunset.getTime();
}

/** Hatched on the timeline: any part of the drive between sunset and sunrise (server flag, or worked out here) */
export function slotDark(x: Slot, point?: { lat: number; lon: number } | null): boolean {
  if (x.dark !== undefined) return x.dark;
  return point ? !inDaylight(x, point) : false;
}

export function inDaylight(x: Slot, point: { lat: number; lon: number }): boolean {
  const a = sunTimes(istToday(new Date(x.start)), point.lat, point.lon);
  const b = sunTimes(istToday(new Date(x.arrive)), point.lat, point.lon);
  return !!a && !!b && Date.parse(x.start) >= a.sunrise.getTime() && Date.parse(x.arrive) <= b.sunset.getTime();
}

/**
 * The best stretch to leave, at most 3 hours long. Only daylight departures count (leave after
 * sunrise, arrive before sunset), and only slots that are open or risky: a "check locally" slot is
 * never offered as the best time. Null = no clearly safe time in the next 24 hours.
 */
export function bestWindow(timeline: Slot[], point?: { lat: number; lon: number } | null): { from: Slot; to: Slot; index: number; daylight: boolean } | null {
  if (!timeline.length) return null;
  const isDay = (x: Slot) => (x.dark !== undefined ? !x.dark : point ? inDaylight(x, point) : true);
  const ok = (i: number) => isDay(timeline[i]) && (timeline[i].verdict === 'open' || timeline[i].verdict === 'caution');
  const score = (x: Slot) => RANK[x.verdict] * 10 + CRANK[x.confidence];
  const idxs = timeline.map((_, i) => i).filter(ok);
  if (!idxs.length) return null;
  const best = Math.min(...idxs.map((i) => score(timeline[i])));
  const i = idxs.find((k) => score(timeline[k]) === best)!;
  let j = i;
  const maxEnd = Date.parse(timeline[i].start) + 3 * 3_600_000;
  while (j + 1 < timeline.length && ok(j + 1) && score(timeline[j + 1]) === best && Date.parse(timeline[j + 1].start) <= maxEnd) j++;
  return { from: timeline[i], to: timeline[j], index: i, daylight: true };
}

type State = { s: 'loading' } | { s: 'done'; d: Departure } | { s: 'error'; msg: string };

export function TripPlanner({ slug, online, point }: { slug: string; online: boolean; point?: { lat: number; lon: number } | null }) {
  const [duration, setDuration] = useState(240);
  const [start, setStart] = useState<Start | null>(loadStart);
  const [route, setRoute] = useState<{ s: 'idle' } | { s: 'loading' } | { s: 'done'; r: DriveTime } | { s: 'none'; msg: string }>({ s: 'idle' });

  // Real drive time from the starting point (Amazon Location Routes), rounded to 15 minutes for the planner
  useEffect(() => {
    if (!start || !online) return setRoute({ s: 'idle' });
    let live = true;
    setRoute({ s: 'loading' });
    fetchDriveTime(start, slug)
      .then((r) => {
        if (!live) return;
        setRoute({ s: 'done', r });
        setDuration(Math.min(1440, Math.max(15, Math.round(r.duration_min / 15) * 15)));
      })
      .catch((e: Error) => live && setRoute({ s: 'none', msg: e.message }));
    return () => {
      live = false;
    };
  }, [start, slug, online]);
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
  const bw = bestWindow(timeline, point);
  const bestRange: [number, number] | null = bw ? [bw.index, timeline.indexOf(bw.to)] : null;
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
        <p className="small muted">Will the road still be open when you get there? Tell SnowHelp where you start, then slide to choose when you leave.</p>
        <StartPoint value={start} onChange={setStart} online={online} />
        {route.s === 'loading' && <p className="small muted">Working out the drive…</p>}
        {route.s === 'done' && (
          <div className="drive-time">
            <span className="drive-big">About {hm(route.r.duration_min)}</span>
            <span className="small muted">{route.r.distance_km} km by road to {route.r.to ?? 'your destination'} · {route.r.source}. Hill roads in snow can take much longer.</span>
          </div>
        )}
        {route.s === 'none' && <p className="small error-text" role="status">{route.msg}</p>}
        <label className="duration">
          {route.s === 'done' ? 'Drive time used' : 'Drive takes'}
          <select value={duration} onChange={(e) => setDuration(Number(e.target.value))}>
            {!DURATIONS.includes(duration) && <option value={duration}>{hm(duration)}</option>}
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

      {timeline.length > 0 && online && (() => {
        const b = bestWindow(timeline, point);
        if (!b) {
          return (
            <div className="section best-time best-none" aria-live="polite">
              <span className="best-label">Best time to leave</span>
              <span className="best-when">No clearly safe time in the next 24 hours: check locally</span>
              <span className="small">No daylight departure in the next 24 hours avoids a likely closure or missing data. Ask the local police before you go, or split the journey.</span>
            </div>
          );
        }
        return (
          <div className="section best-time" aria-live="polite">
            <span className="best-label">Best time to leave</span>
            <span className="best-when">
              {b.from.start === b.to.start ? clock(b.from.start) : `${clock(b.from.start)} to ${clock(b.to.start, new Date(b.to.start).toDateString() !== new Date(b.from.start).toDateString())}`}
            </span>
            <span className="small">
              Road on arrival: {VERDICT_LABEL[b.from.verdict].toLowerCase()} · arrive about {clock(b.from.arrive)} · {CONF_LABEL[b.from.confidence].toLowerCase()}
            </span>
            <span className="small muted">Leaves after sunrise and arrives before sunset. With no official road report, this is the best time by avalanche level, weather and daylight: ask the local police before you go.</span>
            {idx !== b.index && <button className="btn btn-small btn-ghost" onClick={() => pick(b.index)}>Show this time</button>}
          </div>
        );
      })()}

      {timeline.length > 0 && online && (
        <div className="section">
          {/* The day at a glance: each block = leaving at that half hour */}
          <div className="strip" aria-hidden="true">
            {timeline.map((x, i) => (
              <button
                key={x.start}
                className={`strip-cell v-${x.verdict} ${i === idx ? 'sel' : ''} ${slotDark(x, point) ? 'night' : ''} ${bestRange && i >= bestRange[0] && i <= bestRange[1] ? 'best' : ''}`}
                title={`${clock(x.start)}: ${VERDICT_LABEL[x.verdict]}`}
                onClick={() => pick(i)}
                tabIndex={-1}
                aria-hidden="true"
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
            <span className="v-unknown">Check locally</span>
            {point && <span className="legend-night">Drive in the dark</span>}
            <span className="legend-best">Best time</span>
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
          {shown || slot.reasons ? (
            <>
              <ul className="reasons">
                {(shown?.reasons ?? slot.reasons ?? []).map((r, i) => (
                  <li key={i} className={`sev-${r.severity}`}>
                    <span aria-hidden="true">{SEV_ICON[r.severity]}</span> {reasonText(r)}
                  </li>
                ))}
                {(shown?.reasons ?? slot.reasons ?? []).length === 0 && <li>No warnings for this trip from the data we have.</li>}
              </ul>
              {shown && (
                <p className="source plan-note">
                  {shown.note} Rules: see “How SnowHelp decides” in our docs.
                </p>
              )}
            </>
          ) : (
            <p className="plan-note small muted">{st.s === 'loading' ? 'Loading the reasons…' : ''}</p>
          )}
        </div>
      )}
    </section>
  );
}
