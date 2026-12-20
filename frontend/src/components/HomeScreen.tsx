import { COVERAGE_CHECKED_ON } from '../lib/coverage';
import { TONE_SHORT, toneNote, verdictTone } from '../lib/tone';
import { useEffect, useState } from 'react';
import { Faq } from './Faq';
import {
  BellRing, Car, Clock, Flame, Hospital, LayoutGrid, RadioTower, Route, Satellite, TriangleAlert, Users, Signal,
  BookOpen, CheckSquare, ChevronRight, ExternalLink, Info, Map, MapPin, Mountain, Newspaper, Phone, Square, Sunrise, Sunset, Timer,
} from 'lucide-react';
import { DistrictPicker } from './DistrictPicker';
import { ConditionsRow } from './ConditionsRow';
import { fetchDistricts, fetchOverview, fetchStatus } from '../api';
import { NUMBER_GROUPS } from '../lib/numbers';
import { istToday, sunTimes } from '../lib/sun';
import type { DistrictSummary, Overview, Status, Verdict } from '../types';

export type Path = 'plan' | 'travel' | 'stranded';

type Tool = { label: string; icon: React.ReactNode; tone: string; path: Path; sub?: 'sos' | 'survive' | 'numbers' | 'nearby'; row?: string };
/** Every feature, grouped by the moment you need it, so nothing is hard to find. */
/** "Shimla, Chamoli: no newer DGRE alert yet, so the level issued 19 Dec, 5:30 pm is carried over." */
function olderLine(older: { name: string; issued_at: string; carried: boolean }[]): string {
  const byDate = new globalThis.Map<string, string[]>();
  for (const d of older) byDate.set(d.issued_at, [...(byDate.get(d.issued_at) ?? []), d.name]);
  return [...byDate.entries()].map(([at, names]) =>
    `${names.join(', ')}: no newer DGRE alert covers ${names.length > 1 ? 'them' : 'it'} yet, so the level issued ${stamp(at)} ${older.find((d) => d.issued_at === at)?.carried ? 'is carried over' : 'still holds'}.`).join(' ');
}

/** "20 Dec, 5:30 pm" in IST */
const stamp = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' }) : null;

/** "19 Dec" in IST */
const dayOnly = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' }) : '';

