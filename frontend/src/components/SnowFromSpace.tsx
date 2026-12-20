import { useEffect, useState } from 'react';

/**
 * A recent satellite picture around the district's forecast point, from NASA GIBS.
 * Free, no key: the phone fetches it straight from NASA.
 *
 * Why several satellites: a black picture means "no data" (that satellite didn't pass, or its
 * product isn't out yet). We ask for a stack of satellites in one picture, with no-data made
 * transparent, so one fills the gaps of another. If NASA refuses a stack (for example a retired
 * layer), we fall back to a smaller one. If the picture comes back mostly empty, we step back a day.
 */
const GIBS = 'https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi';
const HALF = 0.45; // degrees of latitude either side of the point (about 50 km)
export const MAX_DAYS_BACK = 5;

export type SpaceView = 'photo' | 'snow';

/** Layer stacks to try in order. In a WMS request the first layer is drawn at the bottom. */
export const STACKS: Record<SpaceView, string[][]> = {
  photo: [
    ['MODIS_Terra_CorrectedReflectance_TrueColor', 'MODIS_Aqua_CorrectedReflectance_TrueColor', 'VIIRS_SNPP_CorrectedReflectance_TrueColor', 'VIIRS_NOAA20_CorrectedReflectance_TrueColor'],
    ['VIIRS_SNPP_CorrectedReflectance_TrueColor', 'VIIRS_NOAA20_CorrectedReflectance_TrueColor'],
    ['VIIRS_SNPP_CorrectedReflectance_TrueColor'],
  ],
  // Bands 7-2-1 (MODIS) and M11-I2-I1 (VIIRS): snow and ice show bright blue, clouds white
  snow: [
    ['MODIS_Terra_CorrectedReflectance_Bands721', 'MODIS_Aqua_CorrectedReflectance_Bands721', 'VIIRS_SNPP_CorrectedReflectance_BandsM11-I2-I1', 'VIIRS_NOAA20_CorrectedReflectance_BandsM11-I2-I1'],
    ['MODIS_Terra_CorrectedReflectance_Bands721', 'MODIS_Aqua_CorrectedReflectance_Bands721'],
    ['MODIS_Aqua_CorrectedReflectance_Bands721'],
  ],
};

export function gibsUrl(layers: string[], date: string, lat: number, lon: number): string {
  const dLon = HALF / Math.cos((lat * Math.PI) / 180); // keep the box roughly square on the ground
  const bbox = [lon - dLon, lat - HALF, lon + dLon, lat + HALF].map((n) => n.toFixed(4)).join(',');
  const q = new URLSearchParams({
    SERVICE: 'WMS', REQUEST: 'GetMap', VERSION: '1.1.1', SRS: 'EPSG:4326', BBOX: bbox,
    LAYERS: layers.join(','), STYLES: '', WIDTH: '512', HEIGHT: '512', TIME: date,
    FORMAT: 'image/png', TRANSPARENT: 'TRUE', // no-data is transparent, so stacked satellites fill each other's gaps
  });
  return `${GIBS}?${q}`;
}

/** UTC calendar date n days ago (GIBS dates are UTC days) */
export function daysAgo(n: number, now = new Date()): string {
  return new Date(now.getTime() - n * 86_400_000).toISOString().slice(0, 10);
}

/** Share of pixels that carry no picture (transparent or black). Pure, for tests. */
export function emptyShare(rgba: Uint8ClampedArray): number {
  let empty = 0;
  const n = rgba.length / 4;
  for (let i = 0; i < rgba.length; i += 4) {
    if (rgba[i + 3] < 16 || rgba[i] + rgba[i + 1] + rgba[i + 2] < 24) empty++;
  }
  return n ? empty / n : 1;
}

