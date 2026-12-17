import { useEffect, useState } from 'react';
import { messageText, parseRelay, sendDistress } from '../lib/distress';

/** Opened by someone who scanned a stranded person's QR code (the "SnowHelp link" form). */
export function RelayPage({ data }: { data: string }) {
  const p = parseRelay(data);
  const [state, setState] = useState<'idle' | 'sending' | 'done' | 'error'>('idle');
  const [msg, setMsg] = useState('');
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);
  // Opened from this phone's saved copy of SnowHelp: a failed send is kept and sent later
  const canQueue = !!navigator.serviceWorker?.controller && 'SyncManager' in window;
  if (!p) return <main className="trip-wrap"><div className="card error"><p>This SOS code could not be read.</p></div></main>;
  const loc = p.location;
  const relay = async () => {
    setState('sending');
    try {
      const r = await sendDistress(p);
      setState(r.ok ? 'done' : 'error');
      setMsg(r.ok ? (r.body.duplicate ? 'SnowHelp already had this SOS (it was sent before). Thank you.' : r.body.note ?? 'Sent.') : r.body.error ?? `Error ${r.status}`);
    } catch {
      if (canQueue) {
        setState('done');
        setMsg('No internet here, so it is saved on this phone. It will send by itself when this phone gets signal, even if you close this page.');
      } else {
        setState('error');
        setMsg('No internet here. Drive on until you have signal and press the button again, or call 112 now.');
      }
    }
  };
  return (
    <main className="trip-wrap">
      <section className="card">
        <div className="trip-banner v-closed">
          <div className="plan-label">SOMEONE NEEDS HELP</div>
          <div>{p.name} pressed “I’m stranded” and showed you this code.</div>
        </div>
        {!online && (
          <div className="section">
            <p role="status"><strong>This phone has no internet.</strong> Everything below still works from this phone. {canQueue ? 'Tap the send button once and it goes out when you reach signal.' : 'Press the send button again when you reach signal.'}</p>
          </div>
        )}
        <div className="section">
          <a className="btn btn-call" href="tel:112">📞 Call 112 and read them this</a>
          <pre className="sms-text">{messageText(p)}</pre>
          {loc && (
            <p className="row-links">
              <a className="btn btn-small" href={`https://www.google.com/maps/search/?api=1&query=${loc.lat}%2C${loc.lon}`} target="_blank" rel="noreferrer">Open in Google Maps</a>
            </p>
          )}
        </div>
        <div className="section">
          <h2>Send it to their contacts</h2>
          <button className="btn btn-sos" onClick={relay} disabled={state === 'sending' || state === 'done'}>
            {state === 'sending' ? 'Sending…' : state === 'done' ? (online ? '✓ Sent' : '✓ Saved, sends when there is signal') : online ? 'Send this SOS through SnowHelp' : 'Send when this phone has signal'}
          </button>
          {msg && <p className={state === 'error' ? 'error-text small' : 'small'}>{msg}</p>}
          <p className="source">Sends their message to the email contacts they saved. Nothing about you is sent. SnowHelp is not an emergency service: please also call 112.</p>
        </div>
      </section>
    </main>
  );
}
