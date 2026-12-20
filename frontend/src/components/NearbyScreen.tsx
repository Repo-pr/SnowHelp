import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { INJURY_SHORT, getFix, loadCurrent, loadSettings, type Fix } from '../lib/distress';
import { encodeSpot } from '../lib/spotWords';
import {
  acceptAnswer, answerOffer, bareCode, codeKind, describeCandidates, distanceAndBearing, parseMessage, startOffer,
  type Link, type PeerStatus,
} from '../lib/p2p';
import { QrScanner } from './QrScanner';

type Step =
  | { s: 'intro' }
  | { s: 'making' }
  | { s: 'pairing'; qr: string; replying: boolean; busy: string | null }
  | { s: 'connected'; link: Link; dc: RTCDataChannel }
  | { s: 'failed'; msg: string; detail?: string };

const linkUrl = (code: string) => `${location.origin}${location.pathname}#p2p=${encodeURIComponent(code)}`;
const qrOf = (text: string) => QRCode.toDataURL(text, { errorCorrectionLevel: 'L', margin: 2, width: 360 });
const clock = (iso: string) => new Date(iso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' });
const WAIT_MS = 90_000;

/**
 * Phone to phone over a Wi-Fi hotspot, no internet (feature 8).
 * Both phones press the same button. Each shows a code and scans at the same time;
 * whichever scans first replies, and the other scans the reply. No server is involved.
 */
export function NearbyScreen({ joinCode, onClose }: { joinCode?: string; onClose: () => void }) {
  const [step, setStep] = useState<Step>({ s: 'intro' });
  const [peer, setPeer] = useState<PeerStatus | null>(null);
  const [texts, setTexts] = useState<{ me: boolean; text: string; at: string }[]>([]);
  const [draft, setDraft] = useState('');
  const [myFix, setMyFix] = useState<Fix | null>(null);
  const offerRef = useRef<Link | null>(null); // my own first code
  const replyRef = useRef<Link | null>(null); // my reply to their first code
  const acceptedRef = useRef(false);
  const connectedRef = useRef(false);
  const timerRef = useRef(0);

  const closeAll = () => {
    window.clearTimeout(timerRef.current);
    offerRef.current?.pc.close();
    replyRef.current?.pc.close();
    offerRef.current = replyRef.current = null;
    acceptedRef.current = connectedRef.current = false;
  };
  useEffect(() => closeAll, []);

  const fail = (e: unknown, detail?: string) => {
    closeAll();
    setStep({ s: 'failed', msg: (e as Error).message ?? String(e), detail });
  };

  const armTimeout = () => {
    window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      if (connectedRef.current) return;
      const mine = offerRef.current ?? replyRef.current;
      fail(new Error("The phones couldn't reach each other."),
        mine ? `This phone offered: ${describeCandidates(mine.local)}. Connection: ${mine.pc.connectionState}.` : undefined);
    }, WAIT_MS);
  };

  // Whichever connection opens first is used; the other is closed.
  const listen = (link: Link) => {
    link.channel.then((dc) => {
      if (connectedRef.current) return;
      connectedRef.current = true;
      window.clearTimeout(timerRef.current);
      for (const other of [offerRef.current, replyRef.current]) if (other && other !== link) other.pc.close();
      dc.addEventListener('message', (e) => {
        const m = parseMessage(String(e.data));
        if (m?.t === 'status') setPeer(m);
        if (m?.t === 'text') setTexts((t) => [...t, { me: false, text: m.text, at: m.sent_at }]);
      });
      setStep({ s: 'connected', link, dc });
    });
  };

  const onScan = async (text: string) => {
    const kind = codeKind(text);
    if (!kind || connectedRef.current) return;
    try {
      if (kind === 'offer' && !replyRef.current) {
        // They showed their first code: reply to it, and show the reply for them to scan.
        setStep((st) => (st.s === 'pairing' ? { ...st, busy: 'Got their code. Making your reply…' } : st));
        const reply = await answerOffer(bareCode(text));
        replyRef.current = reply;
        listen(reply);
        armTimeout();
        setStep({ s: 'pairing', qr: await qrOf(reply.code), replying: true, busy: null });
      } else if (kind === 'answer' && offerRef.current && !acceptedRef.current) {
        // They replied to my first code: that's all we need.
        acceptedRef.current = true;
        setStep((st) => (st.s === 'pairing' ? { ...st, busy: 'Got their reply. Connecting…' } : st));
        await acceptAnswer(offerRef.current, bareCode(text));
        armTimeout();
      }
    } catch (e) {
      fail(e);
    }
  };

  const start = async (scanned?: string) => {
    closeAll();
    setStep({ s: 'making' });
    try {
      // Asking for the camera first lets Chrome show this phone's real local address (it hides it otherwise),
      // and the camera is needed anyway to scan the other phone's code.
      await navigator.mediaDevices?.getUserMedia({ video: true }).then((st) => st.getTracks().forEach((t) => t.stop())).catch(() => {});
      const offer = await startOffer();
      if (!offer.local.candidates.length) throw new Error('This phone is not on any Wi-Fi or hotspot. Turn on the hotspot, or join the other phone\u2019s hotspot, first.');
      offerRef.current = offer;
      listen(offer);
      setStep({ s: 'pairing', qr: await qrOf(linkUrl(offer.code)), replying: false, busy: null });
      if (scanned) await onScan(scanned);
    } catch (e) {
      fail(e);
    }
  };

  // Opened from the other phone's QR with the camera app: start and reply straight away.
  useEffect(() => {
    if (joinCode) start(joinCode);
  }, [joinCode]);

  // Once connected: send my status now and every 30 seconds
  const connected = step.s === 'connected' ? step.dc : null;
  useEffect(() => {
    if (!connected) return;
    const send = async () => {
      const fix = await getFix(15_000);
      if (fix) setMyFix(fix);
      const s = loadSettings();
      const p = loadCurrent()?.payload;
      const msg: PeerStatus = {
        t: 'status',
        name: s.name || 'Someone nearby',
        people: p?.people ?? 1,
        injuries: p?.injuries ?? [],
        fuel: p?.fuel ?? 'unknown',
        note: p?.note ?? '',
        location: fix,
        spot: fix ? encodeSpot(fix.lat, fix.lon) : null,
        sent_at: new Date().toISOString(),
      };
      if (connected.readyState === 'open') connected.send(JSON.stringify(msg));
    };
    send();
    const t = window.setInterval(send, 30_000);
    const closed = () => setStep({ s: 'failed', msg: 'The other phone disconnected.', detail: 'Start again to reconnect.' });
    connected.addEventListener('close', closed);
    return () => {
      window.clearInterval(t);
      connected.removeEventListener('close', closed);
    };
  }, [connected]);

  const sendText = () => {
    if (!connected || !draft.trim()) return;
    const msg = { t: 'text', text: draft.trim().slice(0, 500), sent_at: new Date().toISOString() };
    connected.send(JSON.stringify(msg));
    setTexts((t) => [...t, { me: true, text: msg.text, at: msg.sent_at }]);
    setDraft('');
  };

  const away = peer?.location && myFix ? distanceAndBearing(myFix, peer.location) : null;

  return (
    <section className="card nearby" aria-labelledby="nearby-title">
      <div className="section">
        <button className="btn btn-small btn-ghost back" onClick={onClose}>Back</button>
        <h2 id="nearby-title">Phone to phone, no signal</h2>
        <p className="small muted">
          Share your SOS details and location with a phone next to you, over Wi-Fi, with no mobile signal or internet.
          It does not reach anyone further away, and it does not call for help.
        </p>
      </div>

      {step.s === 'intro' && (
        <div className="section">
          <ol className="steps">
            <li><strong>One phone turns on its hotspot</strong> (pull down the quick settings, tap Hotspot). It works with no signal.</li>
            <li><strong>The other phone joins that hotspot</strong> in its Wi-Fi settings.</li>
            <li><strong>Both press Connect</strong>, then point one phone&rsquo;s camera at the other&rsquo;s screen, and then the other way round.</li>
          </ol>
          <button className="btn btn-wide" onClick={() => start()}>Connect</button>
        </div>
      )}

      {step.s === 'making' && <p className="section">Getting this phone ready…</p>}

      {step.s === 'pairing' && (
        <div className="section center">
          <p>
            <strong>{step.replying
              ? 'Now let the other phone scan this.'
              : 'Point this camera at the other phone\u2019s screen, or let it scan this one.'}</strong>
          </p>
          <img className="qr" src={step.qr} alt={step.replying ? 'Reply code for the other phone' : 'Connection code for the other phone'} />
          {step.busy && <p className="small">{step.busy}</p>}
          <p className="small muted">You connect as soon as each phone has scanned the other once.</p>
          <QrScanner continuous onCode={onScan} />
        </div>
      )}

      {step.s === 'failed' && (
        <div className="section" role="alert">
          <p className="error-text"><strong>{step.msg}</strong></p>
          {step.detail && <p className="small muted">{step.detail}</p>}
          <p className="small">Check that both phones are on the same hotspot, keep the screens on, and try again.</p>
          <button className="btn btn-wide" onClick={() => { closeAll(); setStep({ s: 'intro' }); }}>Start again</button>
        </div>
      )}

      {step.s === 'connected' && (
        <>
          <div className="section">
            <p className="ok-text"><strong>Connected.</strong> Your details and location go to the other phone every 30 seconds. Keep this screen open.</p>
          </div>
          <div className="section">
            <h3>The other phone</h3>
            {!peer ? (
              <p className="small muted">Waiting for their details…</p>
            ) : (
              <ul className="peer">
                <li><strong>{peer.name}</strong>, {peer.people} {peer.people === 1 ? 'person' : 'people'}</li>
                {peer.injuries.length > 0 && <li>Injuries: {peer.injuries.map((i) => INJURY_SHORT[i] ?? i).join(', ')}</li>}
                {peer.fuel !== 'unknown' && <li>Fuel: {peer.fuel.replace('_', ' ')}</li>}
                {peer.note && <li>Note: {peer.note}</li>}
                {peer.location ? (
                  <li>
                    Location: {peer.location.lat.toFixed(5)}, {peer.location.lon.toFixed(5)} (±{Math.round(peer.location.accuracy_m)} m)
                    {peer.spot && <> · spot words <strong>{peer.spot}</strong></>}
                    {away && <> · about <strong>{away.metres < 1000 ? `${Math.round(away.metres)} m` : `${(away.metres / 1000).toFixed(1)} km`} {away.compass}</strong> of you</>}
                  </li>
                ) : (
                  <li className="muted">Their phone has no GPS fix yet.</li>
                )}
                <li className="small muted">Last update {clock(peer.sent_at)}</li>
              </ul>
            )}
          </div>
          <div className="section form">
            <h3>Messages</h3>
            {texts.map((t, i) => (
              <p key={i} className={t.me ? 'msg-me' : 'msg-them'}>
                <span className="small muted">{t.me ? 'You' : 'Them'} {clock(t.at)}: </span>{t.text}
              </p>
            ))}
            <label>
              Message
              <input value={draft} maxLength={500} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && sendText()} />
            </label>
            <button className="btn" disabled={!draft.trim()} onClick={sendText}>Send to the other phone</button>
          </div>
        </>
      )}
    </section>
  );
}
