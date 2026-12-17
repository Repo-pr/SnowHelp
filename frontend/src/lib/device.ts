/**
 * A random id for this phone, made once and kept on the phone. The server uses only
 * a fingerprint of it, to limit how many reports or alert sign-ups one phone can send.
 * It is not linked to the person, their trip or their SOS.
 */
const KEY = 'snowhelp:device';

export function deviceId(): string {
  let id = localStorage.getItem(KEY);
  if (!id || !/^[A-Za-z0-9-]{8,64}$/.test(id)) {
    id = crypto.randomUUID?.() ?? Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
    localStorage.setItem(KEY, id);
  }
  return id;
}
