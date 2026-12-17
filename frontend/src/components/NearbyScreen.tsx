import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { INJURY_SHORT, getFix, loadCurrent, loadSettings, type Fix } from '../lib/distress';
import { encodeSpot } from '../lib/spotWords';
import {
  acceptAnswer, answerOffer, describeCandidates, distanceAndBearing, parseMessage, startOffer,
  type Link, type PeerStatus,
} from '../lib/p2p';
import { QrScanner } from './QrScanner';

type Step =
  | { s: 'intro' }
  | { s: 'making' }
  | { s: 'offer'; link: Link; qr: string; scanning: boolean }
  | { s: 'answer'; link: Link; qr: string }
  | { s: 'scan' }
  | { s: 'joining' }
  | { s: 'waiting'; link: Link }
  | { s: 'connected'; link: Link; dc: RTCDataChannel }
  | { s: 'failed'; msg: string; detail?: string };

const linkUrl = (code: string) => `${location.origin}${location.pathname}#p2p=${encodeURIComponent(code)}`;
const qrOf = (text: string) => QRCode.toDataURL(text, { errorCorrectionLevel: 'L', margin: 2, width: 360 });
const clock = (iso: string) => new Date(iso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });

/**
 * Phone to phone over a Wi-Fi hotspot, no internet (feature 8).
 * One phone turns on its hotspot, the other joins it, then they swap two QR codes.
 */
export function NearbyScreen({ joinCode, onClose }: { joinCode?: string; onClose: () => void }) {
  const [step, setStep] = useState<Step>({ s: 'intro' });
  const [peer, setPeer] = useState<PeerStatus | null>(null);
  const [texts, setTexts] = useState<{ me: boolean; text: string; at: string }[]>([]);
  const [draft, setDraft] = useState('');
  const [myFix, setMyFix] = useState<Fix | null>(null);
  const linkRef = useRef<Link | null>(null);

  const fail = (e: unknown, detail?: string) => setStep({ s: 'failed', msg: (e as Error).message ?? String(e), detail });

  // Close the connection when leaving the screen
  useEffect(() => () => linkRef.current?.pc.close(), []);

  const whenOpen = (link: Link, waitMs: number) => {
    linkRef.current = link;
    const timer = window.setTimeout(() => {
      if (link.pc.connectionState !== 'connected') {
        fail(new Error("The phones couldn't reach each other."), `This phone offered: ${describeCandidates(link.local)}. Connection: ${link.pc.connectionState}.`);
      }
    }, waitMs);
    link.channel.then((dc) => {
      window.clearTimeout(timer);
      dc.addEventListener('message', (e) => {
        const m = parseMessage(String(e.data));
        if (m?.t === 'status') setPeer(m);
        if (m?.t === 'text') setTexts((t) => [...t, { me: false, text: m.text, at: m.sent_at }]);
      });
      setStep({ s: 'connected', link, dc });
    });
  };

  const start = async () => {
    setStep({ s: 'making' });
    try {
      // Asking for the camera first lets Chrome show this phone's real local address (it hides it otherwise),
      // and the camera is needed anyway to scan the other phone's code.
      await navigator.mediaDevices?.getUserMedia({ video: true }).then((s) => s.getTracks().forEach((t) => t.stop())).catch(() => {});
      const link = await startOffer();
      if (!link.local.candidates.length) throw new Error('This phone is not on any Wi-Fi or hotspot. Join or turn on the hotspot first.');
      linkRef.current = link;
      setStep({ s: 'offer', link, qr: await qrOf(linkUrl(link.code)), scanning: false });
    } catch (e) {
      fail(e);
    }
  };

  const join = async (code: string) => {
    setStep({ s: 'joining' });
    try {
      const raw = code.includes('#p2p=') ? decodeURIComponent(code.split('#p2p=')[1]) : code;
      const link = await answerOffer(raw);
      if (!link.local.candidates.length) throw new Error('This phone is not on any Wi-Fi or hotspot. Join the other phone’s hotspot first.');
      setStep({ s: 'answer', link, qr: await qrOf(link.code) });
      whenOpen(link, 180_000); // the first phone still has to scan
    } catch (e) {
      fail(e);
    }
  };

  const finish = async (link: Link, code: string) => {
    try {
      await acceptAnswer(link, code);
      setStep({ s: 'waiting', link });
      whenOpen(link, 30_000);
    } catch (e) {
      fail(e);
    }
  };

  useEffect(() => {
    if (joinCode) join(joinCode);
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
            <li><strong>One phone turns on its Wi-Fi hotspot</strong> (Settings, then Hotspot). It works with no signal.</li>
            <li><strong>The other phone joins that hotspot</strong> in its Wi-Fi settings.</li>
            <li>Both open SnowHelp. One presses <strong>Start</strong>, the other presses <strong>Join</strong> and scans.</li>
          </ol>
          <button className="btn btn-wide" onClick={start}>Start: show my code</button>
          <button className="btn btn-wide btn-ghost" onClick={() => setStep({ s: 'scan' })}>Join: scan the other phone</button>
        </div>
      )}

      {step.s === 'making' && <p className="section">Getting this phone ready…</p>}

      {step.s === 'scan' && (
        <div className="section">
          <p><strong>Scan the code on the phone that pressed Start.</strong></p>
          <QrScanner onCode={join} onCancel={() => setStep({ s: 'intro' })} />
        </div>
      )}
      {step.s === 'joining' && <p className="section">Reading the other phone’s code…</p>}

      {step.s === 'offer' && !step.scanning && (
        <div className="section center">
          <p><strong>1. Let the other phone scan this.</strong></p>
          <img className="qr" src={step.qr} alt="Connection code for the other phone" />
          <p className="small muted">They can scan it in SnowHelp (Join), or with their camera app.</p>
          <button className="btn btn-wide" onClick={() => setStep({ ...step, scanning: true })}>2. Now scan their code</button>
        </div>
      )}
      {step.s === 'offer' && step.scanning && (
        <div className="section">
          <p><strong>2. Scan the code now showing on the other phone.</strong></p>
          <QrScanner onCode={(c) => finish(step.link, c)} onCancel={() => setStep({ ...step, scanning: false })} />
        </div>
      )}

      {step.s === 'answer' && (
        <div className="section center">
          <p><strong>Show this to the first phone</strong> and let it scan. You will connect when it does.</p>
          <img className="qr" src={step.qr} alt="Reply code for the first phone" />
        </div>
      )}

      {step.s === 'waiting' && <p className="section">Connecting… keep both phones on the same hotspot.</p>}

      {step.s === 'failed' && (
        <div className="section" role="alert">
          <p className="error-text"><strong>{step.msg}</strong></p>
          {step.detail && <p className="small muted">{step.detail}</p>}
          <p className="small">Check that both phones are on the same hotspot, keep the screens on, and try again.</p>
          <button className="btn btn-wide" onClick={() => { linkRef.current?.pc.close(); setStep({ s: 'intro' }); }}>Start again</button>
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
