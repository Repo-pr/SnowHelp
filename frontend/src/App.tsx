import { useEffect, useRef, useState } from 'react';
import { fetchDistricts, fetchStatus, lastDistrict, loadTrip, rememberDistrict, storeTrip, tripApi, type SavedTrip } from './api';
import { TripScreen } from './components/TripScreen';
import { TrackPage } from './components/TrackPage';
import { StrandedScreen } from './components/StrandedScreen';
import { NumbersScreen } from './components/NumbersScreen';
import { SurvivalScreen } from './components/SurvivalScreen';
import { SignalWarning } from './components/SignalWarning';
import { RelayPage } from './components/RelayPage';
import { flushPendingCancels, loadCurrent, relayDataFromHash } from './lib/distress';
import { currentPosition } from './location';
import type { DistrictSummary, Status } from './types';
import { EmergencyBar } from './components/EmergencyBar';
import { DistrictPicker } from './components/DistrictPicker';
import { VerdictCard } from './components/VerdictCard';
import { TripPlanner } from './components/TripPlanner';
import { FeatureBoundary } from './components/FeatureBoundary';
import { CrowdReports } from './components/CrowdReports';
import { RouteAlerts } from './components/RouteAlerts';
import { NearbyScreen } from './components/NearbyScreen';
import { BleScreen } from './components/BleScreen';
import { isOn } from './lib/flags';
import { AwsPage } from './components/AwsPage';
import { HomeScreen } from './components/HomeScreen';
import { Walkthrough, walkthroughSeen } from './components/Walkthrough';
import { Bi } from './components/Bi';
import { WeatherWarnings } from './components/WeatherWarnings';
import { SnowFromSpace } from './components/SnowFromSpace';
import { NearbyHelp } from './components/NearbyHelp';
import { SpeakButton } from './components/SpeakButton';
import { speakUrl } from './lib/voice';
import { BellRing, Car, Clock, Hospital, House, Map, Satellite, RadioTower, TriangleAlert, Users } from 'lucide-react';
import { Collapse, focusRow } from './components/Collapse';

type View = 'home' | 'plan' | 'travel' | 'stranded';
type Sub = 'sos' | 'survive' | 'numbers' | 'nearby' | 'ble';

type Load =
  | { state: 'idle' }
  | { state: 'loading' }
  | { state: 'ready'; status: Status; savedAt: string; offline: boolean }
  | { state: 'error'; message: string };

