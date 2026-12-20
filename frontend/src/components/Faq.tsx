import { HelpCircle } from 'lucide-react';

interface Item { q: string; a: string; src?: { name: string; url: string }[] }

/**
 * Plain answers to what a traveller asks first. Health and safety facts each name an official
 * or medical source; anything about SnowHelp itself describes what the app really does.
 */
export const FAQ: { group: string; items: Item[] }[] = [
  {
    group: 'Reading SnowHelp',
    items: [
      {
        q: 'What do Low risk, Be careful, High risk and Danger mean, and why never Go?',
        a: 'India has no live, machine-readable feed of road closures for these districts, so SnowHelp cannot know whether a road is open. So the verdict follows the official DGRE avalanche level: Low risk at level 1, Be careful at Yellow (2), High risk at Orange (3) and Danger at Red or Black, or when live traffic data reports the main road closed. Where there is no avalanche bulletin (Sikkim at times), it says Check locally. Either way it tells you to ask the local police about the roads. SnowHelp never shows Go without an official road report.',
      },
      {
        q: 'What does “Conditions” mean under the verdict?',
        a: 'It is SnowHelp’s summary of the official avalanche level, official weather warnings and the weather forecast: Calm, Take care or Risky. It never looks at roads, so it doesn’t replace the road verdict. The reasons are listed next to it.',
      },
      {
        q: 'What are avalanche danger levels?',
        a: 'DGRE (part of DRDO) issues avalanche warnings for Himalayan districts in five colours, from Green (low) through Yellow, Orange and Red to Black (very high). Each warning applies above a stated height. At Red or Black, DGRE advises against movement, and SnowHelp shows the district as Closed.',
        src: [{ name: 'DGRE bulletins via NDMA SACHET', url: 'https://sachet.ndma.gov.in/' }],
      },
      {
        q: 'What do IMD’s yellow, orange and red warnings mean?',
        a: 'Green means no warning. Yellow means be aware. Orange means be prepared: roads, power and phones may be disrupted. Red means take action: bad weather is certain to disrupt travel and is a serious risk to life.',
        src: [{ name: 'Explainer on IMD’s colour codes (Deccan Herald)', url: 'https://www.deccanherald.com/national/explained-how-imd-s-colour-coded-warning-system-works-988657.html' }],
      },
      {
        q: 'What is SACHET?',
        a: 'SACHET is the National Disaster Management Authority’s alert platform. IMD, DGRE and state disaster agencies publish their warnings there in a standard format (CAP). SnowHelp reads it every hour and shows the warnings for your district with a link to the original.',
        src: [{ name: 'NDMA SACHET', url: 'https://sachet.ndma.gov.in/' }],
      },
      {
        q: 'How fresh is the information?',
        a: 'Avalanche warnings and weather warnings are checked every hour, and the forecast comes from Open-Meteo. Every screen shows when it was last updated. Offline, you see the last saved copy with its time.',
      },
    ],
  },
  {
    group: 'Using SnowHelp',
    items: [
      {
        q: 'How does the trip timer work?',
        a: 'Tell SnowHelp when you expect to arrive and who to tell. If you haven’t pressed “I’m safe” by then plus a grace period, SnowHelp emails your contacts your last known location. Contacts first get a confirmation email from AWS and must confirm it, or they won’t receive alerts.',
      },
      {
        q: 'What happens when I press “I’m stranded”?',
        a: 'SnowHelp tries every way to get a message out at once: it sends your SOS to SnowHelp (and queues it if there’s no signal), opens a ready-written SMS, shows a QR code a passer-by can scan to send it for you, and offers a light and sound beacon. You can add an email or cancel the SOS from the same screen. It never calls or messages 112 for you.',
      },
      {
        q: 'Does SnowHelp work without signal?',
        a: 'Yes, once you have opened it with signal. The screens, your saved district, the survival guide and the emergency numbers then work offline, and an SOS waits in a queue until signal returns.',
      },
      {
        q: 'Can SnowHelp send an SOS by satellite?',
        a: 'No. A website cannot use a phone’s satellite features, and satellite messaging on phones isn’t available in India yet. SnowHelp explains how your phone’s own feature works where it is available.',
      },
      {
        q: 'What does SnowHelp store about me?',
        a: 'Only what you send it: a trip or SOS with the contacts you add, kept for one year, and traveller reports, kept for 7 days. The full list is on the “What we store” page.',
        src: [{ name: 'What we store', url: 'https://github.com/Repo-pr/SnowHelp/blob/main/docs/PRIVACY.md' }],
      },
    ],
  },
  {
    group: 'Staying safe',
    items: [
      {
        q: 'Who should I call in an emergency?',
        a: 'Call 112, India’s single emergency number for police, fire and ambulance. On national highways, 1033 is the NHAI helpline. SnowHelp lists each state’s disaster control room numbers with their official sources.',
        src: [{ name: '112 India (ERSS)', url: 'https://112.gov.in/faq' }],
      },
      {
        q: 'What is altitude sickness, and why rest in Leh?',
        a: 'Leh is about 3,500 m high. Ladakh’s tourism department asks visitors to rest at least 48 hours after arriving, avoid alcohol and strenuous activity, and climb no more than 500 m a day after that. Warning signs include headache, nausea and poor sleep. Breathlessness at rest, confusion or loss of coordination are serious: descend at once and get medical help.',
        src: [{ name: 'Ladakh Tourism advisory', url: 'https://tourism.ladakh.gov.in/advisory' }],
      },
      {
        q: 'How do I spot hypothermia?',
        a: 'Watch for shivering, exhaustion, confusion, clumsy hands, slurred speech and drowsiness. It is an emergency: get medical help, get the person somewhere warm, remove wet clothes and warm the chest, neck, head and groin first. Warm drinks help, but no alcohol.',
        src: [{ name: 'CDC: preventing hypothermia', url: 'https://www.cdc.gov/winter-weather/prevention/index.html' }],
      },
      {
        q: 'How do I spot frostbite?',
        a: 'Look for red or painful skin, then white or greyish-yellow patches that feel firm, waxy or numb. Warm it with body heat or comfortably warm water. Don’t rub it, don’t use snow, and don’t use a heater or hot water: numb skin burns easily.',
        src: [{ name: 'CDC: preventing frostbite', url: 'https://www.cdc.gov/winter-weather/prevention/preventing-frostbite.html' }],
      },
      {
        q: 'Is it safe to run the engine for heat when I’m stuck?',
        a: 'Only with the exhaust pipe clear of snow. A blocked tailpipe fills the car with carbon monoxide, which has no smell or colour and can kill. Clear the pipe, open a window slightly, and run the engine in short spells. SnowHelp’s safety timer reminds you when to stop and check.',
        src: [{ name: 'CDC: clear snow from tailpipes', url: 'https://www.cdc.gov/natural-disasters/psa-toolkit/clear-snow-from-tailpipes.html' }],
      },
      {
        q: 'What is wind chill?',
        a: 'Wind makes cold air feel colder and takes heat from your body faster. SnowHelp shows a “feels like” temperature from the forecast wind and temperature, which is why exposed skin can get frostbite well before the thermometer looks extreme.',
      },
      {
        q: 'Should I stay with the car if I’m stranded?',
        a: 'Usually yes: a car is easier for rescuers to find and gives shelter. Leave only if help is close and you can see the way. Tell someone where you are, keep the tailpipe clear and save phone battery.',
      },
    ],
  },
];

export function Faq() {
  return (
    <section className="hcard faq" aria-labelledby="h-faq">
      <h2 id="h-faq" className="hcard-title"><HelpCircle size={18} aria-hidden="true" /> Questions and answers</h2>
      {FAQ.map((g) => (
        <div key={g.group} className="faq-group">
          <h3 className="faq-group-title">{g.group}</h3>
          {g.items.map((it) => (
            <details key={it.q} className="faq-item">
              <summary>{it.q}</summary>
              <p>{it.a}</p>
              {it.src && (
                <p className="source">
                  Source: {it.src.map((s, i) => (
                    <span key={s.url}>{i ? ' · ' : ''}<a href={s.url} target="_blank" rel="noreferrer">{s.name}</a></span>
                  ))}
                </p>
              )}
            </details>
          ))}
        </div>
      ))}
      <p className="hcard-foot">SnowHelp is not an emergency service. Always follow police and district administration instructions.</p>
    </section>
  );
}
