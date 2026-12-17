import { useEffect, useState } from 'react';

/** Shows whether SnowHelp has been saved on this phone, so the tools work with no signal. */
export function OfflineReady() {
  const [ready, setReady] = useState<boolean | null>(null);
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return setReady(false);
    let live = true;
    if (navigator.serviceWorker.controller) setReady(true);
    void navigator.serviceWorker.ready.then(() => live && setReady(true));
    const t = window.setTimeout(() => live && setReady((r) => r ?? false), 4000);
    return () => {
      live = false;
      window.clearTimeout(t);
    };
  }, []);
  if (ready === null) return null;
  return ready ? (
    <p className="offline-ready ok">✓ Saved on this phone: everything on this page works with no signal.</p>
  ) : (
    <p className="offline-ready no">Not saved for offline use yet. Open SnowHelp once with signal, in Chrome or Safari, to save it.</p>
  );
}
