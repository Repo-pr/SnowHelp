import { CONDITIONS_LABEL, conditionsOf } from '../lib/conditions';
import type { Status } from '../types';

/** "Conditions: Take care · avalanche level 2, -12°C lowest", beside the road verdict, never instead of it. */
export function ConditionsRow({ status }: { status: Status }) {
  const c = conditionsOf(status);
  if (!c) return null;
  return (
    <div className={`conditions cond-${c.level}`}>
      <span className="cond-label">Conditions</span>
      <span className={`cond-pill cond-pill-${c.level}`}>{CONDITIONS_LABEL[c.level]}</span>
      <span className="cond-reasons">{c.reasons.join(' · ')}</span>
      <span className="cond-note">From official avalanche and weather warnings and the forecast. Roads not included.</span>
    </div>
  );
}
