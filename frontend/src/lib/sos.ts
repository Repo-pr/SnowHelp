/**
 * SOS signalling with the phone itself: flashlight, sound and screen, all in
 * the Morse SOS pattern (··· ––– ···), plus keeping the screen awake.
 * No network needed.
 *
 * Timing: dot 250 ms, dash 750 ms, gap 250 ms, letter gap 750 ms, pause 1750 ms.
 * The fastest the screen changes is 2 times a second, below the 3 flashes per
 * second that can trigger photosensitive seizures.
 */

const DOT = 250;
const DASH = 750;
const GAP = 250;
const LETTER = 750;
const WORD = 1750;

/** [on, ms] steps of one SOS cycle (about 9.5 s) */
export const SOS_STEPS: [boolean, number][] = (() => {
  const s: [boolean, number][] = [];
  const letter = (len: number) => {
    for (let k = 0; k < 3; k++) {
      s.push([true, len]);
      s.push([false, k < 2 ? GAP : 0]);
    }
  };
  letter(DOT);
  s[s.length - 1] = [false, LETTER];
  letter(DASH);
  s[s.length - 1] = [false, LETTER];
  letter(DOT);
  s[s.length - 1] = [false, WORD];
  return s;
})();

/** Runs fn(on) through the SOS pattern until stopped */
export function runPattern(fn: (on: boolean) => void): () => void {
  let stopped = false;
  let k = 0;
  let timer = 0;
  const step = () => {
    if (stopped) return;
    const [on, ms] = SOS_STEPS[k];
    fn(on);
    k = (k + 1) % SOS_STEPS.length;
    timer = window.setTimeout(step, ms);
  };
  step();
  return () => {
    stopped = true;
    window.clearTimeout(timer);
    fn(false);
  };
}

// ---------- Flashlight ----------

export type TorchResult = { ok: true; set: (on: boolean) => void; stop: () => void } | { ok: false; reason: string };

/**
 * Turn on the camera and check whether it lets us use its torch.
 * Works in Chrome on many Android phones. Not in Safari (iPhone) or Firefox,
 * and not on laptops. The camera stays open while the torch is in use.
 */
export async function openTorch(): Promise<TorchResult> {
  if (!navigator.mediaDevices?.getUserMedia) return { ok: false, reason: 'This browser cannot use the camera.' };
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } } });
  } catch (e) {
    const name = (e as Error).name;
    return { ok: false, reason: name === 'NotAllowedError' ? 'Camera permission was refused, so the flashlight cannot be used.' : 'No camera found.' };
  }
  const track = stream.getVideoTracks()[0];
  const stopAll = () => stream.getTracks().forEach((t) => t.stop());
  const caps = (track.getCapabilities?.() ?? {}) as MediaTrackCapabilities & { torch?: boolean };
  let supported = caps.torch === true;
  // Some phones only report it through ImageCapture
  if (!supported && 'ImageCapture' in window) {
    try {
      const ic = new (window as unknown as { ImageCapture: new (t: MediaStreamTrack) => { getPhotoCapabilities(): Promise<{ fillLightMode?: string[] }> } }).ImageCapture(track);
      const pc = await ic.getPhotoCapabilities();
      supported = !!pc.fillLightMode?.includes('flash') || !!pc.fillLightMode?.includes('torch');
    } catch {
      /* not supported */
    }
  }
  if (!supported) {
    stopAll();
    return { ok: false, reason: 'This phone or browser does not let web apps control the flashlight. Use the screen beacon, or your phone’s own torch.' };
  }
  const set = (on: boolean) => {
    track.applyConstraints({ advanced: [{ torch: on } as MediaTrackConstraintSet] }).catch(() => {});
  };
  return { ok: true, set, stop: () => { set(false); stopAll(); } };
}

// ---------- Sound ----------

/** A loud, high beep (about 2.8 kHz, where phone speakers are loudest and it carries well). */
export function openBeeper(): { set: (on: boolean) => void; stop: () => void } | null {
  const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  const ctx = new Ctx();
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'square';
  osc.frequency.value = 2800;
  gain.gain.value = 0;
  osc.connect(gain).connect(ctx.destination);
  osc.start();
  void ctx.resume();
  return {
    set: (on) => {
      // Phones suspend audio when the screen locks or the app goes to the background
      if (on && ctx.state !== 'running') void ctx.resume();
      gain.gain.setTargetAtTime(on ? 0.9 : 0, ctx.currentTime, 0.005);
    },
    stop: () => {
      gain.gain.value = 0;
      osc.stop();
      void ctx.close();
    },
  };
}

// ---------- Keep the screen on ----------

/** Keeps the screen awake while the page is visible; asks again when the user comes back. */
export async function keepAwake(): Promise<{ ok: boolean; release: () => void }> {
  const wl = (navigator as Navigator & { wakeLock?: { request(t: 'screen'): Promise<{ release(): Promise<void> }> } }).wakeLock;
  if (!wl) return { ok: false, release: () => {} };
  let lock: { release(): Promise<void> } | null = null;
  const get = async () => {
    try {
      lock = await wl.request('screen');
    } catch {
      lock = null;
    }
  };
  const onVis = () => {
    if (document.visibilityState === 'visible') void get();
  };
  await get();
  document.addEventListener('visibilitychange', onVis);
  return {
    ok: lock !== null,
    release: () => {
      document.removeEventListener('visibilitychange', onVis);
      void lock?.release().catch(() => {});
    },
  };
}