/** The official and satellite sources behind the verdict, with when each was last updated. Tapping one opens its section. */
function DataSources({ s, onOpen }: { s: Status; onOpen: (row: string, sub?: 'survive' | 'numbers') => void }) {
  const yesterday = new Date(Date.now() - 86_400_000).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' });
  const rows: { name: string; what: string; when: string; row: string }[] = [
    { name: 'DGRE (DRDO) avalanche bulletin via NDMA SACHET', what: 'avalanche danger level', when: s.avalanche ? `issued ${stamp(s.avalanche.issued_at)}${s.avalanche.assumed_from ? ', carried over: no newer DGRE alert covers this district yet' : ''}` : 'no bulletin for this district now', row: 'leave' },
    { name: 'IMD weather warnings via NDMA SACHET', what: 'official weather warnings', when: s.weather_warnings ? `checked ${stamp(s.weather_warnings.fetched_at)}` : 'not checked yet', row: 'warnings' },
    { name: 'NASA GIBS satellite imagery', what: 'snow cover from space', when: `daily image, latest ${yesterday}`, row: 'space' },
    { name: 'Open-Meteo forecast', what: 'snow, temperature, wind, pressure', when: s.forecast?.as_of ? `updated ${stamp(s.forecast.as_of)}` : `updated ${stamp(s.as_of)}`, row: 'leave' },
    { name: 'Amazon Location Service (HERE)', what: 'live traffic and nearest help', when: s.live_roads ? `traffic checked ${stamp(s.live_roads.fetched_at)}` : s.nearby ? `places updated ${stamp(s.nearby.fetched_at)}` : 'hourly traffic check', row: 'nearby' },
    { name: 'TRAI drive tests', what: 'where you may lose signal', when: `published data, checked ${COVERAGE_CHECKED_ON}`, row: 'signal' },
  ];
  return (
    <div className="data-sources" aria-labelledby="h-sources">
      <h3 id="h-sources" className="data-sources-title">Built on official and satellite data</h3>
      <ul>
        {rows.map((r) => (
          <li key={r.name}>
            <button className="data-source" onClick={() => onOpen(r.row)}>
              <span className="ds-name">{r.name}</span>
              <span className="ds-what">{r.what} · {r.when}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

const TOOLS: { title: string; items: Tool[] }[] = [
  { title: 'Before you go', items: [
    { label: 'Road verdict and conditions', icon: <Map size={18} />, tone: 'blue', path: 'plan' },
    { label: 'Drive time and best time to leave', icon: <Clock size={18} />, tone: 'indigo', path: 'plan', row: 'leave' },
    { label: 'Official weather warnings', icon: <TriangleAlert size={18} />, tone: 'amber', path: 'plan', row: 'warnings' },
    { label: 'Snow from space (NASA)', icon: <Satellite size={18} />, tone: 'blue', path: 'plan', row: 'space' },
    { label: 'Where you may lose signal', icon: <RadioTower size={18} />, tone: 'grey', path: 'plan', row: 'signal' },
    { label: 'Email me if the verdict changes', icon: <BellRing size={18} />, tone: 'indigo', path: 'plan', row: 'alerts' },
  ] },
  { title: 'On the road', items: [
    { label: 'Trip timer for your contacts', icon: <Car size={18} />, tone: 'green', path: 'travel' },
    { label: 'Nearest hospital, police, fuel', icon: <Hospital size={18} />, tone: 'red', path: 'plan', row: 'nearby' },
    { label: 'What other travellers say', icon: <Users size={18} />, tone: 'green', path: 'plan', row: 'reports' },
  ] },
  { title: 'If you’re stuck', items: [
    { label: 'Send SOS, even with no signal', icon: <Signal size={18} />, tone: 'red', path: 'stranded', sub: 'sos' },
    { label: 'Stay warm: fuel and CO safety timer', icon: <Flame size={18} />, tone: 'amber', path: 'stranded', sub: 'survive' },
    { label: 'Emergency numbers by state', icon: <Phone size={18} />, tone: 'red', path: 'stranded', sub: 'numbers' },
    { label: 'Survival guide, read aloud', icon: <Route size={18} />, tone: 'grey', path: 'stranded', sub: 'survive' },
    { label: 'Phone to phone, no internet', icon: <Users size={18} />, tone: 'indigo', path: 'stranded', sub: 'nearby' },
    { label: 'Find a place from spot words', icon: <MapPin size={18} />, tone: 'blue', path: 'stranded', sub: 'numbers', row: 'spot-words' },
  ] },
];


function ago(iso: string) {
  const m = Math.round((Date.now() - Date.parse(iso)) / 60_000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.floor(m / 60);
  return h < 48 ? `${h} h ago` : `${Math.floor(h / 24)} days ago`;
}

const clock = (d: Date) => d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' });

/** The state's own emergency numbers, matched by name ("Ladakh" ↔ "Ladakh (Leh)"). */
export function stateGroup(state: string | undefined) {
  if (!state) return null;
  const key = state.toLowerCase().replace(/&/g, 'and');
  return NUMBER_GROUPS.find((x) => x.title.toLowerCase().replace(/&/g, 'and').startsWith(key)) ?? null;
}

function when(iso: string) {
  return new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' });
}

/** A short winter checklist. Ticks stay on this phone only. */
export const CHECKLIST = [
  'Check the road verdict, and plan to arrive before dark',
  'Fill the fuel tank before the last town',
  'Carry snow chains and know how to fit them',
  'Warm layers, gloves and a blanket for everyone',
  'Water and food for at least 24 hours',
  'Phone charged, power bank packed',
  'Open SnowHelp once with signal, so it works offline',
  'Tell someone your route, and start the trip timer',
];
const CHECK_KEY = 'snowhelp:checklist';

function loadChecks(): boolean[] {
  try {
    const v = JSON.parse(localStorage.getItem(CHECK_KEY) ?? '[]');
    return CHECKLIST.map((_, i) => Array.isArray(v) && !!v[i]);
  } catch {
    return CHECKLIST.map(() => false);
  }
}

/**
 * Home is a dashboard; the bottom bar does the navigating. In order of what a traveller
 * needs: anything already running (trip, SOS), the destination's verdict and daylight,
 * the official bulletin, emergency numbers for that state, the checklist, every district.
 */
export function HomeScreen({
  onGo, tripActive, sosActive, onNumbers, onWalkthrough, onSurvive, slug, onChoose, onPick, onOpen,
}: {
  onGo: (p: Path) => void;
  tripActive: boolean;
  sosActive: boolean;
  onNumbers: () => void;
  onWalkthrough: () => void;
  onSurvive: () => void;
  slug: string | null;
  onChoose: (slug: string) => void;
  onPick: (slug: string) => void;
  onOpen: (p: Path, sub?: 'sos' | 'survive' | 'numbers' | 'nearby', row?: string) => void;
}) {
  const [ov, setOv] = useState<{ overview: Overview; savedAt: string; offline: boolean } | null>(null);
  const [ovErr, setOvErr] = useState(false);
  const [list, setList] = useState<DistrictSummary[]>([]);
  const [st, setSt] = useState<{ status: Status; savedAt: string; offline: boolean } | null>(null);
  const [stErr, setStErr] = useState(false);
  const [checks, setChecks] = useState<boolean[]>(loadChecks);

  useEffect(() => {
    let live = true;
    fetchOverview().then((r) => { if (live) setOv(r); }).catch(() => { if (live) setOvErr(true); });
    fetchDistricts().then((d) => { if (live) setList(d); }).catch(() => {});
    return () => { live = false; };
  }, []);

  useEffect(() => {
    if (!slug) return;
    let live = true;
    fetchStatus(slug).then((r) => { if (live) { setSt(r); setStErr(false); } }).catch(() => { if (live) setStErr(true); });
    return () => { live = false; };
  }, [slug]);

  const toggle = (i: number) => {
    const next = checks.map((c, j) => (j === i ? !c : c));
    setChecks(next);
    try { localStorage.setItem(CHECK_KEY, JSON.stringify(next)); } catch { /* private mode */ }
  };
  const done = checks.filter(Boolean).length;
  const o = ov?.overview;
  const s = slug && st ? st.status : null;
  const sun = s?.ref_point ? sunTimes(istToday(), s.ref_point.lat, s.ref_point.lon) : null;
  const group = stateGroup(s?.state);
  const numbers = group ? group.items.slice(0, 3) : [];
  const options = list.length ? list : (o?.districts ?? []).filter((d) => d.slug).map((d) => ({ slug: d.slug!, name: d.name, state: d.state }));

  return (
    <main className="home">
      {(tripActive || sosActive) && (
        <div className="home-alerts">
          {sosActive && (
            <button className="home-alert alert-sos" onClick={() => onGo('stranded')}>
              <span aria-hidden="true">🆘</span><span>Your SOS is open. Tap to see it.</span><ChevronRight size={20} aria-hidden="true" />
            </button>
          )}
          {tripActive && (
            <button className="home-alert" onClick={() => onGo('travel')}>
              <Timer size={20} aria-hidden="true" /><span>Your trip timer is running. Tap to check in.</span><ChevronRight size={20} aria-hidden="true" />
            </button>
          )}
        </div>
      )}

      <section className="hcard hc-dest" aria-labelledby="h-dest">
        <h2 id="h-dest" className="hcard-title"><MapPin size={18} aria-hidden="true" /> Your destination</h2>
        <DistrictPicker districts={options} value={slug ?? ''} onChange={(v) => v && onChoose(v)} error={null} label="Destination" id="home-district" />
        {!slug && <p className="hcard-empty">Pick where you’re going to see its road verdict, avalanche level, weather and daylight.</p>}
        {slug && !s && !stErr && <p className="hcard-empty">Loading…</p>}
        {slug && !s && stErr && <p className="hcard-empty">Couldn’t load this district, and nothing is saved on this phone yet.</p>}
        {s && st && (
          <>
            <div className={`dest-verdict v-${s.verdict} tone-${verdictTone(s.verdict, s.avalanche?.danger_level)}`}>
              <span className="dest-word">{TONE_SHORT[verdictTone(s.verdict, s.avalanche?.danger_level)]}</span>
              {toneNote(s.verdict, s.avalanche?.danger_level) && <span className="verdict-alert dest-alert">{toneNote(s.verdict, s.avalanche?.danger_level)}</span>}
              <span className="dest-head">{s.headline}</span>
            </div>
            <ConditionsRow status={s} />
            <div className="glance" role="list" aria-label="At a glance">
              <div className="glance-tile" role="listitem"><span className="glance-label">Avalanche</span><span className="glance-value">{s.avalanche ? `Level ${s.avalanche.danger_level}` : '—'}</span><span className="glance-note">{s.avalanche ? s.avalanche.level : 'no bulletin'}</span></div>
              <div className="glance-tile" role="listitem"><span className="glance-label">Snow, 24 h</span><span className="glance-value">{s.forecast ? `${s.forecast.snowfall_cm_24h ?? 0} cm` : '—'}</span><span className="glance-note">forecast</span></div>
              <div className="glance-tile" role="listitem"><span className="glance-label">Lowest</span><span className="glance-value">{s.forecast?.temp_min_c != null ? `${Math.round(s.forecast.temp_min_c)}°C` : '—'}</span><span className="glance-note">next 24 h</span></div>
              <div className="glance-tile" role="listitem"><span className="glance-label">Wind</span><span className="glance-value">{s.forecast?.wind_max_kmh != null ? `${Math.round(s.forecast.wind_max_kmh)}` : '—'}</span><span className="glance-note">km/h max</span></div>
            </div>
            {sun && (
              <div className="dest-sun">
                <span className="sun-item"><Sunrise size={20} aria-hidden="true" /><span><span className="sun-label">Sunrise</span>{clock(sun.sunrise)}</span></span>
                <span className="sun-item"><Sunset size={20} aria-hidden="true" /><span><span className="sun-label">Sunset</span>{clock(sun.sunset)}</span></span>
                <p className="dest-sun-note">Calculated for {s.ref_point!.name}. Valleys lose light earlier, so plan to arrive before sunset.</p>
              </div>
            )}
            <p className="dest-time">{st.offline ? `Offline: saved ${ago(st.savedAt)}.` : `Updated ${ago(s.as_of)}.`}</p>
            <button className="btn btn-wide dest-open" onClick={() => onPick(slug!)}>Roads and best time to leave <ChevronRight size={18} aria-hidden="true" /></button>
            <DataSources s={s} onOpen={(row, sub) => onOpen(sub ? 'stranded' : 'plan', sub, row)} />
          </>
        )}
      </section>


      <section className="hcard tools" aria-labelledby="h-tools">
        <h2 id="h-tools" className="hcard-title"><LayoutGrid size={18} aria-hidden="true" /> Everything SnowHelp can do</h2>
        <div className="tool-groups">
          {TOOLS.map((g) => (
            <div key={g.title} className="tool-group">
              <h3 className="tool-group-title">{g.title}</h3>
              <ul className="tool-list">
                {g.items.map((t) => (
                  <li key={t.label}>
                    <button className="tool" onClick={() => onOpen(t.path, t.sub, t.row)}>
                      <span className={`tool-icon tile-${t.tone}`} aria-hidden="true">{t.icon}</span>
                      <span className="tool-label">{t.label}</span>
                      <ChevronRight size={16} aria-hidden="true" className="tool-go" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      <section className="hcard hc-news" aria-labelledby="h-news">
        <h2 id="h-news" className="hcard-title"><Newspaper size={18} aria-hidden="true" /> Official bulletin</h2>
        {!o && !ovErr && <p className="hcard-empty">Loading the latest official alerts…</p>}
        {!o && ovErr && <p className="hcard-empty">Couldn’t load the bulletin. Check your signal and open SnowHelp again.</p>}
        {o && ov && (
          <>
            <div className="news-item">
              <Mountain size={18} aria-hidden="true" className="news-icon" />
              <div>
                <p className="news-head">
                  {o.avalanche_bulletin
                    ? <>DGRE avalanche bulletin, issued {when(o.avalanche_bulletin.issued_at)}{o.avalanche_bulletin.covers?.length ? ` for ${o.avalanche_bulletin.covers.join(', ')}` : ''}</>
                    : 'No current DGRE avalanche bulletin'}
                </p>
                {!!o.avalanche_bulletin?.older?.length && (
                  <p className="news-sub">
                    {olderLine(o.avalanche_bulletin.older)}
                  </p>
                )}
                <p className="news-sub">
                  {(() => {
                    const older = new globalThis.Map((o.avalanche_bulletin?.older ?? []).map((d) => [d.name, d.issued_at] as const));
                    if (!o.elevated_avalanche.length) return 'No district shows danger level 2 or higher.';
                    const list = o.elevated_avalanche
                      .map((e) => `${e.name} (level ${e.level}${older.has(e.name) ? `, from ${dayOnly(older.get(e.name))}` : ''})`)
                      .join(', ');
                    return <>{older.size ? 'Current levels, some carried over from an earlier bulletin' : 'Current levels'}: danger level 2 or higher in {list}.</>;
                  })()}
                  {o.avalanche_bulletin?.url && (
                    <> <a href={o.avalanche_bulletin.url} target="_blank" rel="noreferrer">
                      Read the {dayOnly(o.avalanche_bulletin.issued_at)} alert{o.avalanche_bulletin.covers?.length ? ` (${o.avalanche_bulletin.covers.join(', ')})` : ''} <ExternalLink size={13} aria-hidden="true" />
                    </a></>
                  )}
                </p>
              </div>
            </div>
            {o.warnings.length === 0 ? (
              <div className="news-item">
                <Info size={18} aria-hidden="true" className="news-icon" />
                <p className="news-sub">No official weather warning for SnowHelp’s districts in the latest alerts.</p>
              </div>
            ) : (
              o.warnings.slice(0, 5).map((w) => (
                <div className="news-item" key={w.headline}>
                  <Info size={18} aria-hidden="true" className="news-icon news-warn" />
                  <div>
                    <p className="news-head">{w.event || 'Weather warning'} · {w.district}</p>
                    <p className="news-sub">
                      {w.headline} From {w.sender}{w.severity ? `, ${w.severity.toLowerCase()}` : ''}, until {when(w.expires)}.{' '}
                      <a href={w.url} target="_blank" rel="noreferrer">Source <ExternalLink size={13} aria-hidden="true" /></a>
                    </p>
                  </div>
                </div>
              ))
            )}
            <p className="hcard-foot">
              From DGRE (DRDO) and NDMA SACHET. {ov.offline ? `Saved copy from ${ago(ov.savedAt)}.` : `Checked ${ago(o.as_of)}.`}
            </p>
          </>
        )}
      </section>

      <section className="hcard hc-help" aria-labelledby="h-help">
        <h2 id="h-help" className="hcard-title"><Phone size={18} aria-hidden="true" /> Emergency help</h2>
        <a className="btn btn-sos home-112" href="tel:112"><Phone size={20} aria-hidden="true" /> Call 112</a>
        {group && group.items.length === 0 && group.note && <p className="hcard-foot">{group.title}: {group.note}</p>}
        <ul className="num-list">
          {numbers.map((n) => (
            <li key={n.dial}><a href={`tel:${n.dial}`}><span className="num-name">{n.name}</span><span className="num-n">{n.number}</span></a></li>
          ))}
          <li><a href="tel:1033"><span className="num-name">National Highways helpline</span><span className="num-n">1033</span></a></li>
        </ul>
        <button className="link-btn" onClick={onNumbers}>All emergency numbers, with sources</button>
      </section>

      <section className="hcard hc-check" aria-labelledby="h-check">
        <details className="check-details" open={done > 0}>
        <summary><h2 id="h-check" className="hcard-title"><CheckSquare size={18} aria-hidden="true" /> Before you go <span className="hcard-count">{done} of {CHECKLIST.length} ready</span></h2></summary>
        <ul className="check-list">
          {CHECKLIST.map((c, i) => (
            <li key={c}>
              <button className={`check-row ${checks[i] ? 'done' : ''}`} onClick={() => toggle(i)} aria-pressed={checks[i]}>
                {checks[i] ? <CheckSquare size={20} aria-hidden="true" /> : <Square size={20} aria-hidden="true" />}
                <span>{c}</span>
              </button>
            </li>
          ))}
        </ul>
        </details>
      </section>

      {o && o.districts.length > 0 && (
        <section className="hcard hc-all" aria-labelledby="h-all">
          <h2 id="h-all" className="hcard-title"><Map size={18} aria-hidden="true" /> All districts</h2>
          <ul className="all-list">
            {o.districts.map((d) => (
              <li key={d.name}>
                <button className="all-row" onClick={() => d.slug && onPick(d.slug)} disabled={!d.slug}>
                  <span className="all-text">
                    <span className="all-name">{d.name}</span>
                    <span className="all-sub">
                      {d.state}
                      {d.avalanche_level != null ? ` · avalanche level ${d.avalanche_level}` : ''}
                      {d.warnings ? ` · ${d.warnings} warning${d.warnings > 1 ? 's' : ''}` : ''}
                    </span>
                  </span>
                  <span className={`chip chip-${d.verdict} tone-${verdictTone(d.verdict, d.avalanche_level)}`}>{TONE_SHORT[verdictTone(d.verdict, d.avalanche_level)]}</span>
                </button>
              </li>
            ))}
          </ul>
          {o.demo_roads && (
            <p className="hcard-foot">No district has an official road report, so verdicts follow the official avalanche level: Low risk (level 1), Be careful (Yellow), High risk (Orange), Danger (Red or Black, or a closure in live traffic data). With no avalanche bulletin, a district shows Check locally.</p>
          )}
        </section>
      )}

      <Faq />

      <nav className="home-more" aria-label="More">
        <button className="link-btn" onClick={onSurvive}><BookOpen size={18} aria-hidden="true" /> Survival guide</button>
        <button className="link-btn" onClick={onWalkthrough}><Info size={18} aria-hidden="true" /> Show the walkthrough again</button>
      </nav>
    </main>
  );
}
