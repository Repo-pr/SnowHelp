import { ChevronDown, MapPin } from 'lucide-react';
import type { DistrictSummary } from '../types';

interface Props {
  districts: DistrictSummary[];
  value: string;
  onChange: (slug: string) => void;
  error: string | null;
  label?: string;
  id?: string;
}

/**
 * A district chooser drawn as one clear box (pin, label, district and state, arrow).
 * The real <select> sits invisibly on top, so the phone's own list opens and screen readers
 * and keyboards work as usual.
 */
export function DistrictPicker({ districts, value, onChange, error, label = 'Where are you going?', id = 'district' }: Props) {
  const states = [...new Set(districts.map((d) => d.state))];
  const chosen = districts.find((d) => d.slug === value);
  const empty = districts.length ? 'Choose a district' : error ? 'Could not load districts' : 'Loading districts…';

  return (
    <div className="picker">
      <div className={`picker-box ${chosen ? '' : 'picker-empty'}`}>
        <span className="picker-pin" aria-hidden="true"><MapPin size={20} /></span>
        <span className="picker-text" aria-hidden="true">
          <span className="picker-label">{label}</span>
          <span className="picker-value">{chosen ? chosen.name : empty}</span>
          {chosen && <span className="picker-state">{chosen.state}</span>}
        </span>
        <span className="picker-arrow" aria-hidden="true"><ChevronDown size={20} /></span>
        <select id={id} aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} disabled={!districts.length}>
          <option value="" disabled>{empty}</option>
          {states.map((state) => (
            <optgroup key={state} label={state}>
              {districts.filter((d) => d.state === state).map((d) => (
                <option key={d.slug} value={d.slug}>{d.name}</option>
              ))}
            </optgroup>
          ))}
        </select>
      </div>
      {error && !districts.length && <p className="small error-text">{error}</p>}
    </div>
  );
}
