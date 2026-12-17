/**
 * Phone to phone with no internet (feature 8): two phones on the same Wi-Fi hotspot
 * talk over a WebRTC data channel. There is no signalling server: the two phones
 * swap their connection details by showing and scanning QR codes.
 *
 *   Phone A: "Start"  -> offer  -> shows QR 1
 *   Phone B: scans QR 1 -> answer -> shows QR 2
 *   Phone A: scans QR 2 -> connected
 *
 * A full WebRTC offer is about 1-2 KB, too big for a QR that scans easily, so only the
 * parts a data channel needs are sent (about 150 characters) and the rest is rebuilt.
 * No STUN or TURN server is used: on one hotspot the phones' local addresses are enough.
 */

export const PREFIX = 'SH1';

export interface Compact {
  type: 'offer' | 'answer';
  ufrag: string;
  pwd: string;
  fingerprint: string; // sha-256, as AA:BB:...
  setup: 'actpass' | 'active' | 'passive';
  candidates: { address: string; port: number }[];
}

const SETUP_CODE = { actpass: 'x', active: 'a', passive: 'p' } as const;
const SETUP_FROM = { x: 'actpass', a: 'active', p: 'passive' } as const;

const toB64url = (bytes: number[]) =>
  btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromB64url = (s: string) =>
  Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

/** Read the parts a data channel needs from a full SDP. */
export function parseSdp(type: 'offer' | 'answer', sdp: string): Compact {
  const line = (name: string) => sdp.match(new RegExp(`^a=${name}:(.+)$`, 'm'))?.[1].trim();
  const ufrag = line('ice-ufrag');
  const pwd = line('ice-pwd');
  const fp = line('fingerprint');
  const setup = line('setup') as Compact['setup'] | undefined;
  if (!ufrag || !pwd || !fp || !setup) throw new Error('This connection offer is incomplete.');
  const [algo, hex] = fp.split(/\s+/);
  if (algo.toLowerCase() !== 'sha-256') throw new Error('Unexpected connection fingerprint.');

  const candidates: Compact['candidates'] = [];
  for (const m of sdp.matchAll(/^a=candidate:\S+ 1 udp \d+ (\S+) (\d+) typ host/gim)) {
    const c = { address: m[1], port: Number(m[2]) };
    if (!candidates.some((x) => x.address === c.address && x.port === c.port)) candidates.push(c);
  }
  return { type, ufrag, pwd, fingerprint: hex.toUpperCase(), setup, candidates };
}

/** Compact text for the QR code: SH1|o|ufrag|pwd|fp|setup|addr:port,addr:port */
export function encode(c: Compact): string {
  const fp = toB64url(c.fingerprint.split(':').map((h) => parseInt(h, 16)));
  const cands = c.candidates.map((x) => `${x.address}:${x.port}`).join(',');
  return [PREFIX, c.type[0], c.ufrag, c.pwd, fp, SETUP_CODE[c.setup], cands].join('|');
}

export function decode(text: string): Compact {
  const parts = text.trim().split('|');
  if (parts.length !== 7 || parts[0] !== PREFIX) throw new Error('This is not a SnowHelp phone-to-phone code.');
  const [, t, ufrag, pwd, fp, setup, cands] = parts;
  if (t !== 'o' && t !== 'a') throw new Error('This is not a SnowHelp phone-to-phone code.');
  if (!(setup in SETUP_FROM)) throw new Error('This code is damaged. Scan it again.');
  const bytes = fromB64url(fp);
  if (bytes.length !== 32) throw new Error('This code is damaged. Scan it again.');
  const candidates = cands
    ? cands.split(',').map((x) => {
        const i = x.lastIndexOf(':');
        return { address: x.slice(0, i), port: Number(x.slice(i + 1)) };
      })
    : [];
  if (candidates.some((c) => !c.address || !(c.port > 0 && c.port < 65536))) throw new Error('This code is damaged. Scan it again.');
  return {
    type: t === 'o' ? 'offer' : 'answer',
    ufrag, pwd,
    fingerprint: bytes.map((b) => b.toString(16).padStart(2, '0').toUpperCase()).join(':'),
    setup: SETUP_FROM[setup as keyof typeof SETUP_FROM],
    candidates,
  };
}

/** Rebuild a minimal data-channel SDP from the compact form. */
/** What a scanned code is: an offer (first code), an answer (reply code), or not ours. Accepts the #p2p= link too. */
export function codeKind(text: string): 'offer' | 'answer' | null {
  const raw = text.includes('#p2p=') ? decodeURIComponent(text.split('#p2p=')[1]) : text.trim();
  try {
    return decode(raw).type;
  } catch {
    return null;
  }
}

/** The bare code inside a scanned QR (strips the #p2p= link form). */
export const bareCode = (text: string) => (text.includes('#p2p=') ? decodeURIComponent(text.split('#p2p=')[1]) : text.trim());

export function buildSdp(c: Compact): string {
  const lines = [
    'v=0',
    'o=- 4611731400430051336 2 IN IP4 127.0.0.1',
    's=-',
    't=0 0',
    'a=group:BUNDLE 0',
    'a=msid-semantic: WMS',
    'm=application 9 UDP/DTLS/SCTP webrtc-datachannel',
    'c=IN IP4 0.0.0.0',
    ...c.candidates.map((x, i) =>
      `a=candidate:${i + 1} 1 udp ${2122260223 - i} ${x.address} ${x.port} typ host generation 0 network-cost 999`),
    'a=end-of-candidates',
    `a=ice-ufrag:${c.ufrag}`,
    `a=ice-pwd:${c.pwd}`,
    `a=fingerprint:sha-256 ${c.fingerprint}`,
    `a=setup:${c.setup}`,
    'a=mid:0',
    'a=sctp-port:5000',
    'a=max-message-size:262144',
  ];
  return lines.join('\r\n') + '\r\n';
}

