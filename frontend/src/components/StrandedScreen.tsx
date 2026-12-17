import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  FUEL_OPTIONS, INJURY_OPTIONS, buildPayload, checkReceived, getFix, hasBackgroundSync, lastFix, loadCurrent, loadSettings,
  messageText, relayUrl, smsQr, saveCurrent, saveSettings, sendDistress, smsLink, type CurrentDistress, type LayerState, type SosSettings,
} from '../lib/distress';
import { SosBeacon, type BeaconReport } from './SosBeacon';
import { SatelliteGuide } from './SatelliteGuide';

const STATE_LABEL: Record<LayerState, string> = {
  idle: 'Not tried',
  trying: 'Trying…',
  worked: 'Worked',
  failed: 'Failed',
  queued: 'Queued',
  ready: 'Ready',
  unsupported: 'Not available',
};

const fmt = (iso: string) =>
  new Date(iso).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'short', hour: 'numeric', minute: '2-digit' });

function Layer({ n, title, state, children }: { n: string; title: string; state: LayerState; children: React.ReactNode }) {
  return (
    <li className={`layer layer-${state}`}>
      <div className="layer-head">
        <span className="layer-n">{n}</span>
        <span className="layer-title">{title}</span>
        <span className={`chip chip-${state}`}>{STATE_LABEL[state]}</span>
      </div>
      <div className="layer-body">{children}</div>
    </li>
  );
}

