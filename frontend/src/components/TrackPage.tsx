import { Suspense, lazy, useEffect, useState } from 'react';
import { API_URL } from '../api';
import type { TrackView } from '../types';

const MapView = lazy(() => import('./MapView'));

const fmt = (iso: string) =>
  new Date(iso).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
function ago(iso: string) {
  const m = Math.round((Date.now() - Date.parse(iso)) / 60_000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.floor(m / 60);
  return h < 48 ? `${h} h ${m % 60} min ago` : `${Math.floor(h / 24)} days ago`;
}

/** The page a contact opens from the alert email: #track=<tripId>.<viewKey> */
export function TrackPage({ id, viewKey }: { id: string; viewKey: string }) {
  const [v, setV] = useState<TrackView | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [fetchedAt, setFetchedAt] = useState<string | null>(null);

  const load = () =>
    fetch(`${API_URL}/api/track/${encodeURIComponent(id)}?key=${encodeURIComponent(viewKey)}`, { signal: AbortSignal.timeout(10_000) })
      .then(async (r) => {
        const body = await r.json();
        if (!r.ok) throw new Error(body.error ?? `Error ${r.status}`);
        setV(body as TrackView);
        setErr(null);
        setFetchedAt(new Date().toISOString());
      })
      .catch((e: Error) => setErr(e.message));

  useEffect(() => {
    load();
    const t = window.setInterval(load, 60_000); // live: refresh every minute
    return () => window.clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, viewKey]);

  if (!v) {
    return <main className="trip-wrap"><div className="card loading">{err ?? 'Loading live location…'}</div></main>;
  }

  const loc = v.lastKnownLocation;
  const alerted = v.status === 'alerted' || v.status === 'alerting';
  return (
    <main className="trip-wrap">
      <section className="card trip-active">
        {v.status === 'safe' ? (
          <div className="trip-banner v-open ta-banner">
            <div className="plan-label">SAFE</div>
            <div>{v.name} pressed “I’m safe”{v.endedAt ? ` at ${fmt(v.endedAt)}` : ''}. The trip has ended.</div>
          </div>
        ) : alerted ? (
          <div className="trip-banner v-closed ta-banner" role="alert">
            <div className="plan-label">NOT CHECKED IN</div>
            <div>
              {v.name} was expected at {v.destination} by {fmt(v.eta)} and has not pressed “I’m safe”.
              {v.alertedAt ? ` Alert sent ${fmt(v.alertedAt)}.` : ''}
            </div>
          </div>
        ) : (
          <div className="trip-banner v-navy ta-banner">
            <div className="small">Live location</div>
            <div className="plan-label">{v.name}</div>
            <div>On the way to {v.destination}. Expected by {fmt(v.eta)}.</div>
          </div>
        )}

        {loc ? (
          <>
            <div className="section ta-map">
              <Suspense fallback={<div className="map" style={{ height: 340 }} />}>
                <MapView trail={v.trail} height={340} />
              </Suspense>
            </div>
            <div className="section ta-actions">
              <p>
                <strong>Last location:</strong> {loc.lat}, {loc.lon}
                {loc.accuracy_m ? ` (±${loc.accuracy_m} m)` : ''}, sent {fmt(loc.at)} ({ago(loc.at)})
              </p>
              <p className="row-links">
                <a className="btn btn-small" href={`https://www.google.com/maps/search/?api=1&query=${loc.lat}%2C${loc.lon}`} target="_blank" rel="noreferrer">
                  Open in Google Maps
                </a>
                <a className="btn btn-small" href={`https://www.google.com/maps/dir/?api=1&destination=${loc.lat}%2C${loc.lon}`} target="_blank" rel="noreferrer">
                  Directions
                </a>
              </p>
            </div>
          </>
        ) : (
          <p className="section muted ta-actions">{v.status === 'safe' ? 'Location is no longer shared.' : 'No location has been shared yet.'}</p>
        )}

        <div className="section ta-explain">
          {alerted && (
            <ol className="small">
              <li>Try calling {v.name}. Mountain roads often have no signal.</li>
              <li>If you cannot reach them, call <a href="tel:112">112</a> and give the location above.</li>
              <li>Do not drive into snowbound roads to search yourself.</li>
            </ol>
          )}
          <p className="source">
            {v.note} This page refreshes every minute{fetchedAt ? `; last checked ${ago(fetchedAt)}` : ''}.
            {err && <span className="error-text"> Could not refresh: {err}</span>}
          </p>
        </div>
      </section>
    </main>
  );
}
