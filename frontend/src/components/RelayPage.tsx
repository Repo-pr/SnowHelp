import { useCallback, useEffect, useRef, useState } from 'react';
import { mapsLink, messageText, parseRelay, probeDistress, sendDistress } from '../lib/distress';

const CHECK_EVERY_MS = 10_000;

type State =
  | { kind: 'waiting'; checkedAt: number | null } // no internet yet, checking every 10 s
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

  const attempt = useCallback(async () => {
    if (!p || busy.current) return;
    busy.current = true;
    try {
      const probe = navigator.onLine ? await probeDistress(p.id) : 'offline';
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

  // Check now, every 10 seconds, and the moment the phone says it is back online
  useEffect(() => {
    if (state.kind === 'done') return;
    void attempt();
    const t = setInterval(() => void attempt(), CHECK_EVERY_MS);
    const on = () => void attempt();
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
          <div className="plan-label">SOMEONE NEEDS HELP</div>
          <div>{p.name} pressed “I’m stranded” and showed you this code.</div>
        </div>

        <div className="section" role="status" aria-live="polite">
          {state.kind === 'waiting' && (
            <p>
              <strong>No internet on this phone yet.</strong> Keep this page open and drive on. It checks every 10 seconds and
              sends this SOS to their contacts by email the moment it can.
              {state.checkedAt && <span className="small muted"> Last checked {new Date(state.checkedAt).toLocaleTimeString()}.</span>}
            </p>
          )}
          {state.kind === 'sending' && <p><strong>Internet found. Sending their SOS…</strong></p>}
          {state.kind === 'done' && <p><strong>✓ Their SOS has reached SnowHelp.</strong> {state.note}</p>}
          {state.kind === 'error' && <p className="error-text">{state.note}</p>}
        </div>

        <div className="section">
          <a className="btn btn-call" href="tel:112">📞 Call 112 and read them this</a>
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
            <button className="btn btn-small btn-ghost" onClick={() => void attempt()} disabled={state.kind === 'sending'}>Check for internet now</button>
            <p className="source">Sends only their message to the email contacts they saved. Nothing about you is sent.</p>
          </div>
        )}
      </section>
    </main>
  );
}
