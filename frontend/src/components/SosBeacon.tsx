import { useEffect, useRef, useState } from 'react';
import { keepAwake, openBeeper, openTorch, runPattern } from '../lib/sos';

export interface BeaconReport {
  torch: string;
  sound: string;
  wake: string;
}

/**
 * Full-screen SOS beacon: the screen flashes orange/white, and the flashlight
 * and a loud beep follow the same SOS pattern. Keeps the screen awake.
 */
export function SosBeacon({ light, sound, caption, onClose }: { light: boolean; sound: boolean; caption: string; onClose: (r: BeaconReport) => void }) {
  const [on, setOn] = useState(false);
  const [report, setReport] = useState<BeaconReport>({ torch: light ? 'Starting…' : 'Off', sound: sound ? 'Starting…' : 'Off', wake: 'Starting…' });
  const reportRef = useRef(report);
  reportRef.current = report;
  const stopRef = useRef<() => void>(() => {});

  useEffect(() => {
    let cancelled = false;
    const cleanups: (() => void)[] = [];
    (async () => {
      // Full screen where allowed (not on iPhone)
      document.documentElement.requestFullscreen?.().catch(() => {});
      const wake = await keepAwake();
      cleanups.push(wake.release);
      const torch = light ? await openTorch() : null;
      if (torch?.ok) cleanups.push(torch.stop);
      const beeper = sound ? openBeeper() : null;
      if (beeper) cleanups.push(beeper.stop);
      if (cancelled) return cleanups.forEach((c) => c());

      setReport({
        torch: !light ? 'Off' : torch?.ok ? 'Flashing SOS' : `Not available: ${torch && !torch.ok ? torch.reason : ''}`,
        sound: !sound ? 'Off' : beeper ? 'Beeping SOS' : 'Not available in this browser',
        wake: wake.ok ? 'Screen will stay on' : 'This browser cannot keep the screen on: touch it now and then',
      });
      const stopPattern = runPattern((v) => {
        setOn(v);
        if (torch?.ok) torch.set(v);
        beeper?.set(v);
      });
      cleanups.unshift(stopPattern);
    })();
    stopRef.current = () => {
      cancelled = true;
      cleanups.forEach((c) => c());
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    };
    return () => stopRef.current();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const close = () => {
    stopRef.current();
    onClose(reportRef.current);
  };

  return (
    <div className={`beacon ${on ? 'beacon-on' : ''}`} role="dialog" aria-label="SOS beacon">
      <div className="beacon-text">SOS</div>
      <div className="beacon-caption">{caption}</div>
      <div className="beacon-panel">
        <p>🔦 {report.torch}</p>
        <p>🔊 {report.sound}</p>
        <p>📱 {report.wake}</p>
        <p className="small">
          Keep SnowHelp open with the screen on. If the screen locks or you switch apps, most phones stop the sound and the
          flashlight.
        </p>
        <button className="btn beacon-stop" onClick={close}>
          Stop
        </button>
      </div>
    </div>
  );
}