export default function App() {
  const [districts, setDistricts] = useState<DistrictSummary[]>([]);
  const [districtsError, setDistrictsError] = useState<string | null>(null);
  const [slug, setSlug] = useState<string>(lastDistrict() ?? '');
  const [load, setLoad] = useState<Load>({ state: 'idle' });
  const [online, setOnline] = useState(navigator.onLine);
  const [hash, setHash] = useState(location.hash);
  // A mistaken SOS cancelled offline: tell SnowHelp (and the contacts) once there is signal
  useEffect(() => {
    void flushPendingCancels();
    const on = () => void flushPendingCancels();
    window.addEventListener('online', on);
    return () => window.removeEventListener('online', on);
  }, []);

  useEffect(() => {
    const h = () => setHash(location.hash);
    window.addEventListener('hashchange', h);
    return () => window.removeEventListener('hashchange', h);
  }, []);
  const track = hash.match(/^#track=([0-9a-f-]{36})\.([A-Za-z0-9_-]+)$/);
  const relay = relayDataFromHash(hash);
  const p2pJoin = hash.match(/^#p2p=(.+)$/);
  const awsPage = hash === '#aws';

  const initialView = (): { view: View; sub: Sub } =>
    p2pJoin && isOn('p2p')
      ? { view: 'stranded', sub: 'nearby' }
      : loadCurrent()
        ? { view: 'stranded', sub: 'sos' }
        : loadTrip()?.trip.status === 'active'
          ? { view: 'travel', sub: 'sos' }
          : { view: 'home', sub: 'sos' };
  const [{ view, sub }, setNav] = useState(initialView);
  // Phone back button: step back to the home screen instead of leaving the app
  const go = (v: View, s: Sub = 'sos') => {
    if (v !== 'home' && view === 'home') history.pushState({ snowhelp: v }, '');
    setNav({ view: v, sub: s });
    window.scrollTo(0, 0);
  };
  const goHome = () => {
    if (history.state?.snowhelp) history.back();
    else setNav({ view: 'home', sub: 'sos' });
    window.scrollTo(0, 0);
  };
  useEffect(() => {
    const pop = () => { if (!history.state?.snowhelp) setNav((n) => (n.view === 'home' ? n : { view: 'home', sub: 'sos' })); };
    window.addEventListener('popstate', pop);
    return () => window.removeEventListener('popstate', pop);
  }, []);
  const setSub = (s: Sub) => { setNav({ view: 'stranded', sub: s }); window.scrollTo(0, 0); };
  // Show the first-run walkthrough once the districts have loaded (or after 2 s), not over a loading screen
  const [tourReady, setTourReady] = useState(false);
  useEffect(() => {
    if (districts.length || districtsError) { setTourReady(true); return; }
    const t = window.setTimeout(() => setTourReady(true), 2000);
    return () => window.clearTimeout(t);
  }, [districts.length, districtsError]);
  // Open the tool a home-screen link asked for (rows on Plan open themselves; this covers the rest)
  useEffect(() => {
    let id: string | null = null;
    try { id = sessionStorage.getItem('snowhelp:focus'); } catch { /* private mode */ }
    if (!id) return;
    const t = window.setTimeout(() => {
      const el = document.getElementById(`row-${id}`) ?? document.getElementById(id!);
      if (el) {
        if (el instanceof HTMLDetailsElement) el.open = true;
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        sessionStorage.removeItem('snowhelp:focus');
      }
    }, 450);
    return () => window.clearTimeout(t);
  }, [view, sub]);
  const [expandAll, setExpandAll] = useState(() => new URLSearchParams(location.search).has('expand'));
  const [tour, setTour] = useState(() => !walkthroughSeen() && initialView().view === 'home' && !relay && !track && !awsPage);
  const [saved, setSaved] = useState<SavedTrip | null>(loadTrip);
  const savedRef = useRef(saved);
  savedRef.current = saved;

  const updateTrip = (t: SavedTrip | null) => {
    storeTrip(t);
    setSaved(t);
  };

  // Automatic check-in: every 10 minutes and whenever signal returns, while a trip is open.
  // It only updates the last known location; it never postpones the alert.
  useEffect(() => {
    const ping = async () => {
      const s = savedRef.current;
      if (!s || s.trip.status === 'safe' || !navigator.onLine) return;
      try {
        const perm = await navigator.permissions?.query({ name: 'geolocation' as PermissionName }).catch(() => null);
        const location = perm?.state === 'granted' ? await currentPosition() : null; // never pops a prompt by itself
        const r = await tripApi.checkIn(s.trip.tripId, s.token, location ? { location } : {});
        if (savedRef.current?.trip.tripId === s.trip.tripId) updateTrip({ ...savedRef.current, trip: r.trip, syncedAt: new Date().toISOString() });
      } catch {
        /* no signal or trip ended: try again later */
      }
    };
    const timer = window.setInterval(ping, 10 * 60_000);
    window.addEventListener('online', ping);
    ping();
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('online', ping);
    };
  }, [saved?.trip.tripId]);

  useEffect(() => {
    const up = () => setOnline(true);
    const down = () => setOnline(false);
    window.addEventListener('online', up);
    window.addEventListener('offline', down);
    return () => {
      window.removeEventListener('online', up);
      window.removeEventListener('offline', down);
    };
  }, []);

  useEffect(() => {
    fetchDistricts()
      .then(setDistricts)
      .catch((e: Error) => setDistrictsError(e.message));
  }, []);

  const refresh = (s: string) => {
    if (!s) return;
    setLoad({ state: 'loading' });
    fetchStatus(s)
      .then((r) => setLoad({ state: 'ready', ...r }))
      .catch((e: Error) =>
        setLoad({
          state: 'error',
          message: navigator.onLine
            ? e.message
            : 'No signal, and nothing saved for this district yet. Try again when you have network.',
        }),
      );
  };

  useEffect(() => refresh(slug), [slug]);

  const choose = (s: string) => {
    rememberDistrict(s);
    setSlug(s);
  };

  // One way to move between the four sections, also from the AWS page (which clears its #aws)
  const navTo = (v: View) => {
    if (awsPage) { history.replaceState(null, '', location.pathname + location.search); setHash(''); }
    if (v === 'home') { if (view !== 'home') goHome(); }
    else setNav({ view: v, sub: 'sos' });
    window.scrollTo(0, 0);
  };
  const bottomBar = (
      <nav className="bottom-bar" aria-label="Main">
      <button className={!awsPage && view === 'home' ? 'on' : ''} aria-current={!awsPage && view === 'home' ? 'page' : undefined} onClick={() => navTo('home')}><House size={22} aria-hidden="true" />Home</button>
      <button className={view === 'plan' ? 'on' : ''} aria-current={view === 'plan' ? 'page' : undefined} onClick={() => navTo('plan')}><Map size={22} aria-hidden="true" />Plan</button>
      <button className={view === 'travel' ? 'on' : ''} aria-current={view === 'travel' ? 'page' : undefined} onClick={() => navTo('travel')}><Car size={22} aria-hidden="true" />Travelling</button>
      <button className={`bb-sos ${view === 'stranded' ? 'on' : ''}`} aria-current={view === 'stranded' ? 'page' : undefined} onClick={() => navTo('stranded')}><span className="bb-emoji" aria-hidden="true">🆘</span>Stranded</button>
    </nav>
  );

  return (
    <div className="app">
      <EmergencyBar />

      <header className={view !== 'home' && !relay && !track && !awsPage ? 'header header-compact' : 'header'}>
        <h1>SnowHelp</h1>
        <p>{relay ? 'SOS message relay' : track ? 'Live location shared with you' : awsPage ? 'How this runs on AWS' : 'Is my hill road safe today?'}</p>
        {view === 'home' && !relay && !track && !awsPage && (
          <p className="header-note">India has no live feed of road closures for hill districts, so SnowHelp reads official avalanche warnings and live traffic instead.</p>
        )}
      </header>

      {relay ? (
        <RelayPage data={relay} />
      ) : awsPage ? (
        <>
        <main className="trip-wrap">
          <AwsPage onClose={() => { history.replaceState(null, '', location.pathname + location.search); setHash(''); }} />
        </main>
        {bottomBar}
        </>
      ) : track ? (
        <TrackPage id={track[1]} viewKey={track[2]} />
      ) : (
      <>
      {!online && <div className="offline-banner" role="status">You are offline. Showing saved information.</div>}

      {view === 'home' ? (
        <HomeScreen
          onGo={(p) => go(p)}
          tripActive={!!saved && saved.trip.status !== 'safe'}
          sosActive={!!loadCurrent()}
          onNumbers={() => go('stranded', 'numbers')}
          onWalkthrough={() => setTour(true)}
          onSurvive={() => go('stranded', 'survive')}
          slug={slug || null}
          onChoose={choose}
          onPick={(s) => { choose(s); go('plan'); }}
          onOpen={(p, sub, row) => { if (row) focusRow(row); go(p, sub ?? 'sos'); }}
        />
      ) : (
      <>
      <div className="screen-head" role="region" aria-labelledby="screen-title">
        <button className="back-btn" onClick={goHome} aria-label="Back to home">‹ Home</button>
        <h2 className="screen-title" id="screen-title">
          {view === 'plan' ? 'Plan my trip' : view === 'travel' ? 'I’m travelling now' : <Bi en="I’m stranded" hi="मुझे मदद चाहिए" inline />}
        </h2>
      </div>

      {view === 'stranded' && (sub === 'sos' || sub === 'survive' || sub === 'numbers') && (
        <nav className="seg seg-wide" aria-label="Stranded help">
          <button className={sub === 'sos' ? 'on' : ''} aria-current={sub === 'sos' ? 'page' : undefined} onClick={() => { setSub('sos'); window.scrollTo(0, 0); }}><Bi en="Send SOS" hi="SOS भेजें" /></button>
          <button className={sub === 'survive' ? 'on' : ''} aria-current={sub === 'survive' ? 'page' : undefined} onClick={() => { setSub('survive'); window.scrollTo(0, 0); }}><Bi en="Stay safe" hi="सुरक्षित रहें" /></button>
          <button className={sub === 'numbers' ? 'on' : ''} aria-current={sub === 'numbers' ? 'page' : undefined} onClick={() => { setSub('numbers'); window.scrollTo(0, 0); }}><Bi en="Numbers" hi="नंबर" /></button>
        </nav>
      )}

      {view === 'stranded' && sub === 'nearby' ? (
        <main className="trip-wrap">
          <FeatureBoundary name="Phone to phone">
            <NearbyScreen
              joinCode={p2pJoin ? decodeURIComponent(p2pJoin[1]) : undefined}
              onClose={() => { if (p2pJoin) history.replaceState(null, '', location.pathname); setSub('sos'); }}
            />
          </FeatureBoundary>
        </main>
      ) : view === 'stranded' && sub === 'ble' ? (
        <main className="trip-wrap">
          <FeatureBoundary name="Bluetooth">
            <BleScreen onClose={() => setSub('sos')} />
          </FeatureBoundary>
        </main>
      ) : view === 'stranded' && sub === 'sos' ? (
        <main className="trip-wrap sos-wrap">
          <StrandedScreen online={online} />
          {(isOn('p2p') || isOn('ble')) && (
            <section className="card section">
              <h2><Bi en="No signal, someone nearby?" hi="नेटवर्क नहीं, पास में कोई है?" /></h2>
              {isOn('p2p') && (
                <button className="btn btn-wide" onClick={() => setSub('nearby')}>Phone to phone over a hotspot</button>
              )}
              {isOn('ble') && (
                <button className="btn btn-wide btn-ghost" onClick={() => setSub('ble')}>Bluetooth (experimental)</button>
              )}
            </section>
          )}
        </main>
      ) : view === 'stranded' && sub === 'survive' ? (
        <main className="trip-wrap">
          <SurvivalScreen />
        </main>
      ) : view === 'stranded' ? (
        <main className="trip-wrap">
          <NearbyHelp data={load.state === 'ready' ? load.status.nearby : slug ? undefined : null} district={load.state === 'ready' ? load.status.district : null} />
          <NumbersScreen />
        </main>
      ) : view === 'travel' ? (
        <main className="trip-wrap">
          {slug && <SignalWarning slug={slug} compact />}
          <TripScreen
            saved={saved}
            online={online}
            destination={load.state === 'ready' ? `${load.status.district}, ${load.status.state}` : ''}
            district={slug}
            onChange={updateTrip}
          />
          <section className="card section">
            <h2>Stuck in a jam or in snow?</h2>
            <p className="small">How long your fuel keeps you warm, a carbon monoxide timer for the engine, and what to do while you wait.</p>
            <button className="btn btn-wide btn-ghost" onClick={() => go('stranded', 'survive')}>Open stay-safe tools</button>
          </section>
        </main>
      ) : (
      <main className="layout">
        <div className="col-main">
        <DistrictPicker districts={districts} value={slug} onChange={choose} error={districtsError} />
        {load.state === 'idle' && <p className="hint">Pick the district you are travelling to.</p>}
        {load.state === 'loading' && <div className="card loading">Checking official sources…</div>}
        {load.state === 'error' && (
          <div className="card error" role="alert">
            <strong>Couldn't load the status.</strong>
            <p>{load.message}</p>
            <button className="btn" onClick={() => refresh(slug)}>
              Try again
            </button>
          </div>
        )}
        {load.state === 'ready' && (
          <VerdictCard
            status={load.status}
            savedAt={load.savedAt}
            offline={load.offline || !online}
            onRefresh={() => refresh(slug)}
          />
        )}
        {load.state === 'ready' && online && (
          <div className="listen-row" role="group" aria-label="Listen to the verdict">
            <span className="listen-label">Read aloud (Amazon Polly)</span>
            <SpeakButton url={speakUrl({ what: 'verdict', district: slug, lang: 'en' })} label="Listen" lang="en" />
            <SpeakButton url={speakUrl({ what: 'verdict', district: slug, lang: 'hi' })} label="हिंदी में सुनें" lang="hi" />
          </div>
        )}
        </div>
        <div className="col-side">
        {slug && load.state === 'ready' && (
          <div className="tools-head">
            <span className="tools-head-title">Tools for this trip</span>
            <button className="link-btn" onClick={() => setExpandAll((x) => !x)} aria-pressed={expandAll}>{expandAll ? 'Close all' : 'Open all'}</button>
          </div>
        )}
        {slug && load.state !== 'error' && (
          <Collapse id="leave" icon={<Clock size={20} />} tone="indigo" title="When should I leave?" summary="The safest time to set off, from the forecast" open>
            <TripPlanner slug={slug} online={online} point={load.state === 'ready' ? load.status.ref_point ?? null : null} />
          </Collapse>
        )}
        {load.state === 'ready' && (() => {
          const ww = load.status.weather_warnings;
          const n = ww?.items.length ?? 0;
          return (
            <Collapse id="warnings" icon={<TriangleAlert size={20} />} tone={n ? 'amber' : 'grey'} title="Official weather warnings"
              summary={ww === undefined ? 'Not available yet' : `${n ? `${n} in force` : 'None in force'} · IMD via NDMA SACHET${ww ? ` · checked ${new Date(ww.fetched_at).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' })}` : ''}`} open>
              <WeatherWarnings data={ww} district={load.status.district} />
            </Collapse>
          );
        })()}
        {load.state === 'ready' && (() => {
          const nb = load.status.nearby;
          const near = nb?.places.length ? Math.min(...nb.places.map((p) => p.distance_km)) : null;
          return (
            <Collapse id="nearby" open={expandAll} icon={<Hospital size={20} />} tone="red" title={<Bi en="Nearest help" hi="सबसे पास मदद" inline />}
              summary={!nb ? 'Not looked up yet' : nb.places.length ? `Hospitals, police and fuel · nearest ${near! < 1 ? 'under 1 km' : `${near!.toFixed(0)} km`} away · saved offline` : 'Nothing found within reach · call 112'}>
              <NearbyHelp data={nb} district={load.status.district} />
            </Collapse>
          );
        })()}
        {load.state === 'ready' && load.status.ref_point && (
          <Collapse id="space" open icon={<Satellite size={20} />} tone="blue" title="Snow from space" summary="NASA satellite snow picture · Source: NASA GIBS">
            <SnowFromSpace lat={load.status.ref_point.lat} lon={load.status.ref_point.lon} place={load.status.ref_point.name} online={online} />
          </Collapse>
        )}
        {load.state === 'ready' && (
          <Collapse id="signal" open={expandAll} icon={<RadioTower size={20} />} tone="grey" title="Where you may lose signal" summary="Mobile coverage on the roads here">
            <SignalWarning slug={slug} />
          </Collapse>
        )}
        {load.state === 'ready' && isOn('crowdReports') && (
          <Collapse id="reports" open={expandAll} icon={<Users size={20} />} tone="green" title="What other travellers say" summary="Unverified reports from the last 24 hours">
            <FeatureBoundary name="Traveller reports">
              <CrowdReports slug={slug} online={online} />
            </FeatureBoundary>
          </Collapse>
        )}
        {load.state === 'ready' && isOn('routeAlerts') && (
          <Collapse id="alerts" open={expandAll} icon={<BellRing size={20} />} tone="indigo" title="Email me if this changes" summary="An email when the verdict for this road changes">
            <FeatureBoundary name="Email alerts">
              <RouteAlerts slug={slug} districtName={load.status.district} online={online} />
            </FeatureBoundary>
          </Collapse>
        )}
        </div>
      </main>
      )}
      </>
      )}

      {bottomBar}
      {tour && tourReady && <Walkthrough onDone={() => setTour(false)} />}
      </>
      )}

      <footer className="footer">
        <p>
          <strong>SnowHelp is not an emergency service.</strong> Mountain conditions change fast. Always follow local
          police and district administration instructions. In an emergency call <a href="tel:112">112</a>.
        </p>
        <p className="credits">
          Avalanche warnings: DGRE (DRDO), via the DGRE bulletin and NDMA SACHET alerts. Weather data by{' '}
          <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">
            Open-Meteo.com
          </a>{' '}
          (CC BY 4.0). Weather warnings: NDMA SACHET. Satellite pictures: NASA GIBS. <a href="#aws">How this runs on AWS</a> · <a href="https://github.com/Repo-pr/SnowHelp/blob/main/docs/PRIVACY.md" target="_blank" rel="noreferrer">What we store</a>.
        </p>
      </footer>
    </div>
  );
}
