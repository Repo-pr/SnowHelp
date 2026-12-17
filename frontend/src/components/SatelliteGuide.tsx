/**
 * Feature 10: how to use a phone's OWN satellite SOS. SnowHelp cannot trigger it:
 * no browser (and no third-party app) can talk to satellites.
 * Availability checked 17 Dec 2026 against Apple's and Google's country lists:
 * India is not on either list.
 */
export function SatelliteGuide() {
  return (
    <div className="sat">
      <p className="sat-warning">
        <strong>SnowHelp cannot send anything by satellite.</strong> A web app has no access to satellites. These cards only
        explain your phone’s own built-in feature. <strong>Neither Apple’s nor Google’s satellite SOS works in India</strong>{' '}
        (not on their country lists when we checked on 17 Dec 2026). They help only if you are travelling in a supported
        country, or if that changes.
      </p>

      <div className="sat-card">
        <h3>iPhone 14 or later: Emergency SOS via satellite</h3>
        <ol className="small">
          <li>First try calling 112. If there is no mobile or Wi-Fi signal, the call screen can offer <em>Emergency Text via Satellite</em> (only in supported countries).</li>
          <li>Go outside, with a clear view of the sky and horizon. Trees, hills and roofs block it.</li>
          <li>Tap <em>Emergency Text via Satellite</em>, answer the short questions, then follow the arrow on screen to point at the satellite.</li>
          <li>Stay still while it sends. A message can take from about 15 seconds to several minutes.</li>
        </ol>
        <p className="small"><strong>Before your trip:</strong> Settings → Emergency SOS → <em>Try Demo</em>. If your iPhone says it is not available in your region, it will not work there.</p>
        <p className="source">Source: <a href="https://support.apple.com/en-in/101573" target="_blank" rel="noreferrer">Apple Support: Use Emergency SOS via satellite</a></p>
      </div>

      <div className="sat-card">
        <h3>Google Pixel 9 or later: Satellite SOS</h3>
        <ol className="small">
          <li>First try calling 112. With no signal, a supported Pixel can offer <em>Satellite SOS</em> (only in supported countries).</li>
          <li>Go outside, with a clear view of the sky.</li>
          <li>Answer the emergency questions, then point the phone as shown on screen until it connects.</li>
          <li>Keep the phone still and outside until the message is delivered.</li>
        </ol>
        <p className="small"><strong>Before your trip:</strong> Settings → Safety &amp; emergency → Satellite SOS → try the demo (menu names can differ slightly).</p>
        <p className="source">Source: <a href="https://support.google.com/pixelphone/answer/7055029?hl=en" target="_blank" rel="noreferrer">Pixel Phone Help: Get help in an emergency</a></p>
      </div>
    </div>
  );
}
