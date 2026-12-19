import { useState } from 'react';
import { Bi } from './Bi';
import { CHECKED_ON, NUMBER_GROUPS } from '../lib/numbers';
import { decodeSpot } from '../lib/spotWords';

/** Someone sent you three spot words? Turn them back into a position (offline). */
function SpotDecoder() {
  const [text, setText] = useState('');
  const d = text.trim() ? decodeSpot(text) : null;
  return (
    <div className="section">
      <h2 id="spot-words">Find a place from spot words</h2>
      <p className="small">Got three SnowHelp words in a message? Type them here. Works offline.</p>
      <input className="spot-input" value={text} onChange={(e) => setText(e.target.value)} placeholder="e.g. pumice.disdain.passover" autoCapitalize="none" autoCorrect="off" spellCheck={false} />
      {d && !d.ok && <p className="error-text small">{d.error}</p>}
      {d && d.ok && (
        <p>
          <strong>{d.lat}, {d.lon}</strong> (within about 4 m of the spot) ·{' '}
          <a href={`https://www.google.com/maps/search/?api=1&query=${d.lat}%2C${d.lon}`} target="_blank" rel="noreferrer">Open in Google Maps</a>
        </p>
      )}
      <p className="source">One wrong word gives a wrong place with no warning, so check it against the coordinates if you have them.</p>
    </div>
  );
}

/** Emergency numbers: part of the app itself, so they work with no signal. One tap to dial. */
export function NumbersScreen() {
  return (
    <section className="card">
      <div className="section">
        <h2><Bi en="Emergency numbers" hi="आपातकालीन नंबर" inline /></h2>
        <p className="small">
          Saved on this phone: they work with no internet. Tap to dial. A call still needs mobile signal; if your
          network shows “No service”, still try <strong>112</strong>, because emergency calls may go through another
          operator’s network.
        </p>
      </div>
      {NUMBER_GROUPS.map((g) => (
        <div className="section" key={g.title}>
          <h2>{g.title}</h2>
          {g.note && <p className="small">{g.note}</p>}
          {g.items.length > 0 && <ul className="numbers">
            {g.items.map((n) => (
              <li key={g.title + n.dial}>
                <a className="dial" href={`tel:${n.dial}`} aria-label={`Call ${n.name}, ${n.number}`}>
                  <span className="dial-num">{n.number}</span>
                  <span className="dial-name">{n.name}</span>
                </a>
                <p className="small">{n.what}</p>
                <p className="source">
                  Source:{' '}
                  <a href={n.sourceUrl} target="_blank" rel="noreferrer">
                    {n.source}
                  </a>
                </p>
              </li>
            ))}
          </ul>}
        </div>
      ))}
      <SpotDecoder />
      <div className="section">
        <p className="source">
          Every number was checked against the official source shown, on {CHECKED_ON}. Numbers change: if one does not
          connect, call 112. SnowHelp is not an emergency service.
        </p>
      </div>
    </section>
  );
}
