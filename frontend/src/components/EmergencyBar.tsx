import { Phone } from 'lucide-react';

/** Always visible. Tapping opens the phone dialer. SnowHelp never calls on its own. */
export function EmergencyBar() {
  return (
    <div className="emergency-bar" role="region" aria-label="Emergency">
      <Phone className="eb-icon" size={22} aria-hidden="true" />
      <span className="eb-text">In an emergency call 112<span className="hi" lang="hi">आपातकाल में 112 पर कॉल करें</span></span>
      <a className="call-btn" href="tel:112" aria-label="Call 112, India emergency number">
        Call 112
      </a>
    </div>
  );
}
