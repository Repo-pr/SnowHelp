import { Bi } from './Bi';
import { useCallback, useEffect, useRef, useState } from 'react';
import { mapsLink, messageText, parseRelay, probeDistress, sendDistress } from '../lib/distress';

// Looks at the phone's own connection state every half second (free, no data used).
// A real request to SnowHelp goes out at most every 3 seconds while it keeps failing,
// so a weak or captive connection doesn't flood the server or drain the battery.
const CHECK_EVERY_MS = 500;
const NET_RETRY_MS = 3_000;

type State =
  | { kind: 'waiting'; checkedAt: number | null } // no internet yet, checking every half second
  | { kind: 'sending' }
  | { kind: 'done'; note: string }
  | { kind: 'error'; note: string };

/**
 * Opened by someone who scanned a stranded person's QR code. The SOS is packed in the link,
 * so this page shows it with no internet (on a phone that has used SnowHelp before). It keeps
 * checking for internet and, as soon as there is some, sends the SOS to the stranded person's
 * own contacts by email: they chose that when they pressed "I'm stranded". Emergency services
 * are never contacted automatically; the Call 112 button is always the helper's own tap.
 */
export function RelayPage({ data }: { data: string }) {
  const p = parseRelay(data);
  const [state, setState] = useState<State>({ kind: 'waiting', checkedAt: null });
  const busy = useRef(false);
  const lastNet = useRef(0);

  const attempt = useCallback(async (force = false) => {
    if (!p || busy.current) return;
    if (!navigator.onLine) {
      setState({ kind: 'waiting', checkedAt: Date.now() });
      return;
    }
    if (!force && Date.now() - lastNet.current < NET_RETRY_MS) return;
    busy.current = true;
    lastNet.current = Date.now();
    try {
      const probe = await probeDistress(p.id);
      if (probe === 'offline') {
        setState({ kind: 'waiting', checkedAt: Date.now() });
        return;
      }
      if (probe === 'received') {
        setState({ kind: 'done', note: 'SnowHelp already has this SOS, so their contacts have it. Thank you.' });
        return;
      }
      setState({ kind: 'sending' });
      const r = await sendDistress(p);
      if (r.ok) setState({ kind: 'done', note: r.body.duplicate ? 'SnowHelp already had this SOS. Thank you.' : r.body.note ?? 'Sent.' });
      else setState({ kind: 'error', note: r.body.error ?? `SnowHelp answered with error ${r.status}. It will try again.` });
    } catch {
      setState({ kind: 'waiting', checkedAt: Date.now() });
    } finally {
      busy.current = false;
    }
  }, [p?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Check now, every half second, and the moment the phone says it is back online
  useEffect(() => {
    if (state.kind === 'done') return;
    void attempt(true);
    const t = setInterval(() => void attempt(), CHECK_EVERY_MS);
    const on = () => void attempt(true);
    window.addEventListener('online', on);
    return () => {
      clearInterval(t);
      window.removeEventListener('online', on);
    };
  }, [attempt, state.kind === 'done']); // eslint-disable-line react-hooks/exhaustive-deps

  if (!p) return <main className="trip-wrap"><div className="card error"><p>This SOS code could not be read.</p></div></main>;
  const loc = p.location;

  return (
    <main className="trip-wrap">
      <section className="card">
        <div className="trip-banner v-closed">
          <div className="plan-label"><Bi en="SOMEONE NEEDS HELP" hi="किसी को मदद चाहिए" /></div>
          <div>{p.name} pressed “I’m stranded” and showed you this code.</div>
        </div>

        <div className="section" role="status" aria-live="polite">
          {state.kind === 'waiting' && (
            <p>
              <strong><Bi en="No internet on this phone yet." hi="इस फ़ोन में अभी इंटरनेट नहीं है। यह पेज खुला रखें।" /></strong> Keep this page open and drive on. It checks every half second and
              sends this SOS to their contacts by email the moment it can.
              {state.checkedAt && <span className="small muted"> Last checked {new Date(state.checkedAt).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' })}.</span>}
            </p>
          )}
          {state.kind === 'sending' && <p><strong>Internet found. Sending their SOS…</strong></p>}
          {state.kind === 'done' && <p><strong>✓ Their SOS has reached SnowHelp.</strong> {state.note}</p>}
          {state.kind === 'error' && <p className="error-text">{state.note}</p>}
        </div>

        <div className="section">
          <a className="btn btn-call" href="tel:112"><Bi en="📞 Call 112 and read them this" hi="112 पर कॉल करें और यह संदेश पढ़कर सुनाएँ" /></a>
          <pre className="sms-text">{messageText(p)}</pre>
          {loc && (
            <p className="row-links">
              <a className="btn btn-small" href={mapsLink(loc.lat, loc.lon)} target="_blank" rel="noreferrer">Open their spot in Google Maps</a>
            </p>
          )}
        </div>

        {state.kind === 'done' && (
          <div className="section">
            <h2>What next</h2>
            <p className="small">Please still call 112 and tell them where you saw {p.name}. SnowHelp is not an emergency service.</p>
            <p className="row-links">
              <a className="btn btn-small btn-ghost" href="/">Open SnowHelp road status</a>
            </p>
          </div>
        )}

        {state.kind !== 'done' && (
          <div className="section">
            <button className="btn btn-small btn-ghost" onClick={() => void attempt(true)} disabled={state.kind === 'sending'}>Check for internet now</button>
            <p className="source">Sends only their message to the email contacts they saved. Nothing about you is sent.</p>
          </div>
        )}
      </section>
    </main>
  );
}
