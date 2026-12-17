import { useEffect, useState } from 'react';
import { REPORT_KINDS, reportsApi, type CrowdReport } from '../api';
import { deviceId } from '../lib/device';

const MAX = 140;
const ago = (iso: string) => {
  const m = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60_000));
  return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : `${Math.round(m / 60)} h ago`;
};

/**
 * What other travellers say (feature 15). Always shown apart from the official
 * verdict, always labelled unverified, and never changes the verdict.
 */
export function CrowdReports({ slug, online }: { slug: string; online: boolean }) {
  const [list, setList] = useState<CrowdReport[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState('snow');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<string | null>(null);

  const load = () => {
    if (!online) return;
    reportsApi.list(slug).then((r) => { setList(r.reports); setError(null); }).catch((e: Error) => setError(e.message));
  };
  useEffect(() => { setList(null); setSent(null); load(); }, [slug, online]);

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await reportsApi.add({ district: slug, kind, text: text.trim(), device: deviceId() });
      setText('');
      setOpen(false);
      setSent('Thanks. Your report is up for 24 hours, marked unverified.');
      load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card crowd" aria-labelledby="crowd-title">
      <div className="section">
        <h2 id="crowd-title">What other travellers say <span className="tag-unverified">Unverified</span></h2>
        <p className="small muted">
          Reports from SnowHelp users in the last 24 hours. Nobody has checked them, and they do not change the verdict above.
          Follow police and district administration instructions.
        </p>
      </div>

      {!online && <p className="section small muted">Reports need signal.</p>}
      {online && list === null && !error && <p className="section small muted">Loading reports…</p>}
      {online && list?.length === 0 && <p className="section small muted">No reports here in the last 24 hours.</p>}
      {list && list.length > 0 && (
        <ul className="section crowd-list">
          {list.map((r) => (
            <li key={r.id}>
              <strong>{r.label}</strong>
              {r.text && <span> · {r.text}</span>}
              <span className="small muted"> · {ago(r.at)} · unverified</span>
            </li>
          ))}
        </ul>
      )}
      {error && <p className="section error-text small" role="alert">{error}</p>}
      {sent && <p className="section small" role="status">{sent}</p>}

      {online && !open && (
        <div className="section">
          <button className="btn btn-ghost" onClick={() => setOpen(true)}>Report what you see</button>
        </div>
      )}
      {online && open && (
        <div className="section form">
          <label>
            What did you see?
            <select value={kind} onChange={(e) => setKind(e.target.value)}>
              {REPORT_KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}
            </select>
          </label>
          <label>
            Where, briefly (optional)
            <input value={text} maxLength={MAX} onChange={(e) => setText(e.target.value)} placeholder="e.g. 2 km after Koksar" />
            <span className="small muted">{text.length}/{MAX}. No phone numbers or links: reports are public.</span>
          </label>
          <button className="btn btn-wide" disabled={busy || (kind === 'other' && !text.trim())} onClick={submit}>
            {busy ? 'Sending…' : 'Send report'}
          </button>
          <button className="btn btn-ghost" onClick={() => setOpen(false)}>Cancel</button>
        </div>
      )}
    </section>
  );
}
