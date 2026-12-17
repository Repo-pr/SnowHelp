import { COVERAGE_CHECKED_ON, coverageFor } from '../lib/coverage';

/** Dead-zone warning: where official drive tests found weak or no mobile signal. */
export function SignalWarning({ slug, compact = false }: { slug: string; compact?: boolean }) {
  if (!slug) return null;
  const c = coverageFor(slug);
  return (
    <section className="card signal" aria-labelledby="signal-title">
      <div className="section">
        <h2 id="signal-title">📵 You may lose signal on this road</h2>
        {c.measured ? (
          <>
            <p className="small">
              In TRAI’s drive test, these stretches had too weak a signal for part of the drive:
            </p>
            <ul className="signal-routes">
              {c.routes.map((r) => (
                <li key={r.name}>
                  <strong>{r.name}:</strong> up to {r.worst}% of readings too weak.{' '}
                  <span className="muted small">
                    {r.gaps.map((g) => `${g.operator} ${g.pct}%`).join(' · ')}
                  </span>
                </li>
              ))}
            </ul>
            <p className="source">
              Source:{' '}
              <a href={c.url} target="_blank" rel="noreferrer">
                {c.source}
              </a>
              .{c.note ? ` ${c.note}` : ''}
            </p>
          </>
        ) : (
          <p className="small">
            TRAI has not published a drive test for roads in this district, so SnowHelp can’t say where the signal
            drops. On mountain roads, plan as if it will.
          </p>
        )}
        {!compact && (
          <>
            <p className="small">
              <strong>Before you lose signal:</strong>
            </p>
            <ul className="small">
              <li>Start a trip alert in “My trip”. If you don’t press “I’m safe” in time, SnowHelp’s server emails your contacts, even when your phone has no signal.</li>
              <li>Open this district’s road status now. SnowHelp keeps the last one you opened for offline use.</li>
              <li>A text message or a 112 call can sometimes get through where mobile data can’t.</li>
            </ul>
          </>
        )}
        <p className="source">Signal data checked {COVERAGE_CHECKED_ON}.</p>
      </div>
    </section>
  );
}
