import { useState } from 'react';
import { play, stop } from '../lib/voice';

/** Read a SnowHelp text aloud (Amazon Polly). Shows plainly when it can't play. */
export function SpeakButton({ url, label, lang }: { url: string; label: string; lang?: 'hi' | 'en' }) {
  const [state, setState] = useState<'idle' | 'loading' | 'playing' | 'error'>('idle');
  const start = async () => {
    if (state === 'playing') { stop(); setState('idle'); return; }
    setState('loading');
    try {
      const a = await play(url);
      setState('playing');
      a.onended = () => { stop(); setState('idle'); };
    } catch (e) {
      setState((e as Error).message === 'stopped' ? 'idle' : 'error');
    }
  };
  return (
    <span className="speak">
      <button className="btn btn-small btn-ghost speak-btn" onClick={start} aria-live="polite" lang={lang}>
        {state === 'loading' ? '⏳ Loading…' : state === 'playing' ? '⏹ Stop' : `🔊 ${label}`}
      </button>
      {state === 'error' && (
        <span className="small error-text">{navigator.onLine ? 'Couldn’t play right now.' : 'Needs internet the first time.'}</span>
      )}
    </span>
  );
}
