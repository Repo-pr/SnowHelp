import { useEffect, useRef, useState } from 'react';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import type { Feature } from 'geojson';

/**
 * Map from Amazon Location Service (AWS), drawn with MapLibre (open source).
 * political-view=IND shows India's official borders (J&K and Ladakh).
 * The API key is a browser key that can only fetch map tiles, and only from
 * the SnowHelp site. It is set at build time from VITE_MAP_KEY (not in git).
 */
const KEY = import.meta.env.VITE_MAP_KEY as string | undefined;
const REGION = 'ap-southeast-2';
const STYLE = KEY
  ? `https://maps.geo.${REGION}.amazonaws.com/v2/styles/Standard/descriptor?key=${encodeURIComponent(KEY)}&political-view=IND`
  : null;

export interface Point {
  lat: number;
  lon: number;
  accuracy_m?: number | null;
  at?: string;
}

interface Props {
  trail: Point[]; // locations the server has (oldest first)
  current?: Point | null; // this phone's live position, if known
  height?: number;
}

const HIMALAYA: [number, number] = [77.2, 32.2];

function dot(color: string, size: number, pulse = false) {
  const el = document.createElement('div');
  el.className = `map-dot${pulse ? ' pulse' : ''}`;
  el.style.cssText = `width:${size}px;height:${size}px;background:${color}`;
  return el;
}

export default function MapView({ trail, current, height = 300 }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<maplibregl.Map | null>(null);
  const lastMarker = useRef<maplibregl.Marker | null>(null);
  const meMarker = useRef<maplibregl.Marker | null>(null);
  const fitted = useRef(false);
  const ready = useRef(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!STYLE || !box.current) return;
    const start = current ?? trail[trail.length - 1];
    const m = new maplibregl.Map({
      container: box.current,
      style: STYLE,
      center: start ? [start.lon, start.lat] : HIMALAYA,
      zoom: start ? 12 : 5,
      attributionControl: { compact: true },
    });
    m.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
    // The map style or tiles failed before the map ever loaded (no signal, or the key was refused)
    m.on('error', () => { if (!ready.current) setFailed(true); });
    m.on('load', () => {
      m.addSource('trail', { type: 'geojson', data: line([]) });
      m.addLayer({
        id: 'trail', type: 'line', source: 'trail',
        paint: { 'line-color': '#d84315', 'line-width': 4, 'line-opacity': 0.85 },
        layout: { 'line-cap': 'round', 'line-join': 'round' },
      });
      m.addSource('accuracy', { type: 'geojson', data: line([]) });
      m.addLayer({ id: 'accuracy', type: 'fill', source: 'accuracy', paint: { 'fill-color': '#1a73e8', 'fill-opacity': 0.15 } });
      ready.current = true;
      setFailed(false);
      draw();
    });
    map.current = m;
    return () => {
      m.remove();
      map.current = null;
      fitted.current = false;
      ready.current = false;
      lastMarker.current = null;
      meMarker.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const draw = () => {
    const m = map.current;
    if (!m || !ready.current) return; // our layers exist only after 'load'
    (m.getSource('trail') as maplibregl.GeoJSONSource | undefined)?.setData(line(trail));
    const last = trail[trail.length - 1];
    if (last) {
      if (lastMarker.current) lastMarker.current.setLngLat([last.lon, last.lat]);
      else lastMarker.current = new maplibregl.Marker({ element: dot('#c62828', 18) }).setLngLat([last.lon, last.lat]).addTo(m);
    }
    if (current) {
      if (meMarker.current) meMarker.current.setLngLat([current.lon, current.lat]);
      else meMarker.current = new maplibregl.Marker({ element: dot('#1a73e8', 16, true) }).setLngLat([current.lon, current.lat]).addTo(m);
      (m.getSource('accuracy') as maplibregl.GeoJSONSource | undefined)?.setData(circle(current));
    }
    // Fit everything once; after that, leave the view to the user
    const pts = [...trail, ...(current ? [current] : [])];
    if (!fitted.current && pts.length) {
      fitted.current = true;
      if (pts.length === 1) m.jumpTo({ center: [pts[0].lon, pts[0].lat], zoom: 13 });
      else {
        const b = new maplibregl.LngLatBounds();
        pts.forEach((p) => b.extend([p.lon, p.lat]));
        m.fitBounds(b, { padding: 50, maxZoom: 14, duration: 0 });
      }
    }
  };

  useEffect(draw); // redraw whenever trail or position change

  if (!STYLE) return <p className="muted small">Map not configured (VITE_MAP_KEY missing).</p>;
  return (
    <div className="map-wrap">
      <div ref={box} className="map" style={{ height }} role="img" aria-label="Map of the trip" />
      {!navigator.onLine && <p className="map-offline small">No signal: the map may not load, but the coordinates below are current.</p>}
      {navigator.onLine && failed && <p className="map-offline small">The map could not load just now. The coordinates below are still current.</p>}
    </div>
  );
}

function line(pts: Point[]): Feature {
  return {
    type: 'Feature', properties: {},
    geometry: { type: 'LineString', coordinates: pts.map((p) => [p.lon, p.lat]) },
  };
}

/** Accuracy circle as a 32-sided polygon */
function circle(p: Point): Feature {
  const r = Math.min(p.accuracy_m ?? 0, 5000);
  const coords = Array.from({ length: 33 }, (_, i) => {
    const a = (i / 32) * 2 * Math.PI;
    const dLat = (r / 111_320) * Math.cos(a);
    const dLon = (r / (111_320 * Math.cos((p.lat * Math.PI) / 180))) * Math.sin(a);
    return [p.lon + dLon, p.lat + dLat];
  });
  return { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [coords] } };
}
