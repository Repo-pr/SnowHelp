import { useState } from 'react';
import { messageText, parseRelay, sendDistress } from '../lib/distress';

/** Opened by someone who scanned a stranded person's QR code (the "SnowHelp link" form). */
export function RelayPage({ data }: { data: string }) {
  const p = parseRelay(data);
  const [state, setState] = useState<'idle' | 'sending' | 'done' | 'error'>('idle');
  const [msg, setMsg] = useState('');
  if (!p) return <main className="trip-wrap"><div className="card error"><p>This SOS code could not be read.</p></div></main>;
  const loc = p.location;
  const relay = async () => {
    setState('sending');
    try {
      const r = await sendDistress(p);
      setState(r.ok ? 'done' : 'error');
      setMsg(r.ok ? (r.body.duplicate ? 'SnowHelp already had this SOS (it was sent before). Thank you.' : r.body.note ?? 'Sent.') : r.body.error ?? `Error ${r.status}`);
    } catch {
      setState('error');
      setMsg('No internet here. Drive on until you have signal and press the button again, or call 112 now.');
    }
  };
  return (
    <main className="trip-wrap">
      <section className="card">
        <div className="trip-banner v-closed">
          <div className="plan-label">SOMEONE NEEDS HELP</div>
          <div>{p.name} pressed “I’m stranded” and showed you this code.</div>
        </div>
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
            {state === 'sending' ? 'Sending…' : state === 'done' ? '✓ Sent' : 'Send this SOS through SnowHelp'}
          </button>
          {msg && <p className={state === 'error' ? 'error-text small' : 'small'}>{msg}</p>}
          <p className="source">Sends their message to the email contacts they saved. Nothing about you is sent. SnowHelp is not an emergency service: please also call 112.</p>
        </div>
      </section>
    </main>
  );
}
