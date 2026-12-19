import type { ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';

/**
 * One row in the Plan screen's list, iOS style: an icon tile, a title and a one-line summary.
 * Tapping opens the full card. Native <details>, so it works with a keyboard and a screen reader.
 */
export function Collapse({ icon, tone = 'blue', title, summary, open, children }: {
  icon: ReactNode; tone?: 'blue' | 'green' | 'amber' | 'red' | 'grey' | 'indigo'; title: ReactNode; summary?: ReactNode; open?: boolean; children: ReactNode;
}) {
  return (
    <details className="collapse" open={open}>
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
