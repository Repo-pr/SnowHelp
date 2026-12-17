import { describe, expect, it } from 'vitest';
import { bareCode, buildSdp, codeKind, decode, distanceAndBearing, encode, parseMessage, parseSdp } from './p2p';

// A data-channel offer in the shape Chrome produces (addresses and keys made up)
const FP = 'A1:B2:C3:D4:E5:F6:07:18:29:3A:4B:5C:6D:7E:8F:90:01:12:23:34:45:56:67:78:89:9A:AB:BC:CD:DE:EF:F0';
const CHROME_OFFER = [
  'v=0', 'o=- 8812345678901234567 2 IN IP4 127.0.0.1', 's=-', 't=0 0', 'a=group:BUNDLE 0',
  'a=extmap-allow-mixed', 'a=msid-semantic: WMS',
  'm=application 54321 UDP/DTLS/SCTP webrtc-datachannel', 'c=IN IP4 192.168.43.1',
  'a=candidate:1467250027 1 udp 2122260223 192.168.43.1 54321 typ host generation 0 network-id 1 network-cost 10',
  'a=candidate:3510862713 1 udp 2122194687 2c8f9f52-1d7a-4b7e-9a51-0c5f6c1d2e3f.local 51234 typ host generation 0 network-id 2',
  'a=candidate:1467250027 1 tcp 1518280447 192.168.43.1 9 typ host tcptype active generation 0 network-id 1',
  'a=ice-ufrag:Zq3x', 'a=ice-pwd:k9Jd8s7Ua6Yt5Re4Wq3Pl2Mn', 'a=ice-options:trickle',
  `a=fingerprint:sha-256 ${FP}`, 'a=setup:actpass', 'a=mid:0', 'a=sctp-port:5000', 'a=max-message-size:262144',
].join('\r\n') + '\r\n';

describe('compact connection codes', () => {
  it('keeps what a data channel needs and drops the rest', () => {
    const c = parseSdp('offer', CHROME_OFFER);
    expect(c).toEqual({
      type: 'offer', ufrag: 'Zq3x', pwd: 'k9Jd8s7Ua6Yt5Re4Wq3Pl2Mn', fingerprint: FP, setup: 'actpass',
      candidates: [
        { address: '192.168.43.1', port: 54321 },
        { address: '2c8f9f52-1d7a-4b7e-9a51-0c5f6c1d2e3f.local', port: 51234 },
      ],
    });
  });
  it('survives encode -> decode unchanged and stays small enough for an easy QR code', () => {
    const c = parseSdp('offer', CHROME_OFFER);
    const code = encode(c);
    expect(code.startsWith('SH1|o|Zq3x|')).toBe(true);
    expect(code.length).toBeLessThan(200);
    expect(decode(code)).toEqual(c);
  });
  it('rebuilds an SDP that parses back to the same connection details', () => {
    const c = parseSdp('offer', CHROME_OFFER);
    const sdp = buildSdp(c);
    expect(sdp).toContain('m=application 9 UDP/DTLS/SCTP webrtc-datachannel');
    expect(sdp).toContain('a=sctp-port:5000');
    expect(parseSdp('offer', sdp)).toEqual(c);
  });
  it('keeps the answer role', () => {
    const answer = parseSdp('answer', CHROME_OFFER.replace('a=setup:actpass', 'a=setup:active'));
    expect(decode(encode(answer))).toMatchObject({ type: 'answer', setup: 'active' });
  });
  it('rejects codes that are not ours or are damaged', () => {
    expect(() => decode('hello')).toThrow(/not a SnowHelp/);
    expect(() => decode('SH1|o|a|b|AAAA|x|1.2.3.4:5')).toThrow(/damaged/);
    const good = encode(parseSdp('offer', CHROME_OFFER));
    expect(() => decode(good.replace(':54321', ':99999'))).toThrow(/damaged/);
  });
});

describe('telling scanned codes apart (one Connect button on both phones)', () => {
  it('knows a first code from a reply, in either QR form', () => {
    const offer = encode(parseSdp('offer', CHROME_OFFER));
    const answer = encode({ ...parseSdp('offer', CHROME_OFFER), type: 'answer', setup: 'active' });
    const link = `https://example.app/#p2p=${encodeURIComponent(offer)}`;
    expect(codeKind(offer)).toBe('offer');
    expect(codeKind(link)).toBe('offer');
    expect(bareCode(link)).toBe(offer);
    expect(codeKind(answer)).toBe('answer');
  });
  it('ignores QR codes that are not ours', () => {
    expect(codeKind('https://www.google.com/maps/search/?api=1&query=32.2,77.1')).toBeNull();
    expect(codeKind('SOS Priya STRANDED')).toBeNull();
  });
});

describe('messages between phones', () => {
  it('cleans what the other phone sends', () => {
    const m = parseMessage(JSON.stringify({ t: 'status', name: 'x'.repeat(100), people: 500, injuries: ['bleeding'], location: { lat: 32.2, lon: 77.1, accuracy_m: 8, at: 'now' }, sent_at: 't' }));
    expect(m).toMatchObject({ t: 'status', people: 99, injuries: ['bleeding'], location: { lat: 32.2, lon: 77.1 } });
    expect((m as { name: string }).name).toHaveLength(60);
    expect(parseMessage('not json')).toBeNull();
    expect(parseMessage(JSON.stringify({ t: 'evil' }))).toBeNull();
  });
  it('works out distance and direction', () => {
    // about 1.11 km due north
    const north = distanceAndBearing({ lat: 32.0, lon: 77.0 }, { lat: 32.01, lon: 77.0 });
    expect(Math.round(north.metres)).toBe(1112);
    expect(north.compass).toBe('N');
    expect(distanceAndBearing({ lat: 32.0, lon: 77.0 }, { lat: 32.0, lon: 77.01 }).compass).toBe('E');
  });
});
