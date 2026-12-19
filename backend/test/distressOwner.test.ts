import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createHash } from 'node:crypto';

const store = new Map<string, Record<string, unknown>>();
const sent: { to: string[]; subject: string }[] = [];
vi.mock('../src/lib/distressStore', () => ({
  getDistress: async (id: string) => (store.has(id) ? { ...store.get(id) } : null),
  putDistressOnce: async (d: { id: string }) => (store.has(d.id) ? false : (store.set(d.id, { ...d }), true)),
  setNotifyResult: async () => {},
  setKeyIfMissing: async (id: string, h: string) => { const d = store.get(id); if (d && !d.keyHash) d.keyHash = h; },
  setContacts: async (id: string, c: string[]) => { store.get(id)!.contacts = c; },
  setCancelled: async (id: string, at: string) => { const d = store.get(id)!; d.cancelledAt ??= at; },
}));
vi.mock('../src/lib/alerts', () => ({
  contactStates: async (emails: string[]) => Object.fromEntries(emails.map((e) => [e, e.startsWith('ok') ? 'confirmed' : 'not_subscribed'])),
  emailContacts: async (to: string[], m: { subject: string }) => { sent.push({ to, subject: m.subject }); return `published to ${to.length}`; },
  ensureSubscribed: async (emails: string[]) => Object.fromEntries(emails.map((e) => [e, 'pending'])),
}));
vi.mock('../src/lib/limits', () => ({ NETWORK_LIMITS: { newContactsPerHour: 10 }, withinLimit: async () => true }));
vi.mock('../src/lib/tripStore', () => ({ getTrip: async () => null }));

const { handler } = await import('../src/handlers/distress');
const ID = '11111111-2222-4333-8444-555555555555';
const KEY = 'abcdefghijklmnop1234';
const ev = (routeKey: string, body: unknown, key?: string) => ({
  routeKey, body: JSON.stringify(body), isBase64Encoded: false, pathParameters: { id: ID },
  headers: key ? { 'x-sos-key': key } : {}, requestContext: { http: { sourceIp: '1.2.3.4' } },
}) as never;
const res = async (p: Promise<unknown>) => { const r = (await p) as { statusCode: number; body: string }; return { code: r.statusCode, body: JSON.parse(r.body) }; };

describe('SOS owner actions', () => {
  beforeEach(() => { store.clear(); sent.length = 0; });
  const send = (key?: string) => res(handler(ev('POST /api/distress', { id: ID, sent_at: new Date().toISOString(), contacts: [] }, key)));

  it('stores only a hash of the key', async () => {
    await send(KEY);
    expect(store.get(ID)!.keyHash).toBe(createHash('sha256').update(KEY).digest('hex'));
  });
  it('refuses add and cancel without the right key', async () => {
    await send(KEY);
    expect((await res(handler(ev('POST /api/distress/{id}/cancel', {}, 'wrongwrongwrongwrong')))).code).toBe(403);
    expect((await res(handler(ev('POST /api/distress/{id}/contacts', { emails: ['ok@x.in'] })))).code).toBe(403);
  });
  it('adds contacts: emails confirmed ones now, asks the rest to confirm', async () => {
    await send(KEY);
    const r = await res(handler(ev('POST /api/distress/{id}/contacts', { emails: ['ok@x.in', 'new@x.in'] }, KEY)));
    expect(r.code).toBe(200);
    expect(r.body.emailed).toBe(1);
    expect(r.body.contacts['new@x.in']).toBe('pending');
    expect(store.get(ID)!.contacts).toEqual(['ok@x.in', 'new@x.in']);
    expect(sent[0].to).toEqual(['ok@x.in']);
  });
  it('cancels once and tells the contacts', async () => {
    await send(KEY);
    await res(handler(ev('POST /api/distress/{id}/contacts', { emails: ['ok@x.in'] }, KEY)));
    const r = await res(handler(ev('POST /api/distress/{id}/cancel', {}, KEY)));
    expect(r.code).toBe(200);
    expect(r.body.cancelled_at).toBeTruthy();
    expect(sent.at(-1)!.subject).toMatch(/cancelled/);
    expect((await res(handler(ev('POST /api/distress/{id}/cancel', {}, KEY)))).body.already).toBe(true);
    expect((await res(handler(ev('POST /api/distress/{id}/contacts', { emails: ['ok2@x.in'] }, KEY)))).code).toBe(400);
  });
  it('keeps the key from a later retry when a relayed copy came first', async () => {
    await send();
    await send(KEY);
    expect(store.get(ID)!.keyHash).toBeTruthy();
  });
});
