import { useEffect, useState } from 'react';
import { fetchDistricts, fetchStatus, lastDistrict, rememberDistrict } from './api';
import type { DistrictSummary, Status } from './types';
import { EmergencyBar } from './components/EmergencyBar';
import { DistrictPicker } from './components/DistrictPicker';
import { VerdictCard } from './components/VerdictCard';
import { TripPlanner } from './components/TripPlanner';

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
        <p>Is my hill road safe today?</p>
      </header>

      {!online && <div className="offline-banner">You are offline. Showing saved information.</div>}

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
        </div>

        {slug && load.state !== 'error' && (
          <div className="col-side">
            <TripPlanner slug={slug} online={online} />
          </div>
        )}
      </main>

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
          (CC BY 4.0). Runs on AWS.
        </p>
      </footer>
    </div>
  );
}
