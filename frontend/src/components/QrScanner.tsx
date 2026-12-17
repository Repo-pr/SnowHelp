import { useEffect, useRef, useState } from 'react';

interface Detector {
  detect(source: HTMLVideoElement): Promise<{ rawValue: string }[]>;
}
declare global {
  interface Window {
    BarcodeDetector?: new (opts: { formats: string[] }) => Detector;
  }
}

export const canScan = () => typeof window !== 'undefined' && !!window.BarcodeDetector && !!navigator.mediaDevices?.getUserMedia;

/** Scans a QR code with the back camera (Chrome on Android has the scanner built in). Works offline. */
export function QrScanner({ onCode, onCancel, continuous = false }: {
  onCode: (text: string) => void;
  onCancel?: () => void;
  /** keep scanning after a code (each new code reported once) */
  continuous?: boolean;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const handler = useRef(onCode);
  handler.current = onCode;
  const last = useRef('');
  const [error, setError] = useState<string | null>(null);
  const [typed, setTyped] = useState('');

  useEffect(() => {
    if (!canScan()) {
      setError("This browser can't scan QR codes. Use Chrome on Android, or paste the code below.");
      return;
    }
    let stream: MediaStream | null = null;
    let timer = 0;
    let stopped = false;
    const detector = new window.BarcodeDetector!({ formats: ['qr_code'] });
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: 'environment' }, audio: false })
      .then(async (s) => {
        stream = s;
        if (stopped || !video.current) return;
        video.current.srcObject = s;
        await video.current.play().catch(() => {});
        const tick = async () => {
          if (stopped || !video.current) return;
          try {
            const found = await detector.detect(video.current);
            const value = found[0]?.rawValue;
            if (value && value !== last.current) {
              last.current = value;
              handler.current(value);
              if (!continuous) return;
            }
          } catch {
            /* frame not ready yet */
          }
          timer = window.setTimeout(tick, 250);
        };
        tick();
      })
      .catch(() => setError('SnowHelp needs the camera to scan. Allow it in the browser, or paste the code below.'));
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  return (
    <div className="scanner">
      {!error && <video ref={video} playsInline muted className="scanner-video" aria-label="Camera view for scanning" />}
      {error && <p className="small error-text" role="alert">{error}</p>}
      <details className="small">
        <summary>Paste the code instead</summary>
        <textarea rows={3} value={typed} onChange={(e) => setTyped(e.target.value)} />
        <button className="btn btn-small" disabled={!typed.trim()} onClick={() => handler.current(typed.trim())}>Use this code</button>
      </details>
      {onCancel && <button className="btn btn-ghost" onClick={onCancel}>Cancel</button>}
    </div>
  );
}
