import { createPortal } from 'react-dom';
import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  checkContacts, emailedCount, NOBODY_EMAILED, type ContactCheckState,
  FUEL_OPTIONS, INJURY_OPTIONS, addSosContacts, buildPayload, cancelSos, newSosKey, rememberPendingCancel, checkReceived, getFix, hasBackgroundSync, lastFix, loadCurrent, loadSettings,
  messageText, relayUrl, saveCurrent, saveSettings, sendDistress, smsLink, type CurrentDistress, type LayerState, type SosSettings,
} from '../lib/distress';
import { SosBeacon, type BeaconReport } from './SosBeacon';
import { SatelliteGuide } from './SatelliteGuide';
import { Bi } from './Bi';
import { MessageSquare, Phone } from 'lucide-react';
import { encodeSpot } from '../lib/spotWords';

/** Hindi for the injury and fuel choices (shown under the English). */
const INJURY_HI: Record<string, string> = {
  bleeding: 'खून बह रहा है', broken_bone: 'हड्डी टूटी है', head_injury: 'सिर में चोट', hypothermia: 'बहुत ठंड, काँपना या उलझन',
  frostbite: 'शीतदंश (फ्रॉस्टबाइट)', breathing: 'साँस लेने में तकलीफ़', unconscious: 'कोई बेहोश है', other: 'कोई और चोट',
};
const FUEL_HI: Record<string, string> = {
  unknown: 'पता नहीं', full: 'पूरा', half: 'आधा', quarter: 'चौथाई', reserve: 'रिज़र्व', empty: 'खाली', no_vehicle: 'गाड़ी नहीं है',
};

const STATE_LABEL: Record<LayerState, string> = {
  idle: 'Not tried',
  trying: 'Trying…',
  worked: 'Worked',
  received: 'Received · nobody emailed',
  failed: 'Failed',
  queued: 'Queued',
  ready: 'Ready',
  unsupported: 'Not available',
};

const fmt = (iso: string) =>
  new Date(iso).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'short', hour: 'numeric', minute: '2-digit' });