/** The addresses in a code, in words (shown on screen to help when a connection fails). */
export function describeCandidates(c: Compact): string {
  if (!c.candidates.length) return 'no local address';
  return c.candidates.map((x) => (x.address.endsWith('.local') ? 'hidden address (.local)' : x.address)).join(', ');
}

// ---------- the connection ----------

export interface PeerStatus {
  t: 'status';
  name: string;
  people: number;
  injuries: string[];
  fuel: string;
  note: string;
  location: { lat: number; lon: number; accuracy_m: number; at: string } | null;
  spot: string | null;
  sent_at: string;
}
export interface PeerText {
  t: 'text';
  text: string;
  sent_at: string;
}
export type PeerMessage = PeerStatus | PeerText;

export function parseMessage(raw: string): PeerMessage | null {
  try {
    const m = JSON.parse(raw);
    if (m?.t === 'text' && typeof m.text === 'string') return { t: 'text', text: m.text.slice(0, 500), sent_at: String(m.sent_at) };
    if (m?.t === 'status' && typeof m.name === 'string') {
      const loc = m.location;
      return {
        t: 'status',
        name: m.name.slice(0, 60),
        people: Math.max(1, Math.min(99, Number(m.people) || 1)),
        injuries: Array.isArray(m.injuries) ? m.injuries.map(String).slice(0, 10) : [],
        fuel: String(m.fuel ?? 'unknown'),
        note: String(m.note ?? '').slice(0, 280),
        location: loc && Number.isFinite(loc.lat) && Number.isFinite(loc.lon)
          ? { lat: loc.lat, lon: loc.lon, accuracy_m: Number(loc.accuracy_m) || 0, at: String(loc.at) } : null,
        spot: typeof m.spot === 'string' ? m.spot : null,
        sent_at: String(m.sent_at),
      };
    }
  } catch {
    /* not JSON */
  }
  return null;
}

/** Distance in metres and compass bearing from a to b. */
export function distanceAndBearing(a: { lat: number; lon: number }, b: { lat: number; lon: number }) {
  const R = 6_371_000;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  const metres = 2 * R * Math.asin(Math.sqrt(h));
  const y = Math.sin(dLon) * Math.cos(rad(b.lat));
  const x = Math.cos(rad(a.lat)) * Math.sin(rad(b.lat)) - Math.sin(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.cos(dLon);
  const deg = (Math.atan2(y, x) * 180) / Math.PI;
  const bearing = (deg + 360) % 360;
  const compass = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(bearing / 45) % 8];
  return { metres, bearing, compass };
}

/** Wait until ICE has found every local address (no trickle: everything goes in one QR). */
function gathered(pc: RTCPeerConnection, timeoutMs = 4000): Promise<void> {
  return new Promise((resolve) => {
    if (pc.iceGatheringState === 'complete') return resolve();
    const t = setTimeout(resolve, timeoutMs);
    pc.addEventListener('icegatheringstatechange', () => {
      if (pc.iceGatheringState === 'complete') {
        clearTimeout(t);
        resolve();
      }
    });
  });
}

export interface Link {
  pc: RTCPeerConnection;
  channel: Promise<RTCDataChannel>;
  code: string; // what to show as a QR
  local: Compact;
}

const config: RTCConfiguration = { iceServers: [] }; // no STUN/TURN: local network only

/** Phone A: make the first code. */
export async function startOffer(): Promise<Link> {
  const pc = new RTCPeerConnection(config);
  const dc = pc.createDataChannel('snowhelp', { ordered: true });
  const channel = new Promise<RTCDataChannel>((resolve) => dc.addEventListener('open', () => resolve(dc)));
  await pc.setLocalDescription(await pc.createOffer());
  await gathered(pc);
  const local = parseSdp('offer', pc.localDescription!.sdp);
  return { pc, channel, code: encode(local), local };
}

/** Phone B: answer phone A's code, and make the code A must scan back. */
export async function answerOffer(offerCode: string): Promise<Link> {
  const offer = decode(offerCode);
  if (offer.type !== 'offer') throw new Error('That is a reply code, not a first code.');
  const pc = new RTCPeerConnection(config);
  const channel = new Promise<RTCDataChannel>((resolve) =>
    pc.addEventListener('datachannel', (e) => {
      const dc = e.channel;
      if (dc.readyState === 'open') resolve(dc);
      else dc.addEventListener('open', () => resolve(dc));
    }));
  await pc.setRemoteDescription({ type: 'offer', sdp: buildSdp(offer) });
  await pc.setLocalDescription(await pc.createAnswer());
  await gathered(pc);
  const local = parseSdp('answer', pc.localDescription!.sdp);
  return { pc, channel, code: encode(local), local };
}

/** Phone A: finish with phone B's code. */
export async function acceptAnswer(link: Link, answerCode: string) {
  const answer = decode(answerCode);
  if (answer.type !== 'answer') throw new Error('That is a first code, not a reply code.');
  await link.pc.setRemoteDescription({ type: 'answer', sdp: buildSdp(answer) });
}
