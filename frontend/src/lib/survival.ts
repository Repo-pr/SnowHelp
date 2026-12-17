/**
 * Feature 11: survival protocol, offline.
 * Every line points to the official source it comes from (checked 17 Dec 2026).
 * Lines marked `ours` are SnowHelp's own advice drawn from the cited fact, and the
 * screen says so. No medical advice here goes beyond what the sources say.
 */

export interface SurvivalSource {
  id: string;
  name: string;
  url: string;
}

export const SURVIVAL_SOURCES: Record<string, SurvivalSource> = {
  nws: { id: 'nws', name: 'US National Weather Service: during a winter storm', url: 'https://www.weather.gov/safety/winter-during' },
  cdcStorm: { id: 'cdcStorm', name: 'CDC: safety during a winter storm', url: 'https://www.cdc.gov/winter-weather/safety/stay-safe-during-after-a-winter-storm-safety.html' },
  cdcCo: { id: 'cdcCo', name: 'CDC: carbon monoxide poisoning basics', url: 'https://www.cdc.gov/carbon-monoxide/about/index.html' },
  niosh: { id: 'niosh', name: 'CDC NIOSH: carbon monoxide hazards', url: 'https://www.cdc.gov/niosh/carbon-monoxide/about/index.html' },
  cdcCold: { id: 'cdcCold', name: 'CDC: Avoid. Spot. Treat. Frostbite and hypothermia', url: 'https://www.cdc.gov/winter-weather/media/pdf/avoid-spot-treat-frostbite.pdf' },
  ndma: { id: 'ndma', name: 'NDMA (Government of India): cold wave', url: 'https://ndma.gov.in/Resources/awareness/Cold_Wave' },
};

export interface GuideLine {
  text: string;
  src: string[];
  /** SnowHelp's own advice, based on the cited fact */
  ours?: boolean;
}

export interface GuideBlock {
  heading: string;
  lines: GuideLine[];
}

export interface GuideTopic {
  id: string;
  title: string;
  /** one line shown before opening */
  gist: string;
  blocks: GuideBlock[];
}

export const SURVIVAL_CHECKED_ON = '17 Dec 2026';

export const GUIDE: GuideTopic[] = [
  {
    id: 'car',
    title: 'Snowed in, in your car',
    gist: 'Stay with the car. Engine about 10 minutes an hour. Keep the exhaust pipe clear.',
    blocks: [
      {
        heading: 'Do this',
        lines: [
          { text: 'Stay in your vehicle. In wind and falling snow you can lose your way within minutes if you walk off.', src: ['nws'] },
          { text: 'Run the engine only about 10 minutes each hour, for heat.', src: ['nws', 'cdcStorm'] },
          { text: 'Before you start it, and while it runs, make sure snow is not blocking the exhaust pipe.', src: ['nws', 'cdcStorm'] },
          { text: 'While the engine runs, open one window a little for fresh air.', src: ['nws', 'cdcStorm'] },
          { text: 'Do not count on the car to keep you warm enough. Put on every layer you have.', src: ['cdcStorm'] },
          { text: 'Move your arms, legs, fingers and toes hard from time to time to keep blood flowing.', src: ['nws'] },
          { text: 'Wear a cap. Mittens keep hands warmer than gloves, because the fingers share heat.', src: ['ndma'] },
        ],
      },
      {
        heading: 'Help rescuers find you',
        lines: [
          { text: 'At night, switch on the inside light while the engine runs.', src: ['nws'] },
          { text: 'Tie a bright cloth, red if you have one, to the antenna or a door.', src: ['nws'] },
          { text: 'When the snow stops falling, raise the bonnet to show you need help.', src: ['nws'] },
        ],
      },
    ],
  },
  {
    id: 'co',
    title: 'Carbon monoxide (CO) poisoning',
    gist: 'You cannot see or smell CO. Headache, dizziness or confusion: engine off, fresh air, call 112.',
    blocks: [
      {
        heading: 'Signs',
        lines: [
          { text: 'Headache, dizziness, weakness, upset stomach, vomiting, chest pain, confusion. It can feel like flu.', src: ['cdcCo'] },
          { text: 'A lot of CO makes people faint, and it can kill.', src: ['cdcCo'] },
          { text: 'People who are asleep or drunk can die from CO before they have any symptoms.', src: ['cdcCo'] },
        ],
      },
      {
        heading: 'Do this',
        lines: [
          { text: 'If anyone has these signs: switch the engine off and get to fresh air at once.', src: ['niosh'] },
          { text: 'Call 112 for medical help.', src: ['niosh'] },
          { text: 'The person with symptoms must not drive. Someone else drives them to a hospital.', src: ['niosh'] },
          { text: 'Never sleep while the engine runs. If it must run, one person stays awake and keeps the timer on.', src: ['cdcCo'], ours: true },
        ],
      },
    ],
  },
  {
    id: 'hypothermia',
    title: 'Hypothermia (body too cold)',
    gist: 'Shivering, confusion, slurred speech, drowsiness. Remove wet clothes, wrap in dry layers, call 112.',
    blocks: [
      {
        heading: 'Signs',
        lines: [
          { text: 'Adults: shivering, exhaustion, confusion, fumbling hands, memory loss, slurred speech, drowsiness.', src: ['cdcCold'] },
          { text: 'Babies: bright red, cold skin and very low energy.', src: ['cdcCold'] },
          { text: 'Body temperature below 35°C (95°F) needs medical help immediately.', src: ['cdcCold'] },
        ],
      },
      {
        heading: 'Do this',
        lines: [
          { text: 'Get medical help as soon as possible: call 112.', src: ['cdcCold'] },
          { text: 'Get them into the warmest shelter you have.', src: ['cdcCold'] },
          { text: 'Take off any wet clothing.', src: ['cdcCold'] },
          { text: 'Warm them under dry layers of blankets and clothing.', src: ['cdcCold'] },
        ],
      },
    ],
  },
  {
    id: 'frostbite',
    title: 'Frostbite (frozen skin)',
    gist: 'Pale, waxy or numb skin on fingers, toes, ears or nose. Do not rub it. Do not warm it on a stove or heater.',
    blocks: [
      {
        heading: 'Signs',
        lines: [
          { text: 'Redness or pain in the skin can be the first sign.', src: ['cdcCold'] },
          { text: 'Then: white or greyish-yellow skin, skin that feels unusually firm or waxy, numbness.', src: ['cdcCold'] },
          { text: 'Watch fingers, toes, earlobes and the tip of the nose: loss of feeling, white or pale skin.', src: ['ndma'] },
        ],
      },
      {
        heading: 'Do this',
        lines: [
          { text: 'Get medical help as soon as possible: call 112.', src: ['cdcCold'] },
          { text: 'Get into the warmest shelter you have and take off wet clothing.', src: ['cdcCold'] },
          { text: 'If you have it, put the area in warm-to-touch water (not hot).', src: ['cdcCold'] },
        ],
      },
      {
        heading: 'Do not',
        lines: [
          { text: 'Do not rub or massage frostbitten skin.', src: ['cdcCold'] },
          { text: 'Do not walk on frostbitten feet or toes unless you have to.', src: ['cdcCold'] },
          { text: 'Do not warm it with a fireplace, stove, heat lamp, radiator, heating pad or electric blanket.', src: ['cdcCold'] },
        ],
      },
    ],
  },
];
