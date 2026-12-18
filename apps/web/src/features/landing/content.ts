/**
 * Landing copy + the illustrative trip shown in previews.
 * Everything here is sample data for marketing previews only — always rendered with a "Preview" label
 * and never stored or sent to the API (UI_UX_GUIDELINES §Landing, DECISIONS D-023).
 */
export const img = (name: string) => ({
  src: `/images/landing/${name}-1600.webp`,
  srcSet: `/images/landing/${name}-800.webp 800w, /images/landing/${name}-1600.webp 1600w`,
});

export const nav = [
  { href: '#product', label: 'Product' },
  { href: '#how', label: 'How it works' },
  { href: '#features', label: 'Features' },
];

export const steps = [
  {
    title: 'Gather your group',
    body: 'Create a trip, set the dates and currency, and share one invite link. Everyone joins the same workspace.',
  },
  {
    title: 'Decide together',
    body: 'Suggest places, shortlist the favourites and vote. An organiser records the decision so nobody wonders what was agreed.',
  },
  {
    title: 'Plan and settle up',
    body: 'Build the day-by-day itinerary, track shared costs, and see exactly who owes whom when you get home.',
  },
];

// ── Illustrative sample trip ──
export const sampleTrip = {
  name: 'Dolomites',
  dates: '12 – 18 Sep',
  currency: 'EUR',
  members: [
    { initials: 'AN', name: 'Ana' },
    { initials: 'BK', name: 'Ben' },
    { initials: 'CW', name: 'Chen' },
    { initials: 'DM', name: 'Dara' },
    { initials: 'EL', name: 'Eli' },
  ],
};

export type Stop = {
  id: string;
  time: string;
  title: string;
  place: string;
  status: 'planned' | 'proposed';
  x: number;
  y: number;
};
export const days: { label: string; date: string; stops: Stop[] }[] = [
  {
    label: 'Day 1',
    date: 'Fri 12',
    stops: [
      {
        id: 'd1a',
        time: '14:00',
        title: 'Check in',
        place: 'Ortisei',
        status: 'planned',
        x: 22,
        y: 62,
      },
      {
        id: 'd1b',
        time: '16:30',
        title: 'Cable car to Seceda',
        place: 'Seceda',
        status: 'planned',
        x: 34,
        y: 38,
      },
      {
        id: 'd1c',
        time: '19:30',
        title: 'Dinner in town',
        place: 'Ortisei',
        status: 'proposed',
        x: 24,
        y: 66,
      },
    ],
  },
  {
    label: 'Day 2',
    date: 'Sat 13',
    stops: [
      {
        id: 'd2a',
        time: '08:00',
        title: 'Alpe di Siusi loop',
        place: 'Alpe di Siusi',
        status: 'planned',
        x: 30,
        y: 78,
      },
      {
        id: 'd2b',
        time: '13:00',
        title: 'Lunch at the rifugio',
        place: 'Compatsch',
        status: 'planned',
        x: 40,
        y: 82,
      },
      {
        id: 'd2c',
        time: '17:00',
        title: 'Drive to Cortina',
        place: "Cortina d'Ampezzo",
        status: 'planned',
        x: 74,
        y: 52,
      },
    ],
  },
  {
    label: 'Day 3',
    date: 'Sun 14',
    stops: [
      {
        id: 'd3a',
        time: '07:30',
        title: 'Sunrise at Lago di Braies',
        place: 'Lago di Braies',
        status: 'planned',
        x: 70,
        y: 18,
      },
      {
        id: 'd3b',
        time: '11:00',
        title: 'Tre Cime circuit',
        place: 'Tre Cime di Lavaredo',
        status: 'proposed',
        x: 82,
        y: 34,
      },
    ],
  },
];

export const poll = {
  question: 'Where do we stay on nights 3–5?',
  options: [
    { id: 'p1', label: 'Chalet near Cortina', votes: 2 },
    { id: 'p2', label: 'Hotel in Ortisei', votes: 1 },
    { id: 'p3', label: 'Mountain hut, Tre Cime', votes: 1 },
  ],
};

/** Minor units (EUR cents), like the real app. */
export const budget = {
  totalMinor: 450_000,
  categories: [
    { label: 'Stay', plannedMinor: 180_000 },
    { label: 'Transport', plannedMinor: 62_000 },
    { label: 'Food', plannedMinor: 95_000 },
    { label: 'Activities', plannedMinor: 48_000 },
  ],
  transfers: [
    { from: 'Ben', to: 'Ana', amountMinor: 8_450 },
    { from: 'Eli', to: 'Chen', amountMinor: 3_120 },
  ],
};

export const formatMoney = (minor: number, currency = sampleTrip.currency) =>
  new Intl.NumberFormat(undefined, {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(minor / 100);

export type Feature = {
  id: string;
  eyebrow: string;
  title: string;
  body: string;
  points: string[];
  image: string;
  alt: string;
};

export const features: Feature[] = [
  {
    id: 'itinerary',
    eyebrow: 'Collaborative itinerary',
    title: 'One plan everyone can shape',
    body: 'Lay out each day as a timeline. Anyone can propose a stop; edits are tracked, and if two people change the same item you choose whose version to keep.',
    points: [
      'Drag to reorder, or move with the keyboard',
      'Proposed items stay visibly separate',
      'Every change is in the trip history',
    ],
    image: 'city-venice',
    alt: 'Gondolas on the Grand Canal by the Rialto Bridge in Venice',
  },
  {
    id: 'voting',
    eyebrow: 'Group voting',
    title: 'Settle debates without the group chat',
    body: 'Turn a shortlist into a poll with a deadline. Votes can change until it closes, and the organiser records the decision — a vote is never mistaken for a booking.',
    points: [
      'One vote per person',
      'Hide results until the poll closes',
      'Ties go to a human, not a coin flip',
    ],
    image: 'road-trip',
    alt: 'A yellow camper van on a desert road between red rock formations',
  },
  {
    id: 'money',
    eyebrow: 'Shared budgets and expenses',
    title: 'Know where the money went',
    body: 'Set a budget, log what you spend, and split it equally, by exact amounts, percentages or shares. Balances are worked out to the cent, with the fewest transfers to settle up.',
    points: [
      'Planned spend vs. budget at a glance',
      'Payers confirm settlements',
      'Nothing is ever silently deleted',
    ],
    image: 'planning-map',
    alt: 'A paper map with a camera, notebook and backpack laid out for trip planning',
  },
  {
    id: 'map',
    eyebrow: 'Interactive destination map',
    title: 'See the trip, not just the list',
    body: 'Every suggested place and itinerary stop appears on the map, coloured by day. Select a pin to find it in the plan, and the other way round.',
    points: [
      'Filter by day or category',
      'Travel times only when a routing service provides them',
      'Built for phones, too',
    ],
    image: 'lake-mountains',
    alt: 'A rowing boat on a turquoise alpine lake surrounded by mountains',
  },
  {
    id: 'final',
    eyebrow: 'Final itinerary',
    title: 'A clean plan to take with you',
    body: 'When the decisions are made, Rendezvous turns them into a day-by-day itinerary with times, places and estimated costs — ready to share with the group or print.',
    points: [
      'Only confirmed and planned items',
      'Unconfirmed items listed separately',
      'Print-ready A4 layout',
    ],
    image: 'coast-beach',
    alt: 'Gentle waves on a sandy beach at sunset',
  },
];
