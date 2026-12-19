import { useEffect, useRef, useState } from 'react';
import { Car, LifeBuoy, Map, Phone } from 'lucide-react';

export const WALKTHROUGH_KEY = 'snowhelp:walkthrough-seen';

const STEPS = [
  { icon: <Map size={34} />, title: 'Plan my trip', text: 'Before you leave, see if the roads to your district are open, risky or closed, and the best time to set off.' },
  { icon: <Car size={34} />, title: 'I’m travelling now', text: 'Start a trip timer. If you don’t check in by your arrival time, your contacts get an email with your last location.' },
  { icon: <LifeBuoy size={34} />, title: 'I’m stranded', text: 'One tap tries every way to get a message out, even with no signal: SMS, a QR code for passers-by, a light and sound beacon.' },
  { icon: <Phone size={34} />, title: 'Call 112 first', text: 'SnowHelp is not an emergency service and never calls anyone for you. If you can call 112, do that first.' },
];

export function walkthroughSeen(): boolean {
  try {
    return localStorage.getItem(WALKTHROUGH_KEY) === '1';
  } catch {
    return true;
  }
}

/** First-run tour: four short cards, about 20 seconds, skippable at every step. */
export function Walkthrough({ onDone }: { onDone: () => void }) {
  const [i, setI] = useState(0);
  const next = useRef<HTMLButtonElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const finish = () => {
    try { localStorage.setItem(WALKTHROUGH_KEY, '1'); } catch { /* private mode: show again next time */ }
    onDone();
  };
  useEffect(() => { next.current?.focus(); }, [i]);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') finish();
      // Keep keyboard focus inside the dialog while it is open
      if (e.key === 'Tab' && box.current) {
        const f = [...box.current.querySelectorAll<HTMLElement>('button')];
        const i = f.indexOf(document.activeElement as HTMLElement);
        if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1]?.focus(); }
        else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0]?.focus(); }
      }
    };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  });
  const s = STEPS[i];
  const last = i === STEPS.length - 1;
  return (
    <div className="tour-backdrop">
      <div className="tour" ref={box} role="dialog" aria-modal="true" aria-labelledby="tour-title" aria-describedby="tour-text">
        <p className="tour-count">Step {i + 1} of {STEPS.length}</p>
        <div className="tour-icon" aria-hidden="true">{s.icon}</div>
        <h2 id="tour-title">{s.title}</h2>
        <p id="tour-text">{s.text}</p>
        <div className="tour-dots" aria-hidden="true">
          {STEPS.map((x, n) => <span key={x.title} className={n === i ? 'on' : ''} />)}
        </div>
        <div className="tour-actions">
          <button className="btn btn-ghost" onClick={finish}>Skip</button>
          <button ref={next} className="btn" onClick={() => (last ? finish() : setI(i + 1))}>{last ? 'Start using SnowHelp' : 'Next'}</button>
        </div>
      </div>
    </div>
  );
}
