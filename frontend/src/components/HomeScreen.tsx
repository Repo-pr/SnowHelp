import { Bi } from './Bi';
import { Car, ChevronRight, LifeBuoy, Map } from 'lucide-react';

export type Path = 'plan' | 'travel' | 'stranded';

/**
 * The calm front door: three paths, nothing else competing.
 * "I'm stranded" is last so it sits nearest the thumb on a phone held in one hand.
 */
export function HomeScreen({
  onGo, tripActive, sosActive, onNumbers, onWalkthrough,
}: {
  onGo: (p: Path) => void;
  tripActive: boolean;
  sosActive: boolean;
  onNumbers: () => void;
  onWalkthrough: () => void;
}) {
  return (
    <main className="home">
      <h2 className="home-q">What do you need?</h2>
      <nav className="paths" aria-label="Choose what you need">
        <button className="path" onClick={() => onGo('plan')}>
          <span className="path-icon" aria-hidden="true"><Map size={28} strokeWidth={2.2} /></span>
          <span className="path-text">
            <span className="path-title">Plan my trip</span>
            <span className="path-sub">Is the road open? When should I leave?</span>
          </span>
          <span className="path-go" aria-hidden="true"><ChevronRight size={24} /></span>
        </button>

        <button className="path" onClick={() => onGo('travel')}>
          <span className="path-icon" aria-hidden="true"><Car size={28} strokeWidth={2.2} /></span>
          <span className="path-text">
            <span className="path-title">I’m travelling now</span>
            <span className="path-sub">
              {tripActive ? <strong>Your trip timer is running. Check in here.</strong> : 'Start a trip timer. Your contacts get an email if you don’t check in.'}
            </span>
          </span>
          <span className="path-go" aria-hidden="true"><ChevronRight size={24} /></span>
        </button>

        <button className="path path-stranded" onClick={() => onGo('stranded')}>
          <span className="path-icon" aria-hidden="true"><LifeBuoy size={28} strokeWidth={2.2} /></span>
          <span className="path-text">
            <span className="path-title"><Bi en="I’m stranded" hi="मुझे मदद चाहिए" /></span>
            <span className="path-sub">
              {sosActive ? <strong>Your SOS is open. Tap to see it.</strong> : 'Send SOS with no signal, stay warm, emergency numbers.'}
            </span>
          </span>
          <span className="path-go" aria-hidden="true"><ChevronRight size={24} /></span>
        </button>
      </nav>

      <div className="home-more">
        <button className="link-btn" onClick={onNumbers}>Emergency numbers</button>
        <button className="link-btn" onClick={onWalkthrough}>How SnowHelp works</button>
      </div>
    </main>
  );
}
