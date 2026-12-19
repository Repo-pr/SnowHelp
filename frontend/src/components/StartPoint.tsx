import { useEffect, useRef, useState } from 'react';
import { LocateFixed, MapPin, Search, X } from 'lucide-react';
import { searchPlaces, type PlaceHit } from '../api';

export interface Start { name: string; lat: number; lon: number }
const KEY = 'snowhelp:trip-from';

export function loadStart(): Start | null {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    return s && Number.isFinite(s.lat) && Number.isFinite(s.lon) ? s : null;
  } catch {
    return null;
  }
}

/** "Starting from": the phone's location, or a place found by name (Amazon Location Places). */
export function StartPoint({ value, onChange, online }: { value: Start | null; onChange: (s: Start | null) => void; online: boolean }) {
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<PlaceHit[]>([]);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const timer = useRef<number>(undefined);
  const req = useRef(0);

  const choose = (s: Start | null) => {
    if (s) localStorage.setItem(KEY, JSON.stringify(s));
    else localStorage.removeItem(KEY);
    setHits([]);
    setQ('');
    setMsg('');
    onChange(s);
  };

  const here = () => {
    if (!('geolocation' in navigator)) return setMsg('This browser cannot share your location. Search for your town instead.');
    setBusy(true);
    setMsg('Finding where you are…');
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setBusy(false);
        choose({ name: 'My location', lat: Math.round(p.coords.latitude * 1e5) / 1e5, lon: Math.round(p.coords.longitude * 1e5) / 1e5 });
      },
      () => {
        setBusy(false);
        setMsg('Location is off or not allowed. Search for your town instead.');
      },
      { enableHighAccuracy: false, timeout: 15_000, maximumAge: 10 * 60_000 },
    );
  };

  useEffect(() => {
    window.clearTimeout(timer.current);
    const text = q.trim();
    if (text.length < 2 || !online) {
      setHits([]);
      return;
    }
    timer.current = window.setTimeout(() => {
      const n = ++req.current;
      searchPlaces(text)
        .then((r) => n === req.current && (setHits(r.places), setMsg(r.places.length ? '' : 'No place found with that name.')))
        .catch((e: Error) => n === req.current && setMsg(e.message));
    }, 400);
  }, [q, online]);

  if (value) {
    return (
      <div className="start-chosen">
        <MapPin size={18} aria-hidden="true" />
        <span>From <strong>{value.name}</strong></span>
        <button className="link-btn" onClick={() => choose(null)} aria-label="Change starting point"><X size={16} aria-hidden="true" /> Change</button>
      </div>
    );
  }
  return (
    <div className="start-point">
      <span className="start-label">Starting from</span>
      <button className="btn btn-ghost start-here" onClick={here} disabled={busy || !online}>
        <LocateFixed size={18} aria-hidden="true" /> Use my location
      </button>
      <label className="start-search">
        <Search size={18} aria-hidden="true" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Or search a town, e.g. Manali" aria-label="Search a starting town" disabled={!online} />
      </label>
      {hits.length > 0 && (
        <ul className="start-hits" role="listbox" aria-label="Places found">
          {hits.map((h) => (
            <li key={`${h.lat},${h.lon}`}>
              <button role="option" aria-selected="false" onClick={() => choose({ name: h.name, lat: h.lat, lon: h.lon })}>
                <strong>{h.name}</strong>
                <span className="small muted">{h.label}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {msg && <p className="small muted" role="status">{msg}</p>}
      {!online && <p className="small muted">Searching needs signal.</p>}
    </div>
  );
}
