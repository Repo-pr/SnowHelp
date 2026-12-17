import { useEffect, useRef, useState } from 'react';
import { fetchDistricts, fetchStatus, lastDistrict, loadTrip, rememberDistrict, storeTrip, tripApi, type SavedTrip } from './api';
import { TripScreen } from './components/TripScreen';
import { TrackPage } from './components/TrackPage';
import { StrandedScreen } from './components/StrandedScreen';
import { NumbersScreen } from './components/NumbersScreen';
import { SurvivalScreen } from './components/SurvivalScreen';
import { SignalWarning } from './components/SignalWarning';
import { RelayPage } from './components/RelayPage';
import { loadCurrent, relayDataFromHash } from './lib/distress';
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
  useEffect(() => {
    const h = () => setHash(location.hash);
    window.addEventListener('hashchange', h);
    return () => window.removeEventListener('hashchange', h);
  }, []);
  const track = hash.match(/^#track=([0-9a-f-]{36})\.([A-Za-z0-9_-]+)$/);
  const relay = relayDataFromHash(hash);
  const p2pJoin = hash.match(/^#p2p=(.+)$/);
  const awsPage = hash === '#aws';

  const [tab, setTab] = useState<'roads' | 'trip' | 'sos' | 'survive' | 'numbers' | 'nearby' | 'ble'>(() =>
    p2pJoin && isOn('p2p') ? 'nearby' : loadCurrent() ? 'sos' : loadTrip()?.trip.status === 'active' ? 'trip' : 'roads',
  );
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

  return (
    <div className="app">
      <EmergencyBar />

      <header className="header">
        <h1>SnowHelp</h1>
        <p>{relay ? 'SOS message relay' : track ? 'Live location shared with you' : awsPage ? 'How this runs on AWS' : 'Is my hill road safe today?'}</p>
      </header>

      {relay ? (
        <RelayPage data={relay} />
      ) : awsPage ? (
        <main className="trip-wrap">
          <AwsPage onClose={() => { history.replaceState(null, '', location.pathname + location.search); setHash(''); }} />
        </main>
      ) : track ? (
        <TrackPage id={track[1]} viewKey={track[2]} />
      ) : (
      <>
      <nav className="tabs" aria-label="Sections">
        <button className={tab === 'roads' ? 'on' : ''} onClick={() => setTab('roads')} aria-current={tab === 'roads'}>
          Roads
        </button>
        <button className={tab === 'trip' ? 'on' : ''} onClick={() => setTab('trip')} aria-current={tab === 'trip'}>
          My trip{saved && saved.trip.status !== 'safe' && <span className="dot" aria-label="(active)" />}
        </button>
        <button className={`tab-sos ${tab === 'sos' || tab === 'nearby' || tab === 'ble' ? 'on' : ''}`} onClick={() => setTab('sos')} aria-current={tab === 'sos'}>
          SOS
        </button>
        <button className={tab === 'survive' ? 'on' : ''} onClick={() => setTab('survive')} aria-current={tab === 'survive'}>
          Survive
        </button>
        <button className={tab === 'numbers' ? 'on' : ''} onClick={() => setTab('numbers')} aria-current={tab === 'numbers'}>
          Numbers
        </button>
      </nav>

      {!online && <div className="offline-banner">You are offline. Showing saved information.</div>}

      {tab === 'nearby' ? (
        <main className="trip-wrap">
          <FeatureBoundary name="Phone to phone">
            <NearbyScreen
              joinCode={p2pJoin ? decodeURIComponent(p2pJoin[1]) : undefined}
              onClose={() => { if (p2pJoin) history.replaceState(null, '', location.pathname); setTab('sos'); }}
            />
          </FeatureBoundary>
        </main>
      ) : tab === 'ble' ? (
        <main className="trip-wrap">
          <FeatureBoundary name="Bluetooth">
            <BleScreen onClose={() => setTab('sos')} />
          </FeatureBoundary>
        </main>
      ) : tab === 'sos' ? (
        <main className="trip-wrap sos-wrap">
          <StrandedScreen online={online} />
          {(isOn('p2p') || isOn('ble')) && (
            <section className="card section">
              <h2>No signal, someone nearby?</h2>
              {isOn('p2p') && (
                <button className="btn btn-wide" onClick={() => setTab('nearby')}>Phone to phone over a hotspot</button>
              )}
              {isOn('ble') && (
                <button className="btn btn-wide btn-ghost" onClick={() => setTab('ble')}>Bluetooth (experimental)</button>
              )}
            </section>
          )}
        </main>
      ) : tab === 'survive' ? (
        <main className="trip-wrap">
          <SurvivalScreen />
        </main>
      ) : tab === 'numbers' ? (
        <main className="trip-wrap">
          <NumbersScreen />
        </main>
      ) : tab === 'trip' ? (
        <main className="trip-wrap">
          {slug && <SignalWarning slug={slug} compact />}
          <TripScreen
            saved={saved}
            online={online}
            destination={load.state === 'ready' ? `${load.status.district}, ${load.status.state}` : ''}
            district={slug}
            onChange={updateTrip}
          />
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
        {load.state === 'ready' && isOn('crowdReports') && (
          <FeatureBoundary name="Traveller reports">
            <CrowdReports slug={slug} online={online} />
          </FeatureBoundary>
        )}
        </div>

        {slug && load.state !== 'error' && (
          <div className="col-side">
            <TripPlanner slug={slug} online={online} />
            {load.state === 'ready' && <SignalWarning slug={slug} />}
            {load.state === 'ready' && isOn('routeAlerts') && (
              <FeatureBoundary name="Email alerts">
                <RouteAlerts slug={slug} districtName={load.status.district} online={online} />
              </FeatureBoundary>
            )}
          </div>
        )}
      </main>
      )}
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
          (CC BY 4.0). <a href="#aws">How this runs on AWS</a>.
        </p>
      </footer>
    </div>
  );
}
