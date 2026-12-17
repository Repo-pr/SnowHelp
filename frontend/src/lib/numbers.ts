/**
 * Emergency numbers, checked against official sources on 17 Dec 2026.
 * Every entry names its source; docs/SOURCES.md lists them too.
 * Only numbers we could find on an official (government) source are here.
 */
export interface EmergencyNumber {
  number: string; // as shown
  dial: string; // for tel:
  name: string;
  what: string;
  source: string;
  sourceUrl: string;
}
export interface NumberGroup {
  title: string;
  note?: string;
  items: EmergencyNumber[];
}

export const CHECKED_ON = '17 Dec 2026';

export const NUMBER_GROUPS: NumberGroup[] = [
  {
    title: 'All of India',
    items: [
      {
        number: '112', dial: '112', name: 'Emergency (police, fire, ambulance, disaster)',
        what: 'India’s single emergency number (ERSS). Call first. 112.gov.in also lists SMS, email and the 112 India app as ways to reach it.',
        source: 'Emergency Response Support System, Ministry of Home Affairs', sourceUrl: 'https://112.gov.in/faq',
      },
      {
        number: '1033', dial: '1033', name: 'National Highways helpline (NHAI)',
        what: 'Accidents and breakdowns on national highways: ambulance, crane, patrol. 24×7, toll-free.',
        source: 'Ministry of Road Transport & Highways (PIB)', sourceUrl: 'https://pib.gov.in/PressReleasePage.aspx?PRID=2310140',
      },
      {
        number: '1073', dial: '1073', name: 'Road accident helpline',
        what: 'Listed as the road accident helpline in the national portal’s helpline directory.',
        source: 'National Portal of India, helpline directory', sourceUrl: 'https://india.gov.in/directory/helpline',
      },
      {
        number: '+91 97110 77372', dial: '+919711077372', name: 'NDRF helpline',
        what: 'National Disaster Response Force.',
        source: 'NDRF official website', sourceUrl: 'https://www.ndrf.gov.in/',
      },
    ],
  },
  {
    title: 'Himachal Pradesh',
    items: [
      {
        number: '1070', dial: '1070', name: 'State Emergency Operation Centre',
        what: 'Toll-free, state disaster control room.',
        source: 'HP State Disaster Management Authority', sourceUrl: 'https://www.hpsdma.nic.in/',
      },
      {
        number: '1077', dial: '1077', name: 'District Emergency Operation Centre',
        what: 'Toll-free, your district’s disaster control room.',
        source: 'HP State Disaster Management Authority', sourceUrl: 'https://www.hpsdma.nic.in/',
      },
    ],
  },
  {
    title: 'Uttarakhand',
    items: [
      {
        number: '1070', dial: '1070', name: 'State Emergency Operation Centre',
        what: 'Toll-free, 24×7 state disaster control room.',
        source: 'Uttarakhand State Disaster Management Authority', sourceUrl: 'https://usdma.uk.gov.in/',
      },
      {
        number: '1077', dial: '1077', name: 'District Emergency Operation Centre',
        what: 'Toll-free, your district’s disaster control room.',
        source: 'Uttarakhand State Disaster Management Authority', sourceUrl: 'https://usdma.uk.gov.in/',
      },
    ],
  },
  {
    title: 'Ladakh (Leh)',
    items: [
      {
        number: '1800-180-7124', dial: '18001807124', name: 'Leh District Emergency Operation Centre',
        what: 'Toll-free. Taken from an undated official document, so call 112 if it does not connect.',
        source: 'Ladakh Disaster Management Authority, EOC SOP', sourceUrl: 'https://ldma.ladakh.gov.in/docs/SOP-EOC.pdf',
      },
      {
        number: '01982-258880', dial: '01982258880', name: 'Leh Police Control Room',
        what: 'District Leh police control room.',
        source: 'Ladakh Police', sourceUrl: 'https://police.ladakh.gov.in/',
      },
    ],
  },
  {
    title: 'Jammu & Kashmir',
    note: 'We could not find an official state disaster number online. Use 112: J&K routes disaster calls through Dial 112 (ERSS).',
    items: [],
  },
  {
    title: 'Sikkim',
    note: 'We could not find an official state disaster number online. Use 112: Sikkim’s disaster authority has integrated ERSS 112 into its disaster operations.',
    items: [],
  },
];
