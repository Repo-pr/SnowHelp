import type { WeatherWarnings as WW } from '../types';

const SEVERITY: Record<string, { word: string; tone: string }> = {
  Extreme: { word: 'Extreme', tone: 'sev-high' },
  Severe: { word: 'Severe', tone: 'sev-high' },
  Moderate: { word: 'Moderate', tone: 'sev-mid' },
  Minor: { word: 'Minor', tone: 'sev-low' },
};

const when = (iso: string) =>
  new Date(iso).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

/**
 * Official weather warnings (IMD and state disaster authorities) published on NDMA SACHET.
 * Shown beside the verdict, never folded into it: they are the sender's words, with the sender named.
 */
export function WeatherWarnings({ data, district }: { data: WW | null | undefined; district: string }) {
  if (data === undefined) return null; // older backend: say nothing
  return (
    <section className="card warnings" aria-labelledby="warn-title">
      <div className="section">
        <h2 id="warn-title">⚠️ Official weather warnings</h2>
        {data === null ? (
          <p className="small">Not checked yet. SnowHelp reads the official alert feed every hour.</p>
        ) : data.items.length === 0 ? (
          <p className="small">No official weather warning for {district} in the latest alerts. Check again before you leave.</p>
        ) : (
          <ul className="warn-list">
            {data.items.map((w) => {
              const sev = SEVERITY[w.severity ?? ''];
              return (
                <li key={w.id}>
                  <div className="warn-head">
                    {sev && <span className={`chip ${sev.tone}`}>{sev.word}</span>}
                    <strong>{w.event}</strong>
                  </div>
                  <p className="small">{w.headline}</p>
                  <p className="source">
                    From <strong>{w.sender}</strong> · until {when(w.expires)} ·{' '}
                    <a href={w.url} target="_blank" rel="noreferrer">original alert</a>
                  </p>
                </li>
              );
            })}
          </ul>
        )}
        {data && (
          <p className="source">
            Source: {data.source}. Checked {when(data.fetched_at)}. Warnings are shown as issued and do not change the
            verdict above.
          </p>
        )}
      </div>
    </section>
  );
}