function Layer({ n, title, state, label, children }: { n: string; title: React.ReactNode; state: LayerState; label?: string; children: React.ReactNode }) {
  return (
    <li className={`layer layer-${state}`}>
      <div className="layer-head">
        <span className="layer-n">{n}</span>
        <span className="layer-title">{title}</span>
        <span className={`chip chip-${state}`}>{label ?? STATE_LABEL[state]}</span>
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
  const [notice, setNotice] = useState<string | null>(null);
  const skipGps = useRef<(() => void) | null>(null);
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
      const r = await sendDistress(c.payload, c.key);
      const base = currentRef.current ?? c;
      if (r.ok) {
        const n = emailedCount(r.body);
        const got = n === 0 ? 'received' : 'worked';
        const detail = n === 0 ? NOBODY_EMAILED : n ? `Received by SnowHelp and emailed to ${n} confirmed contact(s). Also call 112.` : r.body.note ?? 'Received by SnowHelp.';
        setCurrent({ ...base, send: { state: got, detail, at: new Date().toISOString(), queued: base.send.queued } as CurrentDistress['send'] });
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
        const n = emailedCount({ notified: s.notified });
        const detail = n === 0 ? `Reached SnowHelp after signal returned. ${NOBODY_EMAILED}` : n ? `Reached SnowHelp after signal returned and emailed to ${n} confirmed contact(s).` : 'Reached SnowHelp after signal returned.';
        setCurrent({ ...base, send: { state: n === 0 ? 'received' : 'worked', detail, at: new Date().toISOString(), queued: true } as CurrentDistress['send'] });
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
    // Wait for GPS up to 20 s, unless the person taps "Send without GPS"
    let fix = await Promise.race([getFix(20_000), new Promise<null>((r) => { skipGps.current = () => r(null); })]);
    skipGps.current = null;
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
    const c: CurrentDistress = { payload, send: { state: 'idle', detail: '' }, key: newSosKey() };
    setCurrent(c);
    void attempt(c);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (!current) {
    return (
      <>
      {notice && (
        <div className="toast" role="status">
          <span>{notice}</span>
          <button className="toast-x" onClick={() => setNotice(null)} aria-label="Dismiss">×</button>
        </div>
      )}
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
        onSkipGps={() => skipGps.current?.()}
      />
      </>
    );
  }
  return <Cascade current={current} settings={settings} online={online} onRetry={() => attempt(current)} onClear={(msg) => { setCurrent(null); setNotice(msg); window.scrollTo(0, 0); }} onUpdate={(c) => setCurrent(c)} onSettings={(x) => { saveSettings(x); setSettings(x); }} />;
}

// ---------------- Before pressing ----------------

function StartForm(p: {
  settings: SosSettings; setSettings: (s: SosSettings) => void;
  people: number; setPeople: (n: number) => void;
  injuries: string[]; setInjuries: (v: string[]) => void;
  fuel: string; setFuel: (v: string) => void;
  note: string; setNote: (v: string) => void;
  gps: 'idle' | 'getting'; onStranded: () => void;
  onSkipGps: () => void;
}) {
  const s = p.settings;
  const needsSetup = !s.smsNumbers.length && !s.emails.length;
  const toggle = (k: string) => p.setInjuries(p.injuries.includes(k) ? p.injuries.filter((x) => x !== k) : [...p.injuries, k]);
  return (
    <section className="card stranded">
      <div className="section">
        <p className="small">
          <strong><Bi en="If you can call 112, call 112 first." hi="अगर कॉल हो सके तो पहले 112 पर कॉल करें।" /></strong> This screen is for when calls and data are failing. It tries
          every way to get a message out, and works with no signal.
        </p>
        <button className="btn-stranded" onClick={p.onStranded} disabled={p.gps === 'getting'}>
          {p.gps === 'getting' ? <Bi en="Getting your GPS position…" hi="आपकी GPS लोकेशन ली जा रही है…" /> : <Bi en="I’m stranded" hi="मुझे मदद चाहिए" />}
          <span>{p.gps === 'getting' ? 'Works with no signal. Needs a view of the sky. Up to 20 seconds.' : 'Tap once. Details below are optional. · एक बार दबाएँ।'}</span>
        </button>
        {p.gps === 'getting' && <SkipGps onSkip={p.onSkipGps} />}
        <details className="sos-preview">
          <summary>What happens when I tap it?</summary>
          <ol className="sos-preview-list">
            <li><strong>Send to SnowHelp:</strong> your SOS goes to SnowHelp and is emailed to your confirmed contacts. You can add an email or cancel it afterwards.</li>
            <li><strong>Automatic retry:</strong> with no signal it waits in a queue and sends itself when signal returns.</li>
            <li><strong>Text message:</strong> opens your SMS app with the message written. You press send. Works on 2G.</li>
            <li><strong>QR code:</strong> a passer-by scans it and their phone sends your SOS for you.</li>
            <li><strong>Light, sound and screen beacon:</strong> flashes SOS so rescuers can find you.</li>
            <li><strong>Satellite:</strong> how to use your phone’s own satellite feature where it exists. SnowHelp itself can’t use satellites.</li>
          </ol>
          <p className="small muted">It never calls or messages 112 for you. Call 112 first if you can.</p>
        </details>
      </div>

      <div className="section">
        <h2><Bi en="Details (optional)" hi="जानकारी (ज़रूरी नहीं)" inline /></h2>
        <div className="form">
          <div className="two">
            <label>
              <Bi en="People with you (incl. you)" hi="कुल लोग (आपको मिलाकर)" />
              <input type="number" min={1} max={200} inputMode="numeric" value={p.people} onChange={(e) => p.setPeople(Math.max(1, Math.min(200, Number(e.target.value) || 1)))} />
            </label>
            <label>
              <Bi en="Fuel left" hi="कितना ईंधन बचा है" />
              <select value={p.fuel} onChange={(e) => p.setFuel(e.target.value)}>
                {FUEL_OPTIONS.map(([v, t]) => <option key={v} value={v}>{t} · {FUEL_HI[v]}</option>)}
              </select>
            </label>
          </div>
          <fieldset>
            <legend><Bi en="Injuries" hi="चोटें" inline /></legend>
            <div className="checks">
              {INJURY_OPTIONS.map(([v, t]) => (
                <label className="check" key={v}>
                  <input type="checkbox" checked={p.injuries.includes(v)} onChange={() => toggle(v)} /> <span><Bi en={t} hi={INJURY_HI[v]} /></span>
                </label>
              ))}
            </div>
          </fieldset>
          <label>
            <Bi en="Message" hi="संदेश" />
            <textarea rows={2} maxLength={300} value={p.note} onChange={(e) => p.setNote(e.target.value)} placeholder="e.g. Car stuck in snow 2 km after Gramphu, heading to Keylong" />
          </label>
        </div>
      </div>

      <details className="section" open={needsSetup}>
        <summary><h2 className="inline">Setup: who gets my SOS<span className="hi hi-inline" lang="hi"> · मेरा SOS किसे जाए</span> {needsSetup && <span className="error-text">(not set yet)</span>}</h2></summary>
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
        Saved only on this phone. Emails work only after the person has pressed “Confirm subscription” in the email from “AWS
        Notifications”. After you save, SnowHelp checks each address and can send that email for you. Texts are sent by your
        own phone’s SMS app, so they work on a basic 2G signal.
      </p>
      <button className="btn" onClick={save}>{saved ? '✓ Saved' : 'Save'}</button>
      {saved && <ContactCheck emails={settings.emails} />}
    </div>
  );
}

const CONTACT_TEXT: Record<ContactCheckState, string> = {
  confirmed: '✓ Will get your SOS email',
  pending: '⏳ Not confirmed yet: they must open the email from “AWS Notifications” and press “Confirm subscription”',
  not_subscribed: '✗ Will not get your SOS email yet: send them the confirmation email',
};

/** After saving: show which emails will really receive an SOS, and let the user send AWS's confirmation email. */
export function ContactCheck({ emails }: { emails: string[] }) {
  const [states, setStates] = useState<Record<string, ContactCheckState> | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [sent, setSent] = useState(false);
  const run = async (send: boolean) => {
    setBusy(true);
    setErr('');
    try {
      setStates(await checkContacts(emails, send));
      if (send) setSent(true);
    } catch (e) {
      setErr(navigator.onLine ? (e as Error).message : 'Checking needs internet. Try again when you have signal.');
    } finally {
      setBusy(false);
    }
  };
  useEffect(() => {
    if (emails.length && navigator.onLine) void run(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [emails.join(',')]);
  if (!emails.length) return <p className="small error-text">No emails saved, so nobody will be emailed. Texts still work.</p>;
  const waiting = states ? emails.filter((e) => states[e] && states[e] !== 'confirmed') : [];
  return (
    <div className="contact-check" aria-live="polite">
      <h3>Who will get my SOS email</h3>
      {states ? (
        <ul className="contact-list">
          {emails.slice(0, 10).map((e) => (
            <li key={e}>
              <strong>{e}</strong>
              <span className={`small ${states[e] === 'confirmed' ? '' : 'error-text'}`}>{CONTACT_TEXT[states[e] ?? 'not_subscribed']}</span>
            </li>
          ))}
        </ul>
      ) : (
        !err && <p className="small">{busy ? 'Checking…' : 'Not checked yet.'}</p>
      )}
      {err && <p className="small error-text" role="alert">{err}</p>}
      <div className="row-links">
        <button className="btn btn-small" onClick={() => run(false)} disabled={busy}>Check again</button>
        {waiting.length > 0 && (
          <button className="btn btn-small" onClick={() => run(true)} disabled={busy}>
            Send confirmation email to {waiting.length}
          </button>
        )}
      </div>
      {sent && <p className="source">AWS has sent “Confirm subscription” emails. Ask each person to press it, then tap Check again.</p>}
    </div>
  );
}

// ---------------- After pressing: the cascade ----------------

function Cascade({ current, settings, online, onRetry, onClear, onUpdate, onSettings }: { current: CurrentDistress; settings: SosSettings; online: boolean; onRetry: () => void; onClear: (msg: string) => void; onUpdate: (c: CurrentDistress) => void; onSettings: (s: SosSettings) => void }) {
  const p = current.payload;
  const send = current.send as CurrentDistress['send'] & { queued?: boolean };
  const text = messageText(p);
  const [smsOpened, setSmsOpened] = useState(false);
  const [qr, setQr] = useState<string | null>(null);
  const [beacon, setBeacon] = useState<{ light: boolean; sound: boolean } | null>(null);
  const [light, setLight] = useState(true);
  const [sound, setSound] = useState(true);
  const [beaconReport, setBeaconReport] = useState<BeaconReport | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    QRCode.toDataURL(relayUrl(p), { errorCorrectionLevel: 'L', margin: 2, width: 480 })
      .then(setQr)
      .catch(() => setQr(null));
  }, [p]);

  const sent = send.state === 'worked' || send.state === 'received';
  const bState: LayerState = send.state === 'queued' ? 'queued' : send.queued && sent ? 'worked' : sent ? 'idle' : send.state === 'failed' ? 'unsupported' : 'idle';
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
        <div className="plan-label"><Bi en="SOS STARTED" hi="SOS शुरू हो गया" /></div>
        <div>
          {fmt(p.sent_at)} · {p.people} {p.people === 1 ? 'person' : 'people'}
        </div>
        {loc ? (
          <div className="sos-loc">
            <strong>{loc.lat}, {loc.lon}</strong> (±{loc.accuracy_m} m, {fmt(loc.at)})
            {p.spot && <div>Spot words: <strong>{p.spot}</strong></div>}
          </div>
        ) : (
          <div className="sos-loc">
            No GPS position. Go where you can see the sky, then try again.
            <RetryGps onFix={(fix) => onUpdate({ ...current, payload: { ...p, location: fix, spot: encodeSpot(fix.lat, fix.lon) } })} />
          </div>
        )}
      </div>

      <CancelSos current={current} onClear={onClear} />

      <div className="section">
        <a className="btn btn-call" href="tel:112"><Phone size={20} aria-hidden="true" /> <Bi en="Call 112" hi="112 पर कॉल करें" /></a>
        <p className="small"><Bi en="Try these in order. You can use several at once." hi="इन्हें क्रम से आज़माएँ। एक साथ कई भी चला सकते हैं।" /></p>
      </div>

      <ol className="layers">
        <Layer n="a" title={<Bi en="Send to SnowHelp (internet)" hi="SnowHelp को भेजें (इंटरनेट)" />} state={send.state}>
          <p className="small">{send.detail || 'Waiting…'}</p>
          {send.state === 'failed' && <button className="btn btn-small" onClick={onRetry}>Try again</button>}
          {!settings.emails.length && !p.contacts.length && <p className="source">No emails in Setup, so nobody is emailed; the message is still stored.</p>}
          <AddEmail current={current} settings={settings} onUpdate={onUpdate} onSettings={onSettings} />
        </Layer>

        <Layer n="b" title={<Bi en="Automatic retry when signal returns" hi="नेटवर्क आते ही अपने-आप दोबारा" />} state={bState} label={sent && !send.queued ? 'Not needed' : undefined}>
          <p className="small">
            {send.state === 'queued'
              ? hasBackgroundSync()
                ? 'Queued — will send automatically. Your phone will keep trying in the background (Background Sync), even if you close SnowHelp.'
                : 'Queued — will send automatically while SnowHelp is open. This browser has no background sending, so keep the app open.'
              : send.queued && sent
                ? 'Sent automatically after signal returned.'
                : sent
                  ? 'Not needed: it went through first time.'
                  : 'Used only if sending fails.'}
          </p>
          {send.state === 'queued' && <p className="source">{online ? 'Signal is back: sending…' : 'Waiting for signal.'}</p>}
        </Layer>

        <Layer n="c" title={<Bi en="Text message (works on 2G)" hi="SMS भेजें (2G पर भी)" />} state={smsOpened ? 'trying' : 'ready'} label={smsOpened ? 'SMS app opened' : undefined}>
          <p className="small">Opens your SMS app with the message filled in. <strong>You still press send.</strong></p>
          <div className="row-links">
            {settings.smsNumbers.map((n) => (
              <a key={n} className="btn" href={smsLink(n, text)} onClick={() => setSmsOpened(true)}><MessageSquare size={18} aria-hidden="true" /> Text {n}</a>
            ))}
            <a className="btn btn-ghost" href={smsLink('112', text)} onClick={() => setSmsOpened(true)}><MessageSquare size={18} aria-hidden="true" /> Text 112</a>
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

        <Layer n="d" title={<Bi en="QR code for a passing vehicle" hi="गुज़रती गाड़ी के लिए QR कोड" />} state={qr ? 'ready' : 'unsupported'}>
          <p className="small">Show this to anyone who passes. They scan the QR, or take one photo of the QR and the message under it.</p>
          <div className="qr-photo">
            {qr && <img className="qr" src={qr} alt="QR code with your SOS message" />}
            <pre className="sms-big">{text}</pre>
          </div>
          <ul className="small">
            <li><strong>Their phone has internet:</strong> the QR opens your SOS with a map link and a Call 112 button, and emails your contacts straight away.</li>
            <li><strong>No internet, but they have used SnowHelp before:</strong> the same page opens offline and checks for internet every half second. While it stays open, it emails your contacts as soon as there is signal.</li>
            <li><strong>No internet and no SnowHelp:</strong> their phone shows Chrome's no-internet page. The photo still carries your message, GPS and map link.</li>
          </ul>
        </Layer>

        <Layer n="e" title={<Bi en="SOS light, sound and screen beacon" hi="SOS रोशनी और आवाज़" />} state={beaconReport ? 'worked' : 'ready'}>
          <p className="small">Flashes the screen orange/white and, where the phone allows, the flashlight and a loud beep, in the SOS pattern (··· ––– ···). For rescuers who are near but cannot see you.</p>
          <div className="checks">
            <label className="check"><input type="checkbox" checked={light} onChange={(e) => setLight(e.target.checked)} /> Flashlight (Chrome on Android; asks for camera permission)</label>
            <label className="check"><input type="checkbox" checked={sound} onChange={(e) => setSound(e.target.checked)} /> Sound</label>
          </div>
          <button className="btn btn-sos" onClick={() => setBeacon({ light, sound })}><Bi en="Start SOS beacon" hi="SOS संकेत शुरू करें" /></button>
          {beaconReport && (
            <p className="source">Last run: flashlight: {beaconReport.torch}. Sound: {beaconReport.sound}. Screen: {beaconReport.wake}.</p>
          )}
          <p className="source">Uses battery fast. Save it for when you see or hear people nearby, or at night.</p>
        </Layer>

        <Layer n="f" title={<Bi en="Satellite SOS (your phone’s own feature)" hi="सैटेलाइट SOS (फ़ोन का अपना फ़ीचर)" />} state="unsupported">
          <details>
            <summary className="small">SnowHelp cannot use satellites. How to use your phone’s own feature, and why it does not work in India</summary>
            <SatelliteGuide />
          </details>
        </Layer>
      </ol>

      <div className="section">
        <p className="source">SnowHelp is not an emergency service. In an emergency call 112.</p>
      </div>
    </section>
  );
}

/** Step (a): add an email right now, even after the SOS has gone. */
function AddEmail({ current, settings, onUpdate, onSettings }: { current: CurrentDistress; settings: SosSettings; onUpdate: (c: CurrentDistress) => void; onSettings: (s: SosSettings) => void }) {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const p = current.payload;
  const received = current.send.state === 'worked' || current.send.state === 'received';

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    const v = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) { setMsg({ ok: false, text: 'Enter a full email address, like name@gmail.com.' }); return; }
    if (!settings.emails.includes(v)) onSettings({ ...settings, emails: [...settings.emails, v].slice(0, 10) });
    if (!received || !current.key) {
      // Not at SnowHelp yet: the email joins this SOS and goes with the next try
      onUpdate({ ...current, payload: { ...p, contacts: [...new Set([...p.contacts, v])] } });
      setMsg({ ok: true, text: 'Added. It goes with this SOS when it reaches SnowHelp.' });
      setEmail('');
      return;
    }
    setBusy(true);
    try {
      const r = await addSosContacts(p.id, current.key, [v]);
      if (r.ok) {
        onUpdate({ ...current, payload: { ...p, contacts: [...new Set([...p.contacts, v])] } });
        setMsg({ ok: true, text: r.body.emailed ? `Sent this SOS to ${v}.` : `Added ${v}. They get a confirmation email from AWS first, so this SOS can’t reach them yet. Text or call them too.` });
        setEmail('');
      } else setMsg({ ok: false, text: r.body.error ?? `Couldn’t add it (error ${r.status}).` });
    } catch {
      setMsg({ ok: false, text: 'No connection. Try again when you have signal, and text them meanwhile.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="add-email" onSubmit={add}>
      <label htmlFor="sos-add-email" className="add-email-label">Add an email now <span className="hi" lang="hi">अभी ईमेल जोड़ें</span></label>
      <div className="add-email-row">
        <input id="sos-add-email" type="email" inputMode="email" autoComplete="email" placeholder="name@gmail.com" value={email} onChange={(e) => setEmail(e.target.value)} />
        <button className="btn btn-small" type="submit" disabled={busy || !email.trim()}>{busy ? 'Adding…' : 'Add'}</button>
      </div>
      {msg && <p className={`small ${msg.ok ? '' : 'error-text'}`} role="status">{msg.text}</p>}
    </form>
  );
}

/** Cancel a mistaken SOS, with a confirm step. Tells SnowHelp (and so the contacts) when it can. */
/** The question before a cancel, with the same rule as the message after it */
export function cancelAskText(received: boolean, contacts: number, emailed: number | null): string {
  if (!received) return 'It hasn’t reached SnowHelp yet, so it stops here and nobody is emailed. The light and sound beacon stop.';
  if (!contacts) return 'SnowHelp marks it cancelled. No contacts are set, so nobody will be told. The light and sound beacon stop.';
  if (emailed === 0) return 'SnowHelp marks it cancelled. None of your contacts has confirmed SnowHelp emails, so nobody will be told. The light and sound beacon stop.';
  return 'SnowHelp marks it cancelled and emails your contacts that it was a mistake or you’re safe. The light and sound beacon stop.';
}

/** The message after a cancel, saying who was told: only claims an email when a confirmed contact got one */
export function cancelNotice(b: { told?: string; contacts?: number; emailed?: number }): string {
  const contacts = b.contacts ?? (b.told === 'no contacts given' ? 0 : undefined);
  const emailed = b.emailed ?? Number(/; (\d+) confirmed/.exec(b.told ?? '')?.[1] ?? 0);
  if (emailed > 0) return `SOS cancelled. SnowHelp emailed ${emailed === 1 ? 'your contact' : `your ${emailed} contacts`} that it was a mistake.`;
  if (!contacts) return 'SOS cancelled. No contacts were set, so nobody was told.';
  return 'SOS cancelled. None of your contacts had confirmed SnowHelp emails yet, so nobody was told. Text them yourself.';
}

function CancelSos({ current, onClear }: { current: CurrentDistress; onClear: (msg: string) => void }) {
  const [ask, setAsk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const received = current.send.state === 'worked' || current.send.state === 'received';

  const yes = async () => {
    if (received && current.key) {
      setBusy(true);
      try {
        const r = await cancelSos(current.payload.id, current.key);
        if (!r.ok) { setErr(r.body.error ?? `Couldn’t cancel at SnowHelp (error ${r.status}). Tell your contacts yourself.`); setBusy(false); return; }
        onClear(cancelNotice(r.body));
        return;
      } catch {
        rememberPendingCancel(current.payload.id, current.key);
        setErr('No connection, so your contacts weren’t told yet. SnowHelp tells them when you next have signal with the app open. Text or call them meanwhile.');
        setBusy(false);
        return;
      }
    } else if (current.key) {
      // Not at SnowHelp yet, but the browser's queue may still send it: cancel it there if it arrives
      rememberPendingCancel(current.payload.id, current.key);
    }
    onClear(current.key ? 'SOS cancelled on this phone. It hadn’t reached SnowHelp yet; if it arrives later, SnowHelp cancels it and tells any confirmed contacts.' : 'SOS cancelled on this phone. Nobody was emailed.');
  };
  // Keep focus inside the question and let Escape mean "keep SOS on"
  useEffect(() => {
    if (!ask) return;
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape' && !busy) setAsk(false); };
    window.addEventListener('keydown', k);
    // Everything behind the dialog is inert while it is open (the dialog itself is portalled outside #root)
    const root = document.getElementById('root');
    root?.setAttribute('inert', '');
    window.setTimeout(() => (document.querySelector('.cancel-ask .btn-light') as HTMLButtonElement | null)?.focus(), 0);
    return () => { window.removeEventListener('keydown', k); root?.removeAttribute('inert'); };
  }, [ask, busy]);
  return (
    <div className="section cancel-sos">
      {!ask ? (
        <button className="btn btn-ghost" onClick={() => setAsk(true)}>Cancel SOS <span className="hi" lang="hi">SOS रद्द करें</span></button>
      ) : (
        createPortal(<div className="modal-backdrop" onClick={(e) => { if (e.target === e.currentTarget && !busy) setAsk(false); }}>
        <div className="cancel-ask" role="alertdialog" aria-modal="true" aria-labelledby="cancel-q">
          <p id="cancel-q" className="cancel-q">Turn off this SOS?</p>
          <p className="small">
            {cancelAskText(received, current.payload.contacts.length, emailedCount(current.send as Parameters<typeof emailedCount>[0]))}
          </p>
          <div className="cancel-btns">
            <button className="btn btn-sos" onClick={yes} disabled={busy}>{busy ? 'Cancelling…' : 'Yes, cancel SOS'}</button>
            <button className="btn btn-light" onClick={() => { setAsk(false); setErr(null); }} disabled={busy}>Keep SOS on</button>
          </div>
          {err && (
            <>
              <p className="small error-text" role="alert">{err}</p>
              <button className="btn btn-light" onClick={() => onClear('SOS closed on this phone only. SnowHelp couldn’t be told, so tell your contacts yourself.')}>Close it on this phone anyway</button>
            </>
          )}
        </div>
        </div>, document.body)
      )}
    </div>
  );
}

/** Ask the phone for a GPS fix again; on success the SMS text and QR below include the position. */
function RetryGps({ onFix }: { onFix: (fix: NonNullable<Awaited<ReturnType<typeof getFix>>>) => void }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const go = async () => {
    setBusy(true); setMsg(null);
    const fix = await getFix(20_000);
    setBusy(false);
    if (fix) onFix(fix);
    else setMsg('Still no GPS position. Move to open sky and try again.');
  };
  return (
    <div className="retry-gps">
      <button className="btn btn-light btn-small" onClick={go} disabled={busy}>{busy ? 'Looking for GPS…' : 'Try GPS again'}</button>
      {msg && <span className="small" role="status">{msg}</span>}
      <span className="small">A new position goes into the text message and QR below. SnowHelp already has your SOS: text the position to your contacts.</span>
    </div>
  );
}

/** After 5 seconds of waiting for GPS, offer to send now (with the last known position, if any). */
function SkipGps({ onSkip }: { onSkip: () => void }) {
  const [show, setShow] = useState(false);
  useEffect(() => { const t = window.setTimeout(() => setShow(true), 5000); return () => window.clearTimeout(t); }, []);
  if (!show) return null;
  return (
    <button className="btn btn-ghost skip-gps" onClick={onSkip}>
      Send now without waiting for GPS <span className="hi" lang="hi">GPS के बिना अभी भेजें</span>
    </button>
  );
}
