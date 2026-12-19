import { useState } from 'react';

/**
 * Yesterday's satellite picture around the district's forecast point, from NASA GIBS
 * (MODIS on the Terra satellite). Free, no key: the phone fetches the image straight from NASA.
 * Clouds hide the ground on many days, so the user can step back a day or two.
 */
const GIBS = 'https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi';
const HALF = 0.45; // degrees of latitude either side of the point (about 50 km)

export function gibsUrl(layer: string, date: string, lat: number, lon: number, png: boolean): string {
  const dLon = HALF / Math.cos((lat * Math.PI) / 180); // keep the box roughly square on the ground
  const bbox = [lon - dLon, lat - HALF, lon + dLon, lat + HALF].map((n) => n.toFixed(4)).join(',');
  const q = new URLSearchParams({
    SERVICE: 'WMS', REQUEST: 'GetMap', VERSION: '1.1.1', SRS: 'EPSG:4326', BBOX: bbox,
    LAYERS: layer, STYLES: '', WIDTH: '512', HEIGHT: '512', TIME: date,
    FORMAT: png ? 'image/png' : 'image/jpeg', ...(png ? { TRANSPARENT: 'TRUE' } : {}),
  });
  return `${GIBS}?${q}`;
}

/** UTC calendar date n days ago (GIBS dates are UTC days) */
export function daysAgo(n: number, now = new Date()): string {
  return new Date(now.getTime() - n * 86_400_000).toISOString().slice(0, 10);
}

const label = (n: number) => (n === 1 ? 'Yesterday' : `${n} days ago`);

export function SnowFromSpace({ lat, lon, place, online }: { lat: number; lon: number; place: string; online: boolean }) {
  const [ago, setAgo] = useState(1);
  const [snow, setSnow] = useState(true);
  const [failed, setFailed] = useState<Record<string, boolean>>({});
  const date = daysAgo(ago);
  const photo = gibsUrl('MODIS_Terra_CorrectedReflectance_TrueColor', date, lat, lon, false);
  const snowLayer = gibsUrl('MODIS_Terra_NDSI_Snow_Cover', date, lat, lon, true);

  return (
    <section className="card space" aria-labelledby="space-title">
      <div className="section">
        <h2 id="space-title">🛰️ Snow from space</h2>
        <p className="small">NASA satellite picture around {place}, about 100 km across. White can be snow or cloud.</p>
        {!online ? (
          <p className="small muted">Needs internet: the picture comes straight from NASA.</p>
        ) : (
          <>
            <div className="seg" role="group" aria-label="Day">
              {[1, 2, 3].map((n) => (
                <button key={n} className={ago === n ? 'on' : ''} aria-pressed={ago === n} onClick={() => setAgo(n)}>{label(n)}</button>
              ))}
            </div>
            <label className="check">
              <input type="checkbox" checked={snow} onChange={(e) => setSnow(e.target.checked)} /> Show NASA snow-cover layer
            </label>
            <div className="space-frame">
              {failed[photo] ? (
                <p className="small space-fail">NASA has no picture for this day yet. Try another day.</p>
              ) : (
                <img
                  src={photo}
                  alt={`Satellite picture around ${place} on ${date}`}
                  width={512}
                  height={512}
                  loading="lazy"
                  onError={() => setFailed((f) => ({ ...f, [photo]: true }))}
                />
              )}
              {snow && !failed[photo] && !failed[snowLayer] && (
                <img
                  className="space-overlay"
                  src={snowLayer}
                  alt=""
                  aria-hidden="true"
                  width={512}
                  height={512}
                  loading="lazy"
                  onError={() => setFailed((f) => ({ ...f, [snowLayer]: true }))}
                />
              )}
              <span className="space-pin" aria-hidden="true" title={place} />
            </div>
            <p className="source">
              {date} (UTC). Picture: MODIS Terra true colour. {snow ? 'Snow layer: MODIS NDSI snow cover, where the satellite could see the ground. ' : ''}
              The dot marks {place}. Imagery from NASA GIBS, part of NASA's ESDIS.
            </p>
          </>
        )}
      </div>
    </section>
  );
}
