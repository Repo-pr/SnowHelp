import type { DistrictSummary } from '../types';

interface Props {
  districts: DistrictSummary[];
  value: string;
  onChange: (slug: string) => void;
  error: string | null;
}

export function DistrictPicker({ districts, value, onChange, error }: Props) {
  const states = [...new Set(districts.map((d) => d.state))];

  return (
    <div className="picker">
      <label htmlFor="district">Where are you going?</label>
      <select id="district" value={value} onChange={(e) => onChange(e.target.value)} disabled={!districts.length}>
        <option value="" disabled>
          {districts.length ? 'Choose a district' : error ? 'Could not load districts' : 'Loading districts…'}
        </option>
        {states.map((state) => (
          <optgroup key={state} label={state}>
            {districts
              .filter((d) => d.state === state)
              .map((d) => (
                <option key={d.slug} value={d.slug}>
                  {d.name}
                </option>
              ))}
          </optgroup>
        ))}
      </select>
      {error && !districts.length && <p className="small error-text">{error}</p>}
    </div>
  );
}
