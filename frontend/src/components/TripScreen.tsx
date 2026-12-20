import { Suspense, lazy, useEffect, useState } from 'react';
import { loadTrip, storeTrip, tripApi, type SavedTrip } from '../api';
import type { ContactState, Trip } from '../types';
import { currentPosition } from '../location';

const MapView = lazy(() => import('./MapView'));

const GRACE = [5, 15, 30, 45, 60, 90, 120];
/** ?test=1 in the address: a 1-minute grace and an ETA 2 minutes ahead, so the switch can be tested quickly. */
export const testMode = () => typeof location !== 'undefined' && new URLSearchParams(location.search).get('test') === '1';
const fmt = (iso: string) =>
  new Date(iso).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'short', hour: 'numeric', minute: '2-digit' });

function localInput(ms: number) {
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

function left(ms: number) {
  if (ms <= 0) return 'now';
  const m = Math.ceil(ms / 60_000);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
}

const STATE_TEXT: Record<ContactState, string> = {
  confirmed: '✓ Will receive alerts',
  pending: '⏳ Has not confirmed yet: they must open the email from “AWS Notifications” and click “Confirm subscription”',
  not_subscribed: '✕ Not subscribed (they may have unsubscribed)',
};

// ---------------- start screen ----------------
function StartTrip({ destination, district, onStarted }: { destination: string; district: string; onStarted: (t: SavedTrip) => void }) {
  const [name, setName] = useState(() => localStorage.getItem('snowhelp:name') ?? '');
  const [dest, setDest] = useState(destination);
  const test = testMode();
  const [eta, setEta] = useState(() => localInput(Date.now() + (test ? 2 * 60_000 : 3 * 3_600_000)));
  const [grace, setGrace] = useState(test ? 1 : 30);
  const [contacts, setContacts] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('snowhelp:contacts') ?? '') as { email: string; phone: string }[];
    } catch {
      return [{ email: '', phone: '' }];
    }
  });
  const [shareLoc, setShareLoc] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [badEmail, setBadEmail] = useState<number | null>(null);

  useEffect(() => setDest(destination), [destination]);

  const setC = (i: number, k: 'email' | 'phone', v: string) =>
    setContacts((cs) => cs.map((c, j) => (j === i ? { ...c, [k]: v } : c)));

  const start = async () => {
    // Check the contacts here first, so the message is instant and the field is highlighted
    const problem = contactProblem(contacts);
    if (problem) {
      setErr(problem.msg);
      setBadEmail(problem.index);
      window.setTimeout(() => (document.getElementById(`trip-email-${problem.index}`) as HTMLInputElement | null)?.focus(), 0);
      return;
    }
    setBadEmail(null);
    setBusy(true);
    setErr(null);
    try {
      const location = shareLoc ? await currentPosition() : null;
      const list = contacts.filter((c) => c.email.trim());
      const res = await tripApi.start({
        name, destination: dest, district, eta: new Date(eta).toISOString(), grace_minutes: grace,
        contacts: list.map((c) => ({ email: c.email.trim(), ...(c.phone.trim() ? { phone: c.phone.trim() } : {}) })),
        ...(location ? { location } : {}),
      });
      localStorage.setItem('snowhelp:name', name);
      localStorage.setItem('snowhelp:contacts', JSON.stringify(list));
      onStarted({ trip: res.trip, token: res.token, contacts: res.contacts, syncedAt: new Date().toISOString() });
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card start-trip">
      <div className="section">
        <h2>Start a trip</h2>
        <p className="small">
          Tell SnowHelp when you expect to arrive. If you don’t press <strong>I’m safe</strong> by then (plus a grace
          period), we email your contacts your last known location.
        </p>
        {test && (
          <p className="small" role="note">
            <strong>Test mode:</strong> arrival is set 2 minutes ahead with a 1-minute wait, so the alert email goes out within about 7 minutes.
          </p>
        )}
        <div className="form">
          <div className="start-details">
          <label>
            Your name
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="So contacts know who it is" maxLength={60} />
          </label>
          <label>
            Going to
            <input value={dest} onChange={(e) => setDest(e.target.value)} maxLength={80} />
          </label>
          <div className="two">
            <label>
              I expect to arrive by
              <input type="datetime-local" value={eta} onChange={(e) => setEta(e.target.value)} />
            </label>
            <label>
              Then wait
              <select value={grace} onChange={(e) => setGrace(Number(e.target.value))}>
                {(test ? [1, ...GRACE] : GRACE).map((g) => (
                  <option key={g} value={g}>
                    {g} min{g === 1 ? ' (test)' : g === 5 ? ' (demo)' : ''}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label className="check">
            <input type="checkbox" checked={shareLoc} onChange={(e) => setShareLoc(e.target.checked)} />
            Share my location with my contacts if I go silent
          </label>
          </div>

          <fieldset>
            <legend>Who should we alert?</legend>
            {contacts.map((c, i) => (
              <div className="contact-row" key={i}>
                <input
                  id={`trip-email-${i}`}
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  placeholder="Email (required)"
                  aria-label={`Contact ${i + 1} email (required)`}
                  aria-invalid={badEmail === i}
                  aria-describedby={badEmail === i ? 'trip-err' : undefined}
                  className={badEmail === i ? 'field-error' : undefined}
                  value={c.email}
                  onChange={(e) => { setC(i, 'email', e.target.value); if (badEmail === i) { setBadEmail(null); setErr(null); } }}
                />
                <input type="tel" placeholder="Phone, e.g. +919876543210 (optional)" value={c.phone} onChange={(e) => setC(i, 'phone', e.target.value)} />
              </div>
            ))}
            {contacts.length < 50 && (
              <button type="button" className="btn btn-ghost" onClick={() => setContacts((cs) => [...cs, { email: '', phone: '' }])}>
                + Add contact
              </button>
            )}
            <p className="source">
              Alerts go by email. Each contact gets one email from “AWS Notifications” and must click{' '}
              <em>Confirm subscription</em> once, or they will not receive alerts. Phone numbers are used by the SMS
              button in this app; SnowHelp’s server cannot send SMS.
            </p>
          </fieldset>
        </div>
        {err && <p id="trip-err" className="error-text small" role="alert">{err}</p>}
        <button className="btn btn-wide" onClick={start} disabled={busy}>
          {busy ? 'Starting…' : 'Start trip'}
        </button>
      </div>
    </section>
  );
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** First contact problem: none given, or an email that doesn't look valid. Checked before anything goes to the server. */
export function contactProblem(cs: { email: string }[]): { index: number; msg: string } | null {
  const filled = cs.map((c, i) => ({ e: c.email.trim(), i })).filter((x) => x.e);
  if (!filled.length) return { index: 0, msg: 'Add at least 1 contact email, so someone is told if you don’t check in.' };
  const bad = filled.find((x) => !EMAIL_RE.test(x.e));
  if (bad) return { index: bad.i, msg: `“${bad.e}” doesn’t look like an email address. Check it, for example name@gmail.com.` };
  return null;
}

// ---------------- active trip ----------------
function ActiveTrip({ saved, online, onChange }: { saved: SavedTrip; online: boolean; onChange: (t: SavedTrip | null) => void }) {
  const { trip, token, contacts } = saved;
  const [now, setNow] = useState(Date.now());
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [late, setLate] = useState(false);
  const [newEta, setNewEta] = useState(() => localInput(Math.max(Date.now(), Date.parse(trip.eta)) + 3_600_000));

  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 15_000);
    return () => window.clearInterval(t);
  }, []);

  // Live position on the map while this screen is open. Only if location is already
  // allowed (so it never pops a permission prompt on its own); else a button asks.
  const [me, setMe] = useState<{ lat: number; lon: number; accuracy_m: number } | null>(null);
  const [watching, setWatching] = useState(false);
  const watch = () => {
    if (!('geolocation' in navigator)) return;
    setWatching(true);
    const id = navigator.geolocation.watchPosition(
      (p) => setMe({ lat: p.coords.latitude, lon: p.coords.longitude, accuracy_m: Math.round(p.coords.accuracy) }),
      () => setWatching(false),
      { enableHighAccuracy: true, maximumAge: 30_000 },
    );
    return () => navigator.geolocation.clearWatch(id);
  };
  useEffect(() => {
    let stop: (() => void) | undefined;
    navigator.permissions
      ?.query({ name: 'geolocation' as PermissionName })
      .then((p) => {
        if (p.state === 'granted') stop = watch();
      })
      .catch(() => {});
    return () => stop?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const trackUrl = trip.viewKey ? `${location.origin}/#track=${trip.tripId}.${trip.viewKey}` : null;
  const [copied, setCopied] = useState(false);
  const shareLink = async () => {
    if (!trackUrl) return;
    const text = `My live location on SnowHelp while I travel to ${trip.destination}:`;
    try {
      if (navigator.share) await navigator.share({ title: 'SnowHelp live location', text, url: trackUrl });
      else {
        await navigator.clipboard.writeText(`${text} ${trackUrl}`);
        setCopied(true);
      }
    } catch {
      /* user closed the share sheet */
    }
  };

  const act = async (label: string, fn: () => Promise<Partial<SavedTrip>>) => {
    setBusy(label);
    setErr(null);
    try {
      onChange({ ...saved, ...(await fn()), syncedAt: new Date().toISOString() });
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const safe = () => act('safe', async () => ({ trip: (await tripApi.safe(trip.tripId, token)).trip }));
  const sendLocation = () =>
    act('loc', async () => {
      const location = await currentPosition();
      return { trip: (await tripApi.checkIn(trip.tripId, token, location ? { location } : {})).trip };
    });
  const extend = () =>
    act('late', async () => {
      const r = await tripApi.checkIn(trip.tripId, token, { new_eta: new Date(newEta).toISOString() });
      setLate(false);
      return { trip: r.trip };
    });
  const refresh = () => act('refresh', async () => tripApi.get(trip.tripId, token));

  const msLeft = Date.parse(trip.deadline) - now;
  const loc = trip.lastKnownLocation;

  if (trip.status === 'safe') {
    return (
      <section className="card">
        <div className="trip-banner v-open">
          <div className="plan-label">TRIP ENDED</div>
          <div>You pressed “I’m safe” at {fmt(trip.endedAt ?? new Date().toISOString())}. No alert will be sent.</div>
        </div>
        <div className="section">
          <button className="btn btn-wide" onClick={() => onChange(null)}>
            Start a new trip
          </button>
        </div>
      </section>
    );
  }

  const alerted = trip.status === 'alerted' || trip.status === 'alerting';
  return (
    <section className="card trip-active">
      {alerted ? (
        <div className="trip-banner v-closed ta-banner" role="alert">
          <div className="plan-label">ALERT SENT</div>
          <div>
            Your contacts were emailed{trip.alertedAt ? ` at ${fmt(trip.alertedAt)}` : ''} with your last known location. If you
            are safe, press the button below so they get an all-clear.
          </div>
        </div>
      ) : (
        <div className={`trip-banner ta-banner ${msLeft < 30 * 60_000 ? 'v-caution' : 'v-navy'}`}>
          <div className="small">Trip to {trip.destination}</div>
          <div className="plan-label">{msLeft > 0 ? `Alert in ${left(msLeft)}` : 'Alert going out now'}</div>
          <div>
            At {fmt(trip.deadline)} (your ETA {fmt(trip.eta)} + {trip.graceMinutes} min), unless you press “I’m safe”.
          </div>
        </div>
      )}

      <div className="section ta-actions">
        <button className="btn btn-safe" onClick={safe} disabled={!!busy || !online}>
          {busy === 'safe' ? 'Sending…' : '✓ I’m safe: end trip'}
        </button>
        {!online && (
          <p className="small error-text">
            No signal. “I’m safe” needs a connection. If you are safe but cannot connect before {fmt(trip.deadline)},
            your contacts will get an alert; call or SMS them when you can.
          </p>
        )}
        {!alerted && (
          <>
            {late ? (
              <div className="two late">
                <label>
                  New arrival time
                  <input type="datetime-local" value={newEta} onChange={(e) => setNewEta(e.target.value)} />
                </label>
                <button className="btn" onClick={extend} disabled={!!busy || !online}>
                  {busy === 'late' ? 'Saving…' : 'Save'}
                </button>
              </div>
            ) : (
              <button className="btn btn-ghost" onClick={() => setLate(true)} disabled={!online}>
                Running late? Set a new arrival time
              </button>
            )}
          </>
        )}
        {err && <p className="error-text small" role="alert">{err}</p>}
      </div>

      <div className="section ta-map">
        <h2>Live map</h2>
        <Suspense fallback={<div className="map" style={{ height: 300 }} />}>
          <MapView trail={trip.trail ?? (loc ? [loc] : [])} current={me} />
        </Suspense>
        <p className="source">
          <span className="key-dot blue" /> You now{!me && ' (not shown)'} · <span className="key-dot red" /> last location sent
          to SnowHelp · <span className="key-line" /> your route so far
        </p>
        {!watching && (
          <button className="btn btn-small" onClick={() => watch()}>
            Show where I am
          </button>
        )}
        {trackUrl && (
          <>
            <button className="btn btn-ghost" onClick={shareLink}>
              {copied ? '✓ Link copied' : 'Share live location link'}
            </button>
            <p className="source">
              Anyone with this link can see your route and last location until you press “I’m safe”. It is also
              included in the alert email.
            </p>
          </>
        )}
      </div>

      <div className="section ta-loc">
        <h2>Last location sent</h2>
        {loc ? (
          <p>
            {fmt(loc.at)} ·{' '}
            <a href={`https://www.google.com/maps/search/?api=1&query=${loc.lat}%2C${loc.lon}`} target="_blank" rel="noreferrer">
              {loc.lat}, {loc.lon}
            </a>
            {loc.accuracy_m ? ` (±${loc.accuracy_m} m)` : ''}
          </p>
        ) : (
          <p className="muted">None yet.</p>
        )}
        <p className="source">
          While this app is open, it sends your location every 10 minutes and whenever signal returns. That only
          updates the location your contacts would see: it does not stop the alert. Only “I’m safe” or a new arrival
          time does.
        </p>
        <button className="btn btn-small" onClick={sendLocation} disabled={!!busy || !online}>
          {busy === 'loc' ? 'Sending…' : 'Send my location now'}
        </button>
      </div>

      <div className="section ta-contacts">
        <h2>Your contacts</h2>
        <ul className="contacts">
          {trip.contacts.map((c) => (
            <li key={c.email}>
              <strong>{c.email}</strong>
              <span className={`small state-${contacts[c.email] ?? 'pending'}`}>{STATE_TEXT[contacts[c.email] ?? 'pending']}</span>
            </li>
          ))}
        </ul>
        <button className="btn btn-small" onClick={refresh} disabled={!!busy || !online}>
          {busy === 'refresh' ? 'Checking…' : 'Check again'}
        </button>
      </div>

      <div className="section explain ta-explain">
        <h2>What happens if I go silent?</h2>
        <ol className="small">
          <li>At {fmt(trip.deadline)}, if you have not pressed “I’m safe”, SnowHelp’s server on AWS notices within 5 minutes.</li>
          <li>It emails each confirmed contact once: your name, destination, last known location with a map link, and advice to call 112 if they cannot reach you.</li>
          <li>This works even if your phone is off or has no signal: the server does it, not your phone.</li>
          <li>If you press “I’m safe” later, they get an all-clear email.</li>
        </ol>
        <p className="source">SnowHelp is not an emergency service. In an emergency call 112.</p>
      </div>
    </section>
  );
}

// ---------------- screen ----------------
export function TripScreen({
  saved, online, destination, district, onChange,
}: {
  saved: SavedTrip | null;
  online: boolean;
  destination: string;
  district: string;
  onChange: (t: SavedTrip | null) => void;
}) {
  return saved ? (
    <ActiveTrip saved={saved} online={online} onChange={onChange} />
  ) : (
    <StartTrip destination={destination} district={district} onStarted={onChange} />
  );
}

export { loadTrip, storeTrip };
export type { Trip };
