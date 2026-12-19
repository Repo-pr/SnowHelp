import { API_URL } from '../api';

export type VoiceLang = 'en' | 'hi';

export function speakUrl(q: { what: 'guide'; id: string; lang: VoiceLang } | { what: 'verdict'; district: string; lang: VoiceLang }): string {
  const p = new URLSearchParams(q as Record<string, string>);
  return `${API_URL}/api/speak?${p}`;
}

let current: HTMLAudioElement | null = null;

/** Play SnowHelp audio. The service worker keeps guide audio, so a topic played once also plays offline. */
export async function play(url: string): Promise<HTMLAudioElement> {
  current?.pause();
  const res = await fetch(url, { signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const blob = await res.blob();
  const audio = new Audio(URL.createObjectURL(blob));
  current = audio;
  await audio.play();
  return audio;
}

export function stop() {
  current?.pause();
  current = null;
}

/** Fetch every guide topic in one language so the service worker saves it for offline use */
export async function saveForOffline(ids: string[], lang: VoiceLang): Promise<number> {
  let ok = 0;
  for (const id of ids) {
    try {
      const r = await fetch(speakUrl({ what: 'guide', id, lang }), { signal: AbortSignal.timeout(20_000) });
      if (r.ok) { await r.blob(); ok++; }
    } catch { /* keep going */ }
  }
  return ok;
}