/** Load the picture again (with CORS) just to measure it. null if the browser won't let us read it. */
function measure(url: string): Promise<number | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const c = document.createElement('canvas');
        c.width = 64;
        c.height = 64;
        const ctx = c.getContext('2d');
        if (!ctx) return resolve(null);
        ctx.drawImage(img, 0, 0, 64, 64);
        resolve(emptyShare(ctx.getImageData(0, 0, 64, 64).data));
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    window.setTimeout(() => resolve(null), 8000); // never hold the picture up on this check
    img.src = url;
  });
}

const dayLabel = (n: number) => (n === 1 ? 'Yesterday' : `${n} days ago`);

export function SnowFromSpace({ lat, lon, place, online }: { lat: number; lon: number; place: string; online: boolean }) {
  const [view, setView] = useState<SpaceView>('photo');
  const [ago, setAgo] = useState(1);
  const [auto, setAuto] = useState(true); // step back by itself until the user picks a day
  const [stack, setStack] = useState(0);
  const [state, setState] = useState<'loading' | 'ok' | 'empty' | 'failed'>('loading');
  const date = daysAgo(ago);
  const layers = STACKS[view][stack];
  const url = gibsUrl(layers, date, lat, lon);

  useEffect(() => { setStack(0); setState('loading'); }, [view, ago, lat, lon]);

  // Hide "Asking NASA…" as soon as the picture is in; then check in the background whether it is mostly empty
  const onLoad = async () => {
    setState('ok');
    const share = await measure(url);
    if (share !== null && share > 0.7) {
      if (auto && ago < MAX_DAYS_BACK) setAgo(ago + 1);
      else setState('empty');
    }
  };
  const onError = () => {
    if (stack < STACKS[view].length - 1) setStack(stack + 1);
    else setState('failed');
  };

  return (
    <section className="card space" aria-labelledby="space-title">
      <div className="section">
        <h2 id="space-title">🛰️ Snow from space</h2>
        <p className="small">NASA satellite picture around {place}, about 100 km across.</p>
        {!online ? (
          <p className="small muted">Needs internet: the picture comes straight from NASA.</p>
        ) : (
          <>
            <div className="seg" role="group" aria-label="Picture type">
              <button className={view === 'photo' ? 'on' : ''} aria-pressed={view === 'photo'} onClick={() => setView('photo')}>Photo</button>
              <button className={view === 'snow' ? 'on' : ''} aria-pressed={view === 'snow'} onClick={() => setView('snow')}>Snow view</button>
            </div>
            <div className="seg" role="group" aria-label="Day">
              {Array.from({ length: MAX_DAYS_BACK }, (_, i) => i + 1).slice(0, 3).map((n) => (
                <button key={n} className={ago === n ? 'on' : ''} aria-pressed={ago === n} onClick={() => { setAuto(false); setAgo(n); }}>{dayLabel(n)}</button>
              ))}
            </div>
            <div className="space-frame">
              {state !== 'failed' && (
                <img
                  key={url}
                  src={url}
                  alt={`${view === 'snow' ? 'Snow view' : 'Satellite photo'} around ${place} on ${date}`}
                  width={512}
                  height={512}
                  onLoad={() => void onLoad()}
                  onError={onError}
                />
              )}
              {state === 'loading' && <p className="small space-msg">Asking NASA for {dayLabel(ago).toLowerCase()}…</p>}
              {state === 'empty' && <p className="small space-msg">NASA's satellites have no clear picture here for {date} yet. Try another day.</p>}
              {state === 'failed' && <p className="small space-msg">Couldn’t load NASA’s picture for {date}. Try another day or check your signal.</p>}
              <span className="space-pin" aria-hidden="true" title={place} />
            </div>
            <p className="source">
              {date} (UTC){auto && ago > 1 ? `: the most recent day with a picture` : ''}.{' '}
              {view === 'snow'
                ? 'Snow view: snow and ice show bright blue, clouds white. '
                : 'White can be snow or cloud; Snow view tells them apart. '}
              The dot marks {place}. Imagery: NASA GIBS (MODIS and VIIRS satellites).
            </p>
          </>
        )}
      </div>
    </section>
  );
}
