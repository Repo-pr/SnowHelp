import { useEffect, useRef, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';

const FOCUS_KEY = 'snowhelp:focus';

/** Ask the next screen to open and scroll to one row (used by the home screen's tool list). */
export function focusRow(id: string) {
  try { sessionStorage.setItem(FOCUS_KEY, id); } catch { /* private mode */ }
}

/**
 * One row in the Plan screen's list, iOS style: an icon tile, a title and a one-line summary.
 * Tapping opens the full card. Native <details>, so it works with a keyboard and a screen reader.
 */
export function Collapse({ id, icon, tone = 'blue', title, summary, open, children }: {
  id?: string; icon: ReactNode; tone?: 'blue' | 'green' | 'amber' | 'red' | 'grey' | 'indigo'; title: ReactNode; summary?: ReactNode; open?: boolean; children: ReactNode;
}) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    if (!id) return;
    let want: string | null = null;
    try { want = sessionStorage.getItem(FOCUS_KEY); } catch { /* private mode */ }
    if (want === id && ref.current) {
      sessionStorage.removeItem(FOCUS_KEY);
      ref.current.open = true;
      ref.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [id]);
  return (
    <details className="collapse" open={open} id={id ? `row-${id}` : undefined} ref={ref}>
      <summary className="collapse-row">
        <span className={`tile tile-${tone}`} aria-hidden="true">{icon}</span>
        <span className="collapse-text">
          <span className="collapse-title">{title}</span>
          {summary && <span className="collapse-sub">{summary}</span>}
        </span>
        <ChevronDown className="collapse-chev" size={20} aria-hidden="true" />
      </summary>
      <div className="collapse-body">{children}</div>
    </details>
  );
}