export function StrandedScreen({ online }: { online: boolean }) {
  const [settings, setSettings] = useState<SosSettings>(loadSettings);
  const [people, setPeople] = useState(1);
  const [injuries, setInjuries] = useState<string[]>([]);
  const [fuel, setFuel] = useState('unknown');
  const [note, setNote] = useState('');
  const [gps, setGps] = useState<'idle' | 'getting'>('idle');
  const [current, setCurrentState] = useState<CurrentDistress | null>(loadCurrent);
  const currentRef = useRef(current);
  currentRef.current = current;
  const setCurrent = (c: CurrentDistress | null) => {
    saveCurrent(c);
    setCurrentState(c);
  };

  // ----- a + b: send, queue, retry -----
  const attempt = async (c: CurrentDistress) => {
    setCurrent({ ...c, send: { ...c.send, state: c.send.state === 'queued' ? 'queued' : 'trying', detail: c.send.state === 'queued' ? c.send.detail : 'Sending…' } });
    try {
      const r = await sendDistress(c.payload);
      const base = currentRef.current ?? c;
      if (r.ok) {
        setCurrent({ ...base, send: { state: 'worked', detail: r.body.note ?? 'Received by SnowHelp.', at: new Date().toISOString(), queued: base.send.queued } as CurrentDistress['send'] });
      } else {
        // The server answered but refused: retrying will not help
        setCurrent({ ...base, send: { state: 'failed', detail: r.body.error ?? `Error ${r.status}` } });
      }
    } catch {
      const base = currentRef.current ?? c;
      setCurrent({
        ...base,
        send: {
          state: 'queued',
          detail: hasBackgroundSync()
            ? 'No connection. Queued: it will send automatically when signal returns, even if you close SnowHelp.'
            : 'No connection. Queued: it will send automatically when signal returns while SnowHelp is open. Keep the app open.',
          queued: true,
        } as CurrentDistress['send'],
      });
    }
  };

  // Retry when signal comes back, and every 30 s while queued (safe: the server stores each id once)
  useEffect(() => {
    const tick = async () => {
      const c = currentRef.current;
      if (!c || c.send.state !== 'queued' || !navigator.onLine) return;
      const s = await checkReceived(c.payload.id);
      const base = currentRef.current;
      if (!base) return;
      if (s?.received) {
        setCurrent({ ...base, send: { state: 'worked', detail: `Delivered after signal returned. ${s.notified ?? ''}`.trim(), at: new Date().toISOString(), queued: true } as CurrentDistress['send'] });
      } else await attempt(base);
    };
    window.addEventListener('online', tick);
    const t = window.setInterval(tick, 30_000);
    return () => {
      window.removeEventListener('online', tick);
      window.clearInterval(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const stranded = async () => {
    setGps('getting');
    let fix = await getFix(20_000);
    let fixNote = '';
    if (!fix) {
      const last = lastFix();
      if (last) {
        fix = last;
        fixNote = 'last known';
      }
    }
    setGps('idle');
    const payload = buildPayload({ fix, people, injuries, fuel, note: note + (fixNote ? ` (location is the last known fix)` : '') }, settings);
    const c: CurrentDistress = { payload, send: { state: 'idle', detail: '' } };
    setCurrent(c);
    void attempt(c);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (!current) {
    return (
      <StartForm
        settings={settings}
        setSettings={(s) => {
          saveSettings(s);
          setSettings(s);
        }}
        people={people} setPeople={setPeople}
        injuries={injuries} setInjuries={setInjuries}
        fuel={fuel} setFuel={setFuel}
        note={note} setNote={setNote}
        gps={gps}
        onStranded={stranded}
      />
    );
  }
  return <Cascade current={current} settings={settings} online={online} onRetry={() => attempt(current)} onClear={() => setCurrent(null)} />;
}

// ---------------- Before pressing ----------------

function StartForm(p: {
  settings: SosSettings; setSettings: (s: SosSettings) => void;
  people: number; setPeople: (n: number) => void;
  injuries: string[]; setInjuries: (v: string[]) => void;
  fuel: string; setFuel: (v: string) => void;
  note: string; setNote: (v: string) => void;
  gps: 'idle' | 'getting'; onStranded: () => void;
}) {
  const s = p.settings;
  const needsSetup = !s.smsNumbers.length && !s.emails.length;
  const toggle = (k: string) => p.setInjuries(p.injuries.includes(k) ? p.injuries.filter((x) => x !== k) : [...p.injuries, k]);
  return (
    <section className="card stranded">
      <div className="section">
        <p className="small">
          <strong>If you can call 112, call 112 first.</strong> This screen is for when calls and data are failing. It tries
          every way to get a message out, and works with no signal.
        </p>
        <button className="btn-stranded" onClick={p.onStranded} disabled={p.gps === 'getting'}>
          {p.gps === 'getting' ? 'Getting your GPS position…' : 'I’m stranded'}
          <span>{p.gps === 'getting' ? 'Works with no signal. Needs a view of the sky. Up to 20 seconds.' : 'Tap once. Details below are optional.'}</span>
        </button>
      </div>

      <div className="section">
        <h2>Details (optional)</h2>
        <div className="form">
          <div className="two">
            <label>
              People with you (incl. you)
              <input type="number" min={1} max={200} inputMode="numeric" value={p.people} onChange={(e) => p.setPeople(Math.max(1, Math.min(200, Number(e.target.value) || 1)))} />
            </label>
            <label>
              Fuel left
              <select value={p.fuel} onChange={(e) => p.setFuel(e.target.value)}>
                {FUEL_OPTIONS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
              </select>
            </label>
          </div>
          <fieldset>
            <legend>Injuries</legend>
            <div className="checks">
              {INJURY_OPTIONS.map(([v, t]) => (
                <label className="check" key={v}>
                  <input type="checkbox" checked={p.injuries.includes(v)} onChange={() => toggle(v)} /> {t}
                </label>
              ))}
            </div>
          </fieldset>
          <label>
            Message
            <textarea rows={2} maxLength={300} value={p.note} onChange={(e) => p.setNote(e.target.value)} placeholder="e.g. Car stuck in snow 2 km after Gramphu, heading to Keylong" />
          </label>
        </div>
      </div>

      <details className="section" open={needsSetup}>
        <summary><h2 className="inline">Setup: who gets my SOS {needsSetup && <span className="error-text">(not set yet)</span>}</h2></summary>
        <SettingsForm settings={s} onSave={p.setSettings} />
      </details>
    </section>
  );
}

function SettingsForm({ settings, onSave }: { settings: SosSettings; onSave: (s: SosSettings) => void }) {
  const [name, setName] = useState(settings.name);
  const [sms, setSms] = useState(settings.smsNumbers.join('\n'));
  const [emails, setEmails] = useState(settings.emails.join('\n'));
  const [saved, setSaved] = useState(false);
  const save = () => {
    const list = (t: string) => t.split(/[\n,;]+/).map((x) => x.trim()).filter(Boolean);
    onSave({ name: name.trim(), smsNumbers: list(sms).slice(0, 10), emails: list(emails).map((e) => e.toLowerCase()).slice(0, 50) });
    setSaved(true);
  };
  return (
    <div className="form">
      <label>
        Your name
        <input value={name} onChange={(e) => { setName(e.target.value); setSaved(false); }} maxLength={60} />
      </label>
      <label>
        Phone numbers to text (one per line)
        <textarea rows={2} value={sms} onChange={(e) => { setSms(e.target.value); setSaved(false); }} placeholder="+919876543210" inputMode="tel" />
      </label>
      <label>
        Emails to alert through SnowHelp (one per line)
        <textarea rows={2} value={emails} onChange={(e) => { setEmails(e.target.value); setSaved(false); }} placeholder="family@example.com" inputMode="email" />
      </label>
      <p className="source">
        Saved only on this phone. Emails work only after the person has clicked “Confirm subscription” in the email from “AWS
        Notifications” (they get it the first time you start a trip or send an SOS with their address). Texts are sent by your
        own phone’s SMS app, so they work on a basic 2G signal.
      </p>
      <button className="btn" onClick={save}>{saved ? '✓ Saved' : 'Save'}</button>
    </div>
  );
}

// ---------------- After pressing: the cascade ----------------

function Cascade({ current, settings, online, onRetry, onClear }: { current: CurrentDistress; settings: SosSettings; online: boolean; onRetry: () => void; onClear: () => void }) {
  const p = current.payload;
  const send = current.send as CurrentDistress['send'] & { queued?: boolean };
  const text = messageText(p);
  const [smsOpened, setSmsOpened] = useState(false);
  const [qrMode, setQrMode] = useState<'sms' | 'text' | 'link'>('link');
  const [qr, setQr] = useState<string | null>(null);
  const [beacon, setBeacon] = useState<{ light: boolean; sound: boolean } | null>(null);
  const [light, setLight] = useState(true);
  const [sound, setSound] = useState(true);
  const [beaconReport, setBeaconReport] = useState<BeaconReport | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    QRCode.toDataURL(qrMode === 'sms' ? smsQr(settings.smsNumbers[0], text) : qrMode === 'text' ? text : relayUrl(p), { errorCorrectionLevel: 'M', margin: 2, width: 360 })
      .then(setQr)
      .catch(() => setQr(null));
  }, [qrMode, text, p, settings.smsNumbers]);

  const bState: LayerState = send.state === 'queued' ? 'queued' : send.queued && send.state === 'worked' ? 'worked' : send.state === 'worked' ? 'idle' : send.state === 'failed' ? 'unsupported' : 'idle';
  const loc = p.location;

  return (
    <section className="card stranded">
      {beacon && (
        <SosBeacon
          light={beacon.light}
          sound={beacon.sound}
          caption={loc ? `${loc.lat}, ${loc.lon}${p.spot ? `\n${p.spot}` : ''}` : 'Stranded'}
          onClose={(r) => {
            setBeacon(null);
            setBeaconReport(r);
          }}
        />
      )}

      <div className="trip-banner v-closed">
        <div className="plan-label">SOS STARTED</div>
        <div>
          {fmt(p.sent_at)} · {p.people} {p.people === 1 ? 'person' : 'people'}
        </div>
        {loc ? (
          <div className="sos-loc">
            <strong>{loc.lat}, {loc.lon}</strong> (±{loc.accuracy_m} m, {fmt(loc.at)})
            {p.spot && <div>Spot words: <strong>{p.spot}</strong></div>}
          </div>
        ) : (
          <div className="sos-loc">No GPS position. Go where you can see the sky and start again.</div>
        )}
      </div>

      <div className="section">
        <a className="btn btn-call" href="tel:112">📞 Call 112</a>
        <p className="small">Try these in order. You can use several at once.</p>
      </div>

      <ol className="layers">
        <Layer n="a" title="Send to SnowHelp (internet)" state={send.state}>
          <p className="small">{send.detail || 'Waiting…'}</p>
          {send.state === 'failed' && <button className="btn btn-small" onClick={onRetry}>Try again</button>}
          {!settings.emails.length && <p className="source">No emails in Setup, so nobody is emailed; the message is still stored.</p>}
        </Layer>

        <Layer n="b" title="Automatic retry when signal returns" state={bState}>
          <p className="small">
            {send.state === 'queued'
              ? hasBackgroundSync()
                ? 'Queued — will send automatically. Your phone will keep trying in the background (Background Sync), even if you close SnowHelp.'
                : 'Queued — will send automatically while SnowHelp is open. This browser has no background sending, so keep the app open.'
              : send.queued && send.state === 'worked'
                ? 'Sent automatically after signal returned.'
                : send.state === 'worked'
                  ? 'Not needed: it went through first time.'
                  : 'Used only if sending fails.'}
          </p>
          {send.state === 'queued' && <p className="source">{online ? 'Signal is back: sending…' : 'Waiting for signal.'}</p>}
        </Layer>

        <Layer n="c" title="Text message (works on 2G)" state={smsOpened ? 'worked' : 'ready'}>
          <p className="small">Opens your SMS app with the message filled in. <strong>You still press send.</strong></p>
          <div className="row-links">
            {settings.smsNumbers.map((n) => (
              <a key={n} className="btn" href={smsLink(n, text)} onClick={() => setSmsOpened(true)}>💬 Text {n}</a>
            ))}
            <a className="btn btn-ghost" href={smsLink('112', text)} onClick={() => setSmsOpened(true)}>💬 Text 112</a>
          </div>
          {!settings.smsNumbers.length && <p className="source">No phone numbers in Setup yet: add family or friends there.</p>}
          <p className="source">
            112.gov.in lists SMS as a way to reach 112, but calling is more reliable. {smsOpened && 'Opened your SMS app: check the message was sent.'}
          </p>
          <details>
            <summary className="small">Show the message</summary>
            <pre className="sms-text">{text}</pre>
            <button className="btn btn-small" onClick={() => navigator.clipboard?.writeText(text).then(() => setCopied(true))}>
              {copied ? '✓ Copied' : 'Copy'}
            </button>
          </details>
        </Layer>

        <Layer n="d" title="QR code for a passing vehicle" state={qr ? 'ready' : 'unsupported'}>
          <p className="small">Show this to anyone who passes. They scan it with their phone camera and carry your message out. No network needed to show it.</p>
          <div className="seg">
            <button className={qrMode === 'link' ? 'on' : ''} onClick={() => setQrMode('link')}>SnowHelp link</button>
            <button className={qrMode === 'sms' ? 'on' : ''} onClick={() => setQrMode('sms')}>Text message</button>
            <button className={qrMode === 'text' ? 'on' : ''} onClick={() => setQrMode('text')}>Plain text</button>
          </div>
          {qr && <img className="qr" src={qr} alt="QR code with your SOS message" />}
          <p className="source">
            {qrMode === 'sms'
              ? `Text message: their camera offers to open Messages with your SOS already typed${settings.smsNumbers[0] ? `, addressed to ${settings.smsNumbers[0]}` : ''}. They press Send once they have signal. Works with the built-in camera on Android and iPhone.`
              : qrMode === 'text'
              ? 'Plain text: their camera shows the words to read or copy. Some cameras (iPhone) show nothing for plain text; use Text message for those.'
              : 'SnowHelp link: opens a page with your SOS, a map link and a Call 112 button. With no internet it opens only on phones that have used SnowHelp before; any other phone needs signal. Once they have signal, one tap on that page emails your SOS to your contacts.'}
          </p>
        </Layer>

        <Layer n="e" title="SOS light, sound and screen beacon" state={beaconReport ? 'worked' : 'ready'}>
          <p className="small">Flashes the screen orange/white and, where the phone allows, the flashlight and a loud beep, in the SOS pattern (··· ––– ···). For rescuers who are near but cannot see you.</p>
          <div className="checks">
            <label className="check"><input type="checkbox" checked={light} onChange={(e) => setLight(e.target.checked)} /> Flashlight (Chrome on Android; asks for camera permission)</label>
            <label className="check"><input type="checkbox" checked={sound} onChange={(e) => setSound(e.target.checked)} /> Sound</label>
          </div>
          <button className="btn btn-sos" onClick={() => setBeacon({ light, sound })}>Start SOS beacon</button>
          {beaconReport && (
            <p className="source">Last run: flashlight: {beaconReport.torch}. Sound: {beaconReport.sound}. Screen: {beaconReport.wake}.</p>
          )}
          <p className="source">Uses battery fast. Save it for when you see or hear people nearby, or at night.</p>
        </Layer>

        <Layer n="f" title="Satellite SOS (your phone’s own feature)" state="unsupported">
          <details>
            <summary className="small">SnowHelp cannot use satellites. How to use your phone’s own feature, and why it does not work in India</summary>
            <SatelliteGuide />
          </details>
        </Layer>
      </ol>

      <div className="section">
        <button
          className="btn btn-ghost"
          onClick={() => {
            if (confirm('Clear this SOS from the screen? It does not cancel anything already sent.')) onClear();
          }}
        >
          Start a new SOS
        </button>
        <p className="source">SnowHelp is not an emergency service. In an emergency call 112.</p>
      </div>
    </section>
  );
}
