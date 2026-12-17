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
  /** Hindi version of the same line */
  hi: string;
  src: string[];
  /** SnowHelp's own advice, based on the cited fact */
  ours?: boolean;
}

export interface GuideBlock {
  heading: string;
  headingHi: string;
  lines: GuideLine[];
}

export interface GuideTopic {
  id: string;
  title: string;
  titleHi: string;
  /** one line shown before opening */
  gist: string;
  gistHi: string;
  blocks: GuideBlock[];
}

export type GuideLang = 'en' | 'hi';

export const GUIDE_UI = {
  en: {
    title: 'Survival guide',
    tap: 'Tap a topic. Works offline.',
    general: 'General guidance only, not medical advice. Follow rescuers and doctors first.',
    ours: 'SnowHelp advice, based on ',
  },
  hi: {
    title: 'बचाव गाइड',
    tap: 'कोई विषय चुनें। यह बिना नेटवर्क के भी चलता है।',
    general: 'यह केवल सामान्य जानकारी है, डॉक्टर की सलाह नहीं। बचाव दल और डॉक्टर की बात पहले मानें।',
    ours: 'SnowHelp की सलाह, इस पर आधारित: ',
  },
} as const;

export const SURVIVAL_CHECKED_ON = '17 Dec 2026';

export const GUIDE: GuideTopic[] = [
  {
    id: 'car',
    title: 'Snowed in, in your car',
    titleHi: 'बर्फ़ में गाड़ी फँस जाए',
    gist: 'Stay with the car. Engine about 10 minutes an hour. Keep the exhaust pipe clear.',
    gistHi: 'गाड़ी के अंदर रहें। हर घंटे इंजन लगभग 10 मिनट ही चलाएँ। साइलेंसर पाइप से बर्फ़ हटाते रहें।',
    blocks: [
      {
        heading: 'Stay with the car',
        headingHi: 'गाड़ी के साथ रहें',
        lines: [
          { text: 'Stay in your vehicle. In wind and falling snow you can lose your way within minutes if you walk off.', hi: 'गाड़ी के अंदर ही रहें। तेज़ हवा और गिरती बर्फ़ में पैदल निकलने पर कुछ ही मिनटों में रास्ता भटक सकते हैं।', src: ['nws'] },
        ],
      },
      {
        heading: 'Keep the exhaust clear and let air in',
        headingHi: 'साइलेंसर पाइप साफ़ रखें, हवा आने दें',
        lines: [
          { text: 'Run the engine only about 10 minutes each hour, for heat.', hi: 'गर्मी के लिए इंजन हर घंटे सिर्फ़ लगभग 10 मिनट चलाएँ।', src: ['nws', 'cdcStorm'] },
          { text: 'Before you start it, and while it runs, make sure snow is not blocking the exhaust pipe.', hi: 'इंजन चालू करने से पहले और चलते समय देखें कि साइलेंसर पाइप (एग्ज़ॉस्ट) बर्फ़ से बंद न हो।', src: ['nws', 'cdcStorm'] },
          { text: 'While the engine runs, open one window a little for fresh air.', hi: 'इंजन चलते समय एक खिड़की थोड़ी खुली रखें, ताकि ताज़ी हवा आती रहे।', src: ['nws', 'cdcStorm'] },
        ],
      },
      {
        heading: 'Keep warm',
        headingHi: 'शरीर गर्म रखें',
        lines: [
          { text: 'Do not count on the car to keep you warm enough. Put on every layer you have.', hi: 'सिर्फ़ गाड़ी की गर्मी पर भरोसा न करें। जितने कपड़े हैं, सब पहन लें।', src: ['cdcStorm'] },
          { text: 'Move your arms, legs, fingers and toes hard from time to time to keep blood flowing.', hi: 'बीच-बीच में हाथ, पैर, उँगलियाँ और पैर की उँगलियाँ ज़ोर से हिलाते रहें, ताकि ख़ून का बहाव बना रहे।', src: ['nws', 'cdcStorm'] },
          { text: 'Wear a cap. Mittens keep hands warmer than gloves, because the fingers share heat.', hi: 'टोपी पहनें। उँगलियों वाले दस्तानों से बिना उँगलियों वाले (मिटन) दस्ताने हाथ ज़्यादा गर्म रखते हैं।', src: ['ndma'] },
        ],
      },
      {
        heading: 'Help rescuers find you',
        headingHi: 'बचाव दल को दिखें',
        lines: [
          { text: 'At night, switch on the inside light while the engine runs.', hi: 'रात में, इंजन चलते समय गाड़ी के अंदर की लाइट जला दें।', src: ['nws'] },
          { text: 'Tie a bright cloth, red if you have one, to the antenna or a door.', hi: 'एंटीना या दरवाज़े पर चमकीला कपड़ा बाँधें, हो सके तो लाल।', src: ['nws'] },
          { text: 'When the snow stops falling, raise the bonnet to show you need help.', hi: 'बर्फ़ गिरना रुक जाए तो बोनट ऊपर उठा दें, ताकि पता चले कि आपको मदद चाहिए।', src: ['nws'] },
        ],
      },
      {
        heading: 'Do not',
        headingHi: 'यह न करें',
        lines: [
          { text: 'Do not walk away from the car into wind-driven snow.', hi: 'तेज़ हवा और बर्फ़ में गाड़ी छोड़कर पैदल न निकलें।', src: ['nws'] },
          { text: 'Do not run the engine if snow is blocking the exhaust pipe.', hi: 'साइलेंसर पाइप बर्फ़ से बंद हो तो इंजन न चलाएँ।', src: ['nws', 'cdcStorm'] },
          { text: 'Do not sleep while the engine runs. If it must run, one person stays awake and keeps the timer on.', hi: 'इंजन चलते समय सोएँ नहीं। इंजन चलाना ही पड़े तो एक व्यक्ति जागता रहे और टाइमर चालू रखे।', src: ['cdcCo'], ours: true },
        ],
      },
    ],
  },
  {
    id: 'co',
    title: 'Carbon monoxide (CO) poisoning',
    titleHi: 'कार्बन मोनोऑक्साइड (CO) गैस का ज़हर',
    gist: 'You cannot see or smell CO. Headache, dizziness or confusion: engine off, fresh air, call 112.',
    gistHi: 'CO न दिखती है, न उसकी गंध आती है। सिरदर्द, चक्कर या उलझन हो तो: इंजन बंद, ताज़ी हवा, 112 पर फ़ोन।',
    blocks: [
      {
        heading: 'Signs',
        headingHi: 'लक्षण',
        lines: [
          { text: 'Headache, dizziness, weakness, upset stomach, vomiting, chest pain, confusion. It can feel like flu.', hi: 'सिरदर्द, चक्कर, कमज़ोरी, पेट ख़राब, उल्टी, सीने में दर्द, उलझन। यह फ़्लू जैसा लग सकता है।', src: ['cdcCo'] },
          { text: 'A lot of CO makes people faint, and it can kill.', hi: 'ज़्यादा CO से इंसान बेहोश हो सकता है, और जान भी जा सकती है।', src: ['cdcCo'] },
          { text: 'People who are asleep or drunk can die from CO before they have any symptoms.', hi: 'सोते हुए या नशे में व्यक्ति की मौत कोई लक्षण दिखने से पहले ही हो सकती है।', src: ['cdcCo'] },
        ],
      },
      {
        heading: 'Do this',
        headingHi: 'यह करें',
        lines: [
          { text: 'If anyone has these signs: switch the engine off and get to fresh air at once.', hi: 'किसी में ये लक्षण हों तो: तुरंत इंजन बंद करें और ताज़ी हवा में जाएँ।', src: ['niosh'] },
          { text: 'Call 112 for medical help.', hi: 'डॉक्टरी मदद के लिए 112 पर फ़ोन करें।', src: ['niosh'] },
          { text: 'The person with symptoms must not drive. Someone else drives them to a hospital.', hi: 'जिसमें लक्षण हैं वह गाड़ी न चलाए। कोई और उन्हें अस्पताल ले जाए।', src: ['niosh'] },
          { text: 'Never sleep while the engine runs. If it must run, one person stays awake and keeps the timer on.', hi: 'इंजन चलते समय कभी न सोएँ। इंजन चलाना ही पड़े तो एक व्यक्ति जागता रहे और टाइमर चालू रखे।', src: ['cdcCo'], ours: true },
        ],
      },
    ],
  },
  {
    id: 'hypothermia',
    title: 'Hypothermia (body too cold)',
    titleHi: 'हाइपोथर्मिया (शरीर बहुत ठंडा)',
    gist: 'Shivering, confusion, slurred speech, drowsiness. Remove wet clothes, wrap in dry layers, call 112.',
    gistHi: 'कंपकंपी, उलझन, लड़खड़ाती बोली, नींद आना। गीले कपड़े उतारें, सूखे कपड़ों-कंबलों में लपेटें, 112 पर फ़ोन करें।',
    blocks: [
      {
        heading: 'Signs',
        headingHi: 'लक्षण',
        lines: [
          { text: 'Adults: shivering, exhaustion, confusion, fumbling hands, memory loss, slurred speech, drowsiness.', hi: 'बड़ों में: कंपकंपी, बहुत थकान, उलझन, हाथों से चीज़ें ठीक से न पकड़ पाना, भूलना, लड़खड़ाती बोली, नींद आना।', src: ['cdcCold'] },
          { text: 'Babies: bright red, cold skin and very low energy.', hi: 'छोटे बच्चों में: चटक लाल, ठंडी त्वचा और बहुत सुस्ती।', src: ['cdcCold'] },
          { text: 'Body temperature below 35°C (95°F) needs medical help immediately.', hi: 'शरीर का तापमान 35°C (95°F) से कम हो तो तुरंत डॉक्टरी मदद चाहिए।', src: ['cdcCold'] },
        ],
      },
      {
        heading: 'Do this',
        headingHi: 'यह करें',
        lines: [
          { text: 'Get medical help as soon as possible: call 112.', hi: 'जितनी जल्दी हो सके डॉक्टरी मदद लें: 112 पर फ़ोन करें।', src: ['cdcCold'] },
          { text: 'Get them into the warmest shelter you have.', hi: 'उन्हें सबसे गर्म जगह पर ले जाएँ।', src: ['cdcCold'] },
          { text: 'Take off any wet clothing.', hi: 'गीले कपड़े उतार दें।', src: ['cdcCold'] },
          { text: 'Warm them under dry layers of blankets and clothing.', hi: 'सूखे कंबलों और कपड़ों की परतों में लपेटकर गर्म करें।', src: ['cdcCold'] },
        ],
      },
    ],
  },
  {
    id: 'frostbite',
    title: 'Frostbite (frozen skin)',
    titleHi: 'फ़्रॉस्टबाइट (त्वचा जम जाना)',
    gist: 'Pale, waxy or numb skin on fingers, toes, ears or nose. Do not rub it. Do not warm it on a stove or heater.',
    gistHi: 'उँगलियों, पैर की उँगलियों, कान या नाक की त्वचा पीली, मोम जैसी या सुन्न हो जाए। रगड़ें नहीं। चूल्हे या हीटर पर न सेकें।',
    blocks: [
      {
        heading: 'Signs',
        headingHi: 'लक्षण',
        lines: [
          { text: 'Redness or pain in the skin can be the first sign.', hi: 'त्वचा का लाल होना या दर्द पहला लक्षण हो सकता है।', src: ['cdcCold'] },
          { text: 'Then: white or greyish-yellow skin, skin that feels unusually firm or waxy, numbness.', hi: 'फिर: त्वचा सफ़ेद या भूरी-पीली, असामान्य रूप से सख़्त या मोम जैसी, और सुन्न।', src: ['cdcCold'] },
          { text: 'Watch fingers, toes, earlobes and the tip of the nose: loss of feeling, white or pale skin.', hi: 'उँगलियों, पैर की उँगलियों, कान की लौ और नाक की नोक पर ध्यान दें: सुन्नपन, सफ़ेद या पीली त्वचा।', src: ['ndma'] },
        ],
      },
      {
        heading: 'Do this',
        headingHi: 'यह करें',
        lines: [
          { text: 'Get medical help as soon as possible: call 112.', hi: 'जितनी जल्दी हो सके डॉक्टरी मदद लें: 112 पर फ़ोन करें।', src: ['cdcCold'] },
          { text: 'Get into the warmest shelter you have and take off wet clothing.', hi: 'सबसे गर्म जगह पर जाएँ और गीले कपड़े उतार दें।', src: ['cdcCold'] },
          { text: 'If you have it, put the area in warm-to-touch water (not hot).', hi: 'हो सके तो उस हिस्से को गुनगुने पानी में रखें (गर्म नहीं, बस छूने में हल्का गर्म)।', src: ['cdcCold'] },
        ],
      },
      {
        heading: 'Do not',
        headingHi: 'यह न करें',
        lines: [
          { text: 'Do not rub or massage frostbitten skin.', hi: 'जमी हुई त्वचा को रगड़ें या मालिश न करें।', src: ['cdcCold'] },
          { text: 'Do not walk on frostbitten feet or toes unless you have to.', hi: 'जमे हुए पैरों या उँगलियों पर तभी चलें जब बहुत ज़रूरी हो।', src: ['cdcCold'] },
          { text: 'Do not warm it with a fireplace, stove, heat lamp, radiator, heating pad or electric blanket.', hi: 'अंगीठी, चूल्हे, हीट लैंप, हीटर, हीटिंग पैड या बिजली वाले कंबल से न सेकें।', src: ['cdcCold'] },
        ],
      },
    ],
  },
];
