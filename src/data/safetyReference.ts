export interface EmergencyHelpline {
  id: string;
  label: string;
  number: string;
  dialHref?: string;
  scope: string;
  note: string;
}

export interface OfficialAdvisoryLink {
  id: string;
  name: string;
  authority: string;
  url: string;
  summary: string;
}

export interface SafetyGuideSection {
  id: string;
  title: string;
  points: string[];
}

export interface DefaultSafetyChecklistItem {
  id: string;
  text: string;
  done: boolean;
}

export const INDIA_EMERGENCY_HELPLINES: EmergencyHelpline[] = [
  {
    id: 'erss-112',
    label: 'National Emergency (ERSS)',
    number: '112',
    dialHref: 'tel:112',
    scope: 'Pan-India · 24×7',
    note: 'Single emergency number for police, fire, and medical assistance across India.',
  },
  {
    id: 'police-100',
    label: 'Police',
    number: '100',
    dialHref: 'tel:100',
    scope: 'Pan-India',
    note: 'Direct police control room line (routed alongside 112 in most states).',
  },
  {
    id: 'ambulance-108',
    label: 'Ambulance & Medical',
    number: '108 / 102',
    dialHref: 'tel:108',
    scope: 'Pan-India',
    note: 'Emergency medical transport; availability varies by state and district.',
  },
  {
    id: 'fire-101',
    label: 'Fire & Rescue',
    number: '101',
    dialHref: 'tel:101',
    scope: 'Pan-India',
    note: 'Local fire and rescue emergency service.',
  },
  {
    id: 'tourist-1363',
    label: 'Incredible India Tourist Helpline',
    number: '1363',
    dialHref: 'tel:1363',
    scope: 'Pan-India · 24×7',
    note: 'Ministry of Tourism multilingual helpline for tourist assistance and information (also reachable via 1800-11-1363).',
  },
  {
    id: 'women-181',
    label: 'Women Helpline',
    number: '181',
    dialHref: 'tel:181',
    scope: 'Pan-India · 24×7',
    note: 'Support and emergency response line for women across India.',
  },
  {
    id: 'women-1091',
    label: 'Women in Distress (Police)',
    number: '1091',
    dialHref: 'tel:1091',
    scope: 'State police lines',
    note: 'Dedicated police helpline in many Indian cities and states.',
  },
  {
    id: 'rail-139',
    label: 'Indian Railways Helpline',
    number: '139',
    dialHref: 'tel:139',
    scope: 'Indian Railways · 24×7',
    note: 'Rail travel inquiries, assistance, and onboard security complaints.',
  },
  {
    id: 'highway-1073',
    label: 'National Highway Emergency',
    number: '1073',
    dialHref: 'tel:1073',
    scope: 'National Highways',
    note: 'Roadside emergency reporting on highways.',
  },
  {
    id: 'cyber-1930',
    label: 'National Cyber Crime Helpline',
    number: '1930',
    dialHref: 'tel:1930',
    scope: 'Pan-India',
    note: 'Report online payment fraud or cyber incidents promptly.',
  },
];

export const INTERNATIONAL_GENERAL_NUMBERS: EmergencyHelpline[] = [
  {
    id: 'eu-112',
    label: 'Europe & GSM Standard',
    number: '112',
    dialHref: 'tel:112',
    scope: 'EU / EEA & many mobile networks',
    note: 'Standard emergency number across the European Union and many GSM countries.',
  },
  {
    id: 'na-911',
    label: 'North America',
    number: '911',
    scope: 'USA & Canada',
    note: 'Verify regional numbers if travelling to territories or rural areas.',
  },
  {
    id: 'uk-999',
    label: 'United Kingdom',
    number: '999 / 112',
    scope: 'UK',
    note: 'Both connect to police, ambulance, and fire services.',
  },
  {
    id: 'au-000',
    label: 'Australia',
    number: '000',
    scope: 'Australia',
    note: 'Triple Zero for urgent police, fire, or ambulance help.',
  },
  {
    id: 'jp-110-119',
    label: 'Japan',
    number: '110 (Police) · 119 (Fire/EMS)',
    scope: 'Japan',
    note: 'Confirm nearest English-speaking hospital or embassy line before departure.',
  },
];

