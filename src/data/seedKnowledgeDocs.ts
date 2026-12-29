import { KnowledgeDoc } from '../types/knowledge';

const TODAY = new Date().toISOString().slice(0, 10);

export const SEED_KNOWLEDGE_DOCS: KnowledgeDoc[] = [
  {
    id: 'india-seasons-and-planning-windows',
    title: 'India Seasons & Regional Planning Windows',
    place: 'India',
    topic: 'season',
    language: 'en',
    status: 'approved',
    sourceName: 'Taverse Editorial Planning Guide',
    sourceUrl: '',
    reviewDate: TODAY,
    content: `## Winter (November to February)
Winter is the most comfortable season for Rajasthan, Gujarat, Goa, Kerala, Karnataka heritage sites, and most of the Indian plains. Mornings and evenings in North India and desert towns such as Jaipur, Jodhpur, and Udaipur can be cool, so light layers help. Fog occasionally delays early-morning trains and flights in northern India between December and January; keep buffer time before tight connections.

## Summer (March to May)
Plains and desert cities become very hot by late March and April. If travelling during summer, favour Himalayan regions (Himachal Pradesh, Uttarakhand, Ladakh, Sikkim), hill stations (Munnar, Coorg, Darjeeling, Ooty), or schedule sightseeing strictly early morning and late afternoon. Always carry hydration, sun protection, and verify peak-summer water/heat advisories locally.

## Monsoon (June to September)
The southwest monsoon brings lush greenery across Kerala, the Western Ghats, Meghalaya, and Goa, along with lower off-season crowds. Heavy rain can cause landslides on mountain roads and rough seas along the coast, so verify road conditions and ferry/boat operations before departing.`,
  },
  {
    id: 'india-transport-and-rail-basics',
    title: 'India Rail, Road & Local Transport Basics',
    place: 'India',
    topic: 'transport',
    language: 'en',
    status: 'approved',
    sourceName: 'Taverse Editorial Planning Guide',
    sourceUrl: '',
    reviewDate: TODAY,
    content: `## Intercity Trains
Trains connect most major heritage, spiritual, and coastal towns across India and are often more relaxed than long highway drives. Popular routes and holiday weekends can fill weeks in advance, so check live seat availability and official booking portals directly rather than relying on estimates.

## Highway & Hill Drives
Distance on Indian hill and heritage roads rarely reflects travel time accurately—always check a live routing tool and add buffer time for traffic, ghat curves, and rest stops. For late-night arrivals, pre-arranged station or airport transfers are calmer and safer than negotiating street fares on arrival.

## Getting Around Cities
Auto-rickshaws, app-based cabs, metro lines (in major metros), and walking loops work best depending on neighbourhood density. Old-city cores in places like Jaipur, Udaipur, Varanasi, and Kochi have narrow lanes better explored on foot during early morning hours.`,
  },
  {
    id: 'rajasthan-etiquette-and-pacing',
    title: 'Rajasthan Heritage Etiquette, Packing & Calm Pacing',
    place: 'Rajasthan, India',
    topic: 'culture',
    language: 'en',
    status: 'approved',
    sourceName: 'Taverse Editorial Planning Guide',
    sourceUrl: '',
    reviewDate: TODAY,
    content: `## Temple & Heritage Etiquette
Dress modestly when visiting temples, stepwells, and active religious courtyards—shoulders and knees covered are generally expected. Remove footwear where signed and check photography permissions inside palace galleries and shrines before taking pictures.

## Calm Pacing in Jaipur, Jodhpur & Udaipur
Avoid stacking more than two major forts or palaces in a single day. Start big sites near opening hours for softer light, cooler air, and quieter courtyards, leaving midday for a relaxed lunch and shaded rest before sunset lake or bazaar walks.

## Practical Packing & Tickets
Carry comfortable walking shoes with grip for polished sandstone and steep ramparts, plus a reusable water bottle. Ticket prices, camera fees, and evening light-show timings change periodically—always confirm them at official counters before visiting.`,
  },
  {
    id: 'taverse-budget-and-verification-standards',
    title: 'How to Read Taverse Budget Estimates & Verify Facts',
    place: 'Worldwide',
    topic: 'budget',
    language: 'en',
    status: 'approved',
    sourceName: 'Taverse Trust & Methodology',
    sourceUrl: '',
    reviewDate: TODAY,
    content: `## Estimated vs Verified
Taverse separates general planning estimates from live provider data. Hotel stays, dining, entrance fees, and local transfers suggested by the AI are always planning estimates—never guaranteed live quotes. Always check current rates directly before booking.

## Budgeting Buffer
When planning domestic or international trips, keep a practical contingency buffer (commonly 10–15% of non-stay spend) for seasonal price shifts, local transport surges, and small incidentals. Exact arithmetic totals, splits, and currency conversions are calculated by the app rather than estimated by AI.

## Visas, Permits & Health Rules
Entry visas, e-visa eligibility, inner-line permits (such as parts of Ladakh, Sikkim, and Northeast India), and vaccination requirements change without notice. Always verify requirements on official government embassy or tourism portals prior to travel.`,
  },
];
