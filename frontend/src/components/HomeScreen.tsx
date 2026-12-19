import { useEffect, useState } from 'react';
import { Bi } from './Bi';
import {
  BookOpen, Car, CheckSquare, ChevronRight, ExternalLink, Info, Map, MapPin, Mountain, Newspaper, Phone, Square, Timer,
} from 'lucide-react';
import { fetchOverview, savedStatus } from '../api';
import type { Overview, Verdict } from '../types';

export type Path = 'plan' | 'travel' | 'stranded';

const VERDICT_LABEL: Record<Verdict, string> = { open: 'Go', caution: 'Caution', closed: 'Closed', unknown: 'Unknown' };

function ago(iso: string) {
  const m = Math.round((Date.now() - Date.parse(iso)) / 60_000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.floor(m / 60);
  return h < 48 ? `${h} h ago` : `${Math.floor(h / 24)} days ago`;
}

function when(iso: string) {
  return new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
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
 * The front door: the three paths first, then what a traveller checks before leaving:
 * their destination, the official bulletin, every district at a glance and a checklist.
 * "I'm stranded" stays the strongest button.
 */
export function HomeScreen({
  onGo, tripActive, sosActive, onNumbers, onWalkthrough, onSurvive, slug, onPick,
}: {
  onGo: (p: Path) => void;
  tripActive: boolean;
  sosActive: boolean;
  onNumbers: () => void;
  onWalkthrough: () => void;
  onSurvive: () => void;
  slug: string | null;
  onPick: (slug: string) => void;
}) {
  const [ov, setOv] = useState<{ overview: Overview; savedAt: string; offline: boolean } | null>(null);
  const [ovErr, setOvErr] = useState(false);
  const [checks, setChecks] = useState<boolean[]>(loadChecks);
  const mine = slug ? savedStatus(slug) : null;

  useEffect(() => {
    let live = true;
    fetchOverview().then((r) => { if (live) setOv(r); }).catch(() => { if (live) setOvErr(true); });
    return () => { live = false; };
  }, []);

  const toggle = (i: number) => {
    const next = checks.map((c, j) => (j === i ? !c : c));
    setChecks(next);
    try { localStorage.setItem(CHECK_KEY, JSON.stringify(next)); } catch { /* private mode */ }
  };
  const done = checks.filter(Boolean).length;
  const o = ov?.overview;

  return (
    <main className="home">
      <h2 className="home-q">What do you need?</h2>
      <nav className="paths" aria-label="Choose what you need">
        <button className="path" onClick={() => onGo('plan')}>
          <span className="path-icon" aria-hidden="true"><Map size={28} strokeWidth={2.2} /></span>
          <span className="path-text">
            <span className="path-title">Plan my trip</span>
            <span className="path-sub">Is the road open? When should I leave?</span>
          </span>
          <span className="path-go" aria-hidden="true"><ChevronRight size={24} /></span>
        </button>

        <button className="path" onClick={() => onGo('travel')}>
          <span className="path-icon" aria-hidden="true"><Car size={28} strokeWidth={2.2} /></span>
          <span className="path-text">
            <span className="path-title">I’m travelling now</span>
            <span className="path-sub">
              {tripActive ? <strong>Your trip timer is running. Check in here.</strong> : 'Start a trip timer. Your contacts get an email if you don’t check in.'}
            </span>
          </span>
          <span className="path-go" aria-hidden="true"><ChevronRight size={24} /></span>
        </button>

        <button className="path path-stranded" onClick={() => onGo('stranded')}>
          <span className="path-icon" aria-hidden="true">🆘</span>
          <span className="path-text">
            <span className="path-title"><Bi en="I’m stranded" hi="मुझे मदद चाहिए" /></span>
            <span className="path-sub">
              {sosActive ? <strong>Your SOS is open. Tap to see it.</strong> : 'Send SOS with no signal, stay warm, emergency numbers.'}
            </span>
          </span>
          <span className="path-go" aria-hidden="true"><ChevronRight size={24} /></span>
        </button>
      </nav>

      <section className="hcard" aria-labelledby="h-dest">
        <h3 id="h-dest" className="hcard-title"><MapPin size={18} aria-hidden="true" /> Your destination</h3>
        {slug && mine ? (
          <button className="dest-row" onClick={() => onPick(slug)}>
            <span className="dest-text">
              <span className="dest-name">{mine.status.district}</span>
              <span className="dest-sub">{mine.status.headline}</span>
              <span className="dest-time">Saved {ago(mine.savedAt)}. Tap for the latest.</span>
            </span>
            <span className={`chip chip-${mine.status.verdict}`}>{VERDICT_LABEL[mine.status.verdict]}</span>
          </button>
        ) : (
          <p className="hcard-empty">Pick a district below, and its road verdict shows here next time.</p>
        )}
      </section>

      <section className="hcard" aria-labelledby="h-news">
        <h3 id="h-news" className="hcard-title"><Newspaper size={18} aria-hidden="true" /> Official bulletin</h3>
        {!o && !ovErr && <p className="hcard-empty">Loading the latest official alerts…</p>}
        {!o && ovErr && <p className="hcard-empty">Couldn’t load the bulletin. Check your signal and open SnowHelp again.</p>}
        {o && ov && (
          <>
            <div className="news-item">
              <Mountain size={18} aria-hidden="true" className="news-icon" />
              <div>
                <p className="news-head">
                  {o.avalanche_bulletin
                    ? <>DGRE avalanche bulletin, issued {when(o.avalanche_bulletin.issued_at)}</>
                    : 'No current DGRE avalanche bulletin'}
                </p>
                <p className="news-sub">
                  {o.elevated_avalanche.length
                    ? <>Danger level 2 or higher in {o.elevated_avalanche.map((e) => `${e.name} (level ${e.level})`).join(', ')}.</>
                    : 'No district shows danger level 2 or higher.'}
                  {o.avalanche_bulletin?.url && (
                    <> <a href={o.avalanche_bulletin.url} target="_blank" rel="noreferrer">Read the bulletin <ExternalLink size={13} aria-hidden="true" /></a></>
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

      {o && o.districts.length > 0 && (
        <section className="hcard" aria-labelledby="h-all">
          <h3 id="h-all" className="hcard-title"><Map size={18} aria-hidden="true" /> All districts</h3>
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
                  <span className={`chip chip-${d.verdict}`}>{VERDICT_LABEL[d.verdict]}</span>
                </button>
              </li>
            ))}
          </ul>
          {o.demo_roads && (
            <p className="hcard-foot">No district has an official road report yet. Roads use labelled demo data, so verdicts stay Unknown unless an official avalanche level closes a district.</p>
          )}
        </section>
      )}

      <section className="hcard" aria-labelledby="h-check">
        <h3 id="h-check" className="hcard-title"><CheckSquare size={18} aria-hidden="true" /> Before you go <span className="hcard-count">{done} of {CHECKLIST.length}</span></h3>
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
      </section>

      <nav className="quick" aria-label="Quick links">
        <button className="quick-btn" onClick={onNumbers}><Phone size={20} aria-hidden="true" />Emergency numbers</button>
        <button className="quick-btn" onClick={onSurvive}><BookOpen size={20} aria-hidden="true" />Survival guide</button>
        <button className="quick-btn" onClick={() => onGo('travel')}><Timer size={20} aria-hidden="true" />Trip timer</button>
        <button className="quick-btn" onClick={onWalkthrough}><Info size={20} aria-hidden="true" />How SnowHelp works</button>
      </nav>
    </main>
  );
}