export const OFFICIAL_ADVISORY_LINKS: OfficialAdvisoryLink[] = [
  {
    id: 'mea-madad',
    name: 'MEA MADAD Consular Portal',
    authority: 'Government of India',
    url: 'https://portal2.madad.gov.in',
    summary: 'Official Indian consular grievance and emergency assistance registration for Indian citizens abroad.',
  },
  {
    id: 'india-evisa',
    name: 'Official India e-Visa Portal',
    authority: 'Ministry of Home Affairs, India',
    url: 'https://indianvisaonline.gov.in/evisa/tvoa.html',
    summary: 'Official government source for Indian e-Visa eligibility and requirements.',
  },
  {
    id: 'who-health',
    name: 'WHO International Travel & Health',
    authority: 'World Health Organization',
    url: 'https://www.who.int/health-topics/travel-and-health',
    summary: 'Global travel health guidance, vaccination advisories, and outbreak updates.',
  },
  {
    id: 'uk-fcdo',
    name: 'UK Foreign Travel Advice',
    authority: 'UK FCDO',
    url: 'https://www.gov.uk/foreign-travel-advice',
    summary: 'Country-by-country entry rules, safety advisories, and local emergency updates.',
  },
  {
    id: 'us-state',
    name: 'US Travel Advisories',
    authority: 'U.S. Department of State',
    url: 'https://travel.state.gov/content/travel/en/traveladvisories/traveladvisories.html',
    summary: 'Regularly updated destination safety levels and embassy notices.',
  },
  {
    id: 'au-smartraveller',
    name: 'Smartraveller',
    authority: 'Australian Government DFAT',
    url: 'https://www.smartraveller.gov.au',
    summary: 'Independent country travel advisories and practical safety checklists.',
  },
];

export const DEFAULT_SAFETY_CHECKLIST: DefaultSafetyChecklistItem[] = [
  { id: 'sc-1', text: 'Check official government travel advisories and entry rules for your destination.', done: false },
  { id: 'sc-2', text: 'Confirm travel and medical insurance covers your activities and altitude.', done: false },
  { id: 'sc-3', text: 'Share your itinerary, stay name, and check-in times with a trusted contact.', done: false },
  { id: 'sc-4', text: 'Save local emergency numbers and nearest embassy/consulate contact offline.', done: false },
  { id: 'sc-5', text: 'Keep offline maps and written stay address saved on your phone.', done: false },
  { id: 'sc-6', text: 'Enable two-factor authentication and bank SMS alerts before departure.', done: false },
  { id: 'sc-7', text: 'Verify airport/station pickup via official prepaid counter or verified app.', done: false },
  { id: 'sc-8', text: 'Pack basic first-aid items, prescription medicines, and ORS/hydration packs.', done: false },
  { id: 'sc-9', text: 'Store encrypted copies of key documents separately from originals (never in plain notes).', done: false },
  { id: 'sc-10', text: 'Review local weather forecasts and seasonal alerts (monsoon, heatwave, snow).', done: false },
  { id: 'sc-11', text: 'Carry a small amount of local cash alongside digital payment options.', done: false },
  { id: 'sc-12', text: 'Note local cultural norms, restricted areas, and photography rules.', done: false },
];

export const SAFETY_GUIDE_SECTIONS: SafetyGuideSection[] = [
  {
    id: 'transport',
    title: 'Transport & Late Arrivals',
    points: [
      'Use official prepaid taxi booths at Indian airports and railway stations, or verify plate numbers inside ride-hailing apps before boarding.',
      'For intercity night travel, share live trip location or booking details with family or a trusted friend.',
      'Prefer well-lit main exits and confirm hotel drop-off locations on your map during the ride.',
    ],
  },
  {
    id: 'health',
    title: 'Health, Water & High Altitude',
    points: [
      'In high-altitude regions such as Ladakh, Spiti, or Sikkim, plan gradual acclimatization, hydrate well, and monitor symptoms of altitude sickness.',
      'Check sealed bottle caps or use trusted filtration when unsure about drinking water quality.',
      'Carry prescriptions in original packaging with a copy of the doctor’s note when crossing borders.',
    ],
  },
  {
    id: 'digital',
    title: 'Payments, Scams & Digital Safety',
    points: [
      'Avoid public Wi-Fi for banking or UPI logins; use mobile data or a trusted VPN.',
      'Never scan an unfamiliar QR code to "receive" a refund or share UPI PINs or OTPs.',
      'If approached by unsolicited touts claiming an attraction is "closed today", verify directly at the official entrance or hotel desk.',
    ],
  },
  {
    id: 'solo',
    title: 'Solo & Women Travellers',
    points: [
      'Choose accommodations in well-reviewed central areas with 24-hour front desk support.',
      'Keep emergency dial shortcuts configured on your lock screen (e.g., 112 in India).',
      'Trust your instincts when moving between quieter neighbourhoods after dark and step into a busy shop or cafe if unsure.',
    ],
  },
  {
    id: 'weather',
    title: 'Weather, Monsoon & Outdoors',
    points: [
      'During monsoon and winter fog seasons, allow generous buffer time for mountain roads, ferries, and trains.',
      'Check local avalanche, landslide, or coastal warnings before treks and water excursions.',
      'Register with local forest or trek checkpoints where required and avoid hiking alone after sunset.',
    ],
  },
  {
    id: 'privacy',
    title: 'Documents & Personal Privacy',
    points: [
      'Keep emergency contact names and insurer helplines accessible, but never store Aadhaar numbers, passport numbers, passwords, or payment card digits in plain travel notes.',
      'Leave physical spare copies of essentials with a trusted person at home rather than carrying everything in one bag.',
    ],
  },
];
