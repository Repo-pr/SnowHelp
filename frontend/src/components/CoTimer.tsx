import { useEffect, useRef, useState } from 'react';
import {
  countdown, dueNow, engineOff, engineOn, exhaustChecked, loadTimer, nextEngineRun, saveTimer, schedule, startTimer,
  type AlarmKind, type CoTimerState,
} from '../lib/coTimer';
import { keepAwake, openBeeper } from '../lib/sos';

const clock = (ms: number) =>
  new Date(ms).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit' });

const ALARM_TEXT: Record<AlarmKind, { title: string; body: string; button: string }> = {
  engine_off: {
    title: 'TURN ENGINE OFF',
    body: 'Check the exhaust pipe for snow. The engine has run 10 minutes: switch it off now to limit carbon monoxide.',
    button: 'Engine is off',
  },
  exhaust: {
    title: 'CHECK THE EXHAUST PIPE FOR SNOW',
    body: 'Clear any snow from the exhaust pipe. If the engine is running, keep one window open a little.',
    button: 'Pipe is clear',
  },
};

/**
 * Feature 17: the 30-minute CO alert timer.
 * The alarm beeps (2.8 kHz, like the SOS beacon), vibrates and fills the screen until tapped.
 */
export function CoTimer() {
  const [s, setS] = useState<CoTimerState | null>(loadTimer);
  const [now, setNow] = useState(Date.now());
  const [awake, setAwake] = useState<'off' | 'on' | 'unsupported'>('off');
  const beeper = useRef<ReturnType<typeof openBeeper>>(null);
  const awakeRef = useRef<{ release: () => void } | null>(null);

  const update = (n: CoTimerState | null) => {
    saveTimer(n);
    setS(n);
  };

  // Sound needs a tap before it can play: open the beeper on any tap in this card
  const [soundReady, setSoundReady] = useState(false);
  const armSound = () => {
    if (!beeper.current) beeper.current = openBeeper();
    setSoundReady(beeper.current !== null);
  };

  // Tick once a second, and re-check at once when the app comes back to the screen
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const t = window.setInterval(tick, 1000);
    document.addEventListener('visibilitychange', tick);
    return () => {
      window.clearInterval(t);
      document.removeEventListener('visibilitychange', tick);
    };
  }, []);

  // Keep the screen on while the timer runs (phones may pause web pages when the screen locks)
  useEffect(() => {
    if (!s) {
      awakeRef.current?.release();
      awakeRef.current = null;
      setAwake('off');
      return;
    }
    if (awakeRef.current) return;
    let cancelled = false;
    void keepAwake().then((w) => {
      if (cancelled) return w.release();
      awakeRef.current = w;
      setAwake(w.ok ? 'on' : 'unsupported');
    });
    return () => {
      cancelled = true;
    };
  }, [s]);
  useEffect(() => () => {
    awakeRef.current?.release();
    beeper.current?.stop();
  }, []);

  const due = s ? dueNow(s, now) : [];
  const ringing = due[0]?.kind ?? null;

  // Beep and vibrate while an alarm is due: 0.5 s on, 0.5 s off
  useEffect(() => {
    if (!ringing) {
      beeper.current?.set(false);
      return;
    }
    let on = false;
    const pulse = () => {
      on = !on;
      beeper.current?.set(on);
      if (on) navigator.vibrate?.(400);
    };
    pulse();
    const t = window.setInterval(pulse, 500);
    return () => {
      window.clearInterval(t);
      beeper.current?.set(false);
    };
  }, [ringing]);

  const ack = (kind: AlarmKind) => {
    if (!s) return;
    const t = Date.now();
    update(kind === 'engine_off' ? engineOff(s, t) : exhaustChecked(s, t));
  };

  if (!s) {
    return (
      <div className="section" onPointerDown={armSound}>
        <h2>Carbon monoxide safety timer</h2>
        <p className="demo-flag" role="note">
          <strong>This is a reminder timer, not a carbon monoxide detector.</strong> It cannot sense CO gas or warn you
          when the air is dangerous. Carry a real CO detector if you can.
        </p>
        <p className="small">
          A loud reminder that tells you to <strong>switch the engine off after 10 minutes</strong> and to{' '}
          <strong>check the exhaust pipe for snow every 30 minutes</strong>. Works with no signal.
        </p>
        <div className="row-links">
          <button className="btn btn-sos" onClick={() => { armSound(); update(startTimer(Date.now(), true)); }}>
            Start: engine is ON
          </button>
          <button className="btn" onClick={() => { armSound(); update(startTimer(Date.now(), false)); }}>
            Start: engine is off
          </button>
        </div>
        <p className="source">Before you switch the engine on, clear snow from the exhaust pipe and open one window a little.</p>
      </div>
    );
  }

  const next = schedule(s);
  const engineDue = next.find((d) => d.kind === 'engine_off');
  const exhaustDue = next.find((d) => d.kind === 'exhaust')!;
  const nextRun = nextEngineRun(s);

  return (
    <div className="section co-timer" onPointerDown={armSound}>
      {ringing && (
        <div className="co-alarm" role="alertdialog" aria-live="assertive" aria-label={ALARM_TEXT[ringing].title}>
          <div className="co-alarm-title">{ALARM_TEXT[ringing].title}</div>
          <p>{ALARM_TEXT[ringing].body}</p>
          <button className="co-alarm-btn" onClick={() => ack(ringing)}>{ALARM_TEXT[ringing].button}</button>
          {due.length > 1 && <p className="small">Then one more alarm.</p>}
          {!soundReady && <p className="small">Tap anywhere on the screen to turn the sound on.</p>}
        </div>
      )}

      <h2>Carbon monoxide safety timer: running</h2>
      <p className="source">A reminder timer only: it cannot sense CO gas. Keep SnowHelp open with the screen on, or the phone may silence it.</p>

      <div className={`co-status ${s.engineOnSince !== null ? 'co-on' : 'co-off'}`}>
        <div className="plan-label">ENGINE</div>
        {s.engineOnSince !== null ? (
          <>
            <div className="co-big">ON · off in {countdown(engineDue!.at - now)}</div>
            <div className="small">Switch off at {clock(engineDue!.at)}</div>
          </>
        ) : (
          <>
            <div className="co-big">OFF</div>
            {nextRun && (
              <div className="small">
                To keep to about 10 minutes an hour, the next run is from {clock(nextRun)}
                {nextRun <= now ? ' (now, if you need the heat)' : ''}.
              </div>
            )}
          </>
        )}
      </div>

      <p>
        <strong>Exhaust pipe check in {countdown(exhaustDue.at - now)}</strong> (at {clock(exhaustDue.at)})
      </p>

      <div className="row-links">
        {s.engineOnSince !== null ? (
          <button className="btn btn-safe" onClick={() => update(engineOff(s, Date.now()))}>I switched the engine off</button>
        ) : (
          <button
            className="btn btn-sos"
            onClick={() => {
              if (confirm('Is the exhaust pipe clear of snow, and one window open a little?')) update(engineOn(s, Date.now()));
            }}
          >
            I switched the engine on
          </button>
        )}
        <button className="btn btn-ghost" onClick={() => update(exhaustChecked(s, Date.now()))}>I just checked the pipe</button>
      </div>

      <p className="source">
        {awake === 'on'
          ? 'The screen stays on while this runs, so the alarm can sound. Dim the brightness to save battery.'
          : 'This phone cannot keep the screen on from a web app.'}{' '}
        Phones can silence web apps when the screen locks: an alarm that is due rings as soon as you open SnowHelp again. As a
        backup, also set your phone’s own alarm clock. Never sleep while the engine runs.
      </p>
      <button className="btn btn-small btn-ghost" onClick={() => { if (confirm('Stop the carbon monoxide alarm?')) update(null); }}>
        Stop the alarm timer
      </button>
    </div>
  );
}
