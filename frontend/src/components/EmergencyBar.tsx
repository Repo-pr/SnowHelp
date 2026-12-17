/** Always visible. Tapping opens the phone dialer. SnowHelp never calls on its own. */
export function EmergencyBar() {
  return (
    <div className="emergency-bar" role="note">
      <span>In an emergency call 112</span>
      <a className="call-btn" href="tel:112" aria-label="Call 112, India emergency number">
        Call 112
      </a>
    </div>
  );
}
