import { useState } from 'react';
import { watchApi } from '../api';
import { deviceId } from '../lib/device';
import routes from '../../../data/routes.json';

/** Email me when the verdict changes (feature 14). Checked every 15 minutes. */
export function RouteAlerts({ slug, districtName, online }: { slug: string; districtName: string; online: boolean }) {
  const onRoutes = routes.routes.filter((r) => r.districts.includes(slug));
  const [target, setTarget] = useState('district');
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const route = onRoutes.find((r) => r.id === target);

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await watchApi.add({
        email: email.trim(),
        ...(route ? { route: route.id } : { district: slug }),
        device: deviceId(),
      });
      setDone(r.note);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card" aria-labelledby="alerts-title">
      <div className="section form">
        <h2 id="alerts-title">Email me if this changes</h2>
        <p className="small muted">SnowHelp checks every 15 minutes and emails you when the verdict changes. Email only, no SMS.</p>
        {!online ? (
          <p className="small muted">Needs signal.</p>
        ) : done ? (
          <p className="small" role="status">{done}</p>
        ) : (
          <>
            <label>
              Watch
              <select value={target} onChange={(e) => setTarget(e.target.value)}>
                <option value="district">{districtName} only</option>
                {onRoutes.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
              </select>
            </label>
            {route && route.not_covered.length > 0 && (
              <p className="small muted">
                SnowHelp has no data for {route.not_covered.join(', ')} on this road, so it can only alert you about the other districts.
              </p>
            )}
            <label>
              Your email
              <input type="email" inputMode="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            </label>
            {error && <p className="error-text small" role="alert">{error}</p>}
            <button className="btn btn-wide" disabled={busy || !email.includes('@')} onClick={submit}>
              {busy ? 'Setting up…' : 'Turn on alerts'}
            </button>
          </>
        )}
      </div>
    </section>
  );
}
