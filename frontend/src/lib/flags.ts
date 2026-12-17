/**
 * Feature switches for the phase 5 extras. Each one is ON unless switched off:
 *  - at build time: VITE_FLAG_<NAME>=off in .env.production.local, or
 *  - on one phone, without a rebuild: localStorage "snowhelp:flags" = {"crowdReports": false}
 * Every extra also renders inside a FeatureBoundary, so if it crashes the rest of the app keeps working.
 */
export type FlagName = 'crowdReports' | 'routeAlerts' | 'p2p' | 'ble';

const ENV: Record<FlagName, string | undefined> = {
  crowdReports: import.meta.env.VITE_FLAG_CROWD_REPORTS,
  routeAlerts: import.meta.env.VITE_FLAG_ROUTE_ALERTS,
  p2p: import.meta.env.VITE_FLAG_P2P,
  ble: import.meta.env.VITE_FLAG_BLE,
};

function local(): Partial<Record<FlagName, boolean>> {
  try {
    return JSON.parse(localStorage.getItem('snowhelp:flags') ?? '{}');
  } catch {
    return {};
  }
}

export function isOn(name: FlagName): boolean {
  const l = local()[name];
  if (typeof l === 'boolean') return l;
  return (ENV[name] ?? 'on').toLowerCase() !== 'off';
}
