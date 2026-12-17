import { useEffect, useState } from 'react';

interface BluetoothLike {
  getAvailability?: () => Promise<boolean>;
  requestDevice: (o: { acceptAllDevices: boolean }) => Promise<{ name?: string; id: string }>;
  requestLEScan?: (o: { acceptAllAdvertisements: boolean; keepRepeatedDevices: boolean }) => Promise<{ stop: () => void }>;
  addEventListener: (t: string, f: (e: { device: { id: string; name?: string }; rssi?: number }) => void) => void;
  removeEventListener: (t: string, f: (e: { device: { id: string; name?: string }; rssi?: number }) => void) => void;
}
const bt = () => (navigator as unknown as { bluetooth?: BluetoothLike }).bluetooth;

/**
 * Bluetooth (feature 7): EXPERIMENTAL, and not a mesh.
 * Web Bluetooth lets a web page connect TO a Bluetooth device. It cannot make the phone
 * announce itself or pass messages on, so two phones running SnowHelp cannot find each
 * other this way and a mesh is not possible from a web app. This screen only shows what
 * the browser can do: whether Bluetooth works, and which devices are close by.
 */
export function BleScreen({ onClose }: { onClose: () => void }) {
  const [support, setSupport] = useState<'checking' | 'no-api' | 'off' | 'on'>('checking');
  const [picked, setPicked] = useState<string | null>(null);
  const [seen, setSeen] = useState<Map<string, { name: string; rssi?: number }>>(new Map());
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const b = bt();
    if (!b) return setSupport('no-api');
    (b.getAvailability?.() ?? Promise.resolve(true)).then((ok) => setSupport(ok ? 'on' : 'off')).catch(() => setSupport('off'));
  }, []);

  const pick = async () => {
    setError(null);
    try {
      const d = await bt()!.requestDevice({ acceptAllDevices: true });
      setPicked(d.name || 'A device with no name');
    } catch (e) {
      if ((e as Error).name !== 'NotFoundError') setError((e as Error).message);
    }
  };

  // Only with Chrome's experimental flag: listen to nearby devices for 15 seconds
  const scan = async () => {
    setError(null);
    const b = bt()!;
    const found = new Map<string, { name: string; rssi?: number }>();
    const on = (e: { device: { id: string; name?: string }; rssi?: number }) => {
      found.set(e.device.id, { name: e.device.name || 'No name', rssi: e.rssi });
      setSeen(new Map(found));
    };
    try {
      const s = await b.requestLEScan!({ acceptAllAdvertisements: true, keepRepeatedDevices: false });
      b.addEventListener('advertisementreceived', on);
      setScanning(true);
      window.setTimeout(() => {
        s.stop();
        b.removeEventListener('advertisementreceived', on);
        setScanning(false);
      }, 15_000);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <section className="card" aria-labelledby="ble-title">
      <div className="section">
        <button className="btn btn-small btn-ghost back" onClick={onClose}>Back</button>
        <h2 id="ble-title">Bluetooth <span className="tag-unverified">Experimental</span></h2>
        <p>
          <strong>Bluetooth works with no phone signal.</strong> This screen shows Bluetooth devices around you, like
          another traveller's phone, earbuds or car. Finding one is a sign someone may be close enough to help, so it is
          worth shouting, using the light, or walking towards them if that is safe.
        </p>
        <p>
          It cannot send messages yet. To send your SOS to a phone next to you, use <strong>Phone to phone</strong>.
        </p>
        <p className="small muted">Works only in Chrome on Android (and desktop Chrome), only while this screen is open.</p>
      </div>

      <div className="section">
        {support === 'checking' && <p className="small muted">Checking Bluetooth…</p>}
        {support === 'no-api' && <p>This browser has no Web Bluetooth. Use Chrome on Android.</p>}
        {support === 'off' && <p>Bluetooth is off or not available. Turn it on and reopen this screen.</p>}
        {support === 'on' && (
          <>
            <p>Bluetooth works in this browser.</p>
            <button className="btn btn-wide" onClick={pick}>Show Bluetooth devices near me</button>
            <p className="small muted">Chrome lists devices it can hear, such as phones, earbuds or cars. A device nearby may be a person, or may be a parked car with no one in it.</p>
            {picked && <p role="status">You picked: <strong>{picked}</strong>. It is within Bluetooth range, usually a few tens of metres. Someone may be close.</p>}
            {bt()?.requestLEScan && (
              <>
                <button className="btn btn-wide btn-ghost" disabled={scanning} onClick={scan}>
                  {scanning ? 'Listening for 15 seconds…' : 'Count devices nearby (experimental Chrome flag)'}
                </button>
                {seen.size > 0 && (
                  <ul className="small">
                    {[...seen.values()].map((d, i) => (
                      <li key={i}>{d.name}{d.rssi !== undefined && ` (signal ${d.rssi} dBm)`}</li>
                    ))}
                  </ul>
                )}
              </>
            )}
          </>
        )}
        {error && <p className="error-text small" role="alert">{error}</p>}
      </div>
    </section>
  );
}
