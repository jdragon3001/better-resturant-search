// ─────────────────────────────────────────────────────────────
//  Deterministic demo dataset.
//
//  Fully synthetic data (our own, not scraped from Google), built so
//  the app is genuinely useful with zero configuration. Reviews are
//  composed from cuisine-specific dish/vibe fragments so that review
//  search ("carbonara", "birria", "quiet", "good for groups") really
//  works. Everything is seeded, so builds are reproducible.
// ─────────────────────────────────────────────────────────────

import type {
  Aspect,
  AspectRatings,
  LatLng,
  PriceLevel,
  Restaurant,
  Review,
} from "../types";

/** Demo search origin: Union Square, San Francisco. */
export const DEMO_ORIGIN: LatLng = { lat: 37.7879, lng: -122.4074 };

// ── Seeded PRNG (mulberry32) so data is reproducible ─────────
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Offset an origin by a distance (meters) along a bearing (degrees). */
function offset(origin: LatLng, meters: number, bearingDeg: number): LatLng {
  const b = (bearingDeg * Math.PI) / 180;
  const dLat = (meters * Math.cos(b)) / 111_320;
  const dLng =
    (meters * Math.sin(b)) / (111_320 * Math.cos((origin.lat * Math.PI) / 180));
  return { lat: origin.lat + dLat, lng: origin.lng + dLng };
}

interface CuisineContent {
  dishes: string[];
  positives: string[];
}

const CONTENT: Record<string, CuisineContent> = {
  italian: {
    dishes: ["carbonara", "cacio e pepe", "margherita pizza", "wild mushroom risotto", "handmade gnocchi", "tiramisu"],
    positives: ["the pasta is clearly made in-house", "sauce had real depth", "portions were generous"],
  },
  mexican: {
    dishes: ["birria tacos", "al pastor", "carnitas burrito", "fresh guacamole", "elote", "horchata"],
    positives: ["the salsa bar is fantastic", "tortillas are made to order", "everything tasted fresh"],
  },
  thai: {
    dishes: ["pad thai", "khao soi", "green curry", "tom yum soup", "papaya salad", "mango sticky rice"],
    positives: ["heat level was spot on", "curries were rich and balanced", "herbs tasted just-picked"],
  },
  japanese: {
    dishes: ["tonkotsu ramen", "chirashi bowl", "spicy tuna roll", "chicken karaage", "uni nigiri", "omakase"],
    positives: ["fish was pristine", "broth simmered for hours you can tell", "impeccable knife work"],
  },
  chinese: {
    dishes: ["soup dumplings", "dan dan noodles", "mapo tofu", "peking duck", "kung pao chicken", "scallion pancakes"],
    positives: ["the xiao long bao are the real deal", "wok hei on the noodles", "dumpling skins were delicate"],
  },
  indian: {
    dishes: ["butter chicken", "lamb biryani", "garlic naan", "chana masala", "tandoori prawns", "gulab jamun"],
    positives: ["spices were layered, not just hot", "the naan comes out blistered and hot", "generous with the sauces"],
  },
  american: {
    dishes: ["smash burger", "buttermilk fried chicken", "truffle fries", "dry-aged ribeye", "buffalo wings", "milkshake"],
    positives: ["cooked a perfect medium-rare", "buns were toasted and buttery", "everything is scratch-made"],
  },
  bbq: {
    dishes: ["brisket", "pulled pork", "smoked ribs", "burnt ends", "mac and cheese", "cornbread"],
    positives: ["smoke ring was gorgeous", "brisket bark was perfect", "you can taste the 14-hour smoke"],
  },
  seafood: {
    dishes: ["oysters", "cioppino", "lobster roll", "grilled branzino", "clam chowder", "crab cakes"],
    positives: ["oysters were briny and fresh", "fish was line-caught and delicate", "chowder was rich without being gluey"],
  },
  vietnamese: {
    dishes: ["pho", "banh mi", "vermicelli bowl", "fresh spring rolls", "lemongrass chicken", "vietnamese coffee"],
    positives: ["broth was deeply aromatic", "the baguette was crackly and fresh", "herbs were plentiful"],
  },
  mediterranean: {
    dishes: ["lamb shawarma", "falafel plate", "hummus", "chicken kebab", "baba ganoush", "baklava"],
    positives: ["falafel was crisp outside and fluffy inside", "the garlic sauce is addictive", "everything felt fresh and bright"],
  },
  breakfast: {
    dishes: ["buttermilk pancakes", "shakshuka", "avocado toast", "eggs benedict", "breakfast burrito", "cold brew"],
    positives: ["best brunch in the neighborhood", "coffee program is serious", "eggs were perfectly soft"],
  },
};

const VIBES: Record<string, string> = {
  cozy: "The room is small and cozy — great for a quiet date.",
  lively: "It gets loud and lively on weekends, fun energy.",
  groups: "Big tables, easy for groups and family dinners.",
  quiet: "Calm and quiet, you can actually hear each other.",
  romantic: "Dim lighting, romantic little spot.",
  casual: "Super casual, quick, no fuss.",
  upscale: "Upscale room, worth it for a special occasion.",
};

const AUTHORS = [
  "Jordan M.", "Priya S.", "Marco L.", "Aisha K.", "Devin R.", "Sofia G.",
  "Ken T.", "Lena W.", "Omar B.", "Chloe D.", "Raj P.", "Nina F.",
  "Theo H.", "Grace Y.", "Sam O.", "Bianca V.", "Leo C.", "Maya J.",
];

const REL_TIMES = ["2 weeks ago", "a month ago", "3 months ago", "5 months ago", "8 months ago", "a year ago"];

function pick<T>(arr: T[], rnd: () => number): T {
  return arr[Math.floor(rnd() * arr.length)];
}

function composeReviews(
  cuisine: string,
  avgRating: number,
  vibe: string,
  count: number,
  rnd: () => number,
): Review[] {
  const content = CONTENT[cuisine] ?? CONTENT.american;
  const reviews: Review[] = [];
  const usedAuthors = new Set<string>();

  for (let i = 0; i < count; i++) {
    // Individual review rating jitters around the average.
    const jitter = (rnd() - 0.45) * 1.6;
    const rating = Math.max(1, Math.min(5, Math.round(avgRating + jitter)));

    const dishA = pick(content.dishes, rnd);
    let dishB = pick(content.dishes, rnd);
    if (dishB === dishA) dishB = pick(content.dishes, rnd);
    const positive = pick(content.positives, rnd);
    const vibeSentence = VIBES[vibe] ?? "";

    let text: string;
    if (rating >= 4) {
      text = `The ${dishA} was excellent and the ${dishB} did not disappoint — ${positive}. ${vibeSentence} Would come back.`;
    } else if (rating === 3) {
      text = `The ${dishA} was solid but the ${dishB} was just okay. ${vibeSentence} Service was a little slow at peak.`;
    } else {
      text = `Wanted to love it. The ${dishA} was underwhelming and it was overpriced for what you get. ${vibeSentence}`;
    }

    let author = pick(AUTHORS, rnd);
    let guard = 0;
    while (usedAuthors.has(author) && guard++ < 5) author = pick(AUTHORS, rnd);
    usedAuthors.add(author);

    reviews.push({
      author,
      rating,
      text,
      relativeTime: pick(REL_TIMES, rnd),
      publishedAt: null,
      language: "en",
    });
  }
  return reviews;
}

interface Seed {
  name: string;
  cuisines: string[];
  price: PriceLevel;
  rating: number;
  ratingCount: number;
  /** meters from origin */
  distance: number;
  /** degrees */
  bearing: number;
  vibe: keyof typeof VIBES;
  openNow: boolean;
  reviewCount: number;
  /** short editorial note surfaced in the UI */
  note?: string;
  /** Absolute overrides for specific aspect ratings (1–5). */
  aspects?: Partial<Record<Aspect, number>>;
}

const VIBE_ATMOSPHERE: Record<string, number> = {
  upscale: 0.45,
  romantic: 0.4,
  cozy: 0.3,
  quiet: 0.15,
  lively: 0.2,
  groups: 0.05,
  casual: -0.2,
};

/** Build per-aspect ratings around the overall rating, with variety. */
function computeAspects(s: Seed, rnd: () => number): AspectRatings {
  const jitter = () => (rnd() - 0.5) * 0.3; // ±0.15
  const clampR = (n: number) =>
    Math.round(Math.max(1, Math.min(5, n)) * 10) / 10;

  const base = s.rating;
  const food = clampR(s.aspects?.food ?? base + 0.1 + jitter());
  const service = clampR(s.aspects?.service ?? base - 0.15 + jitter());
  const atmosphere = clampR(
    s.aspects?.atmosphere ??
      base + (VIBE_ATMOSPHERE[s.vibe] ?? 0) - 0.1 + jitter(),
  );
  // Cheaper places feel like better value; each price tier shifts it.
  const value = clampR(
    s.aspects?.value ?? base + (2 - s.price) * 0.4 + jitter(),
  );

  const mentions = s.ratingCount; // demo aspects are as trusted as the place
  return {
    food: { rating: food, mentions },
    service: { rating: service, mentions },
    atmosphere: { rating: atmosphere, mentions },
    value: { rating: value, mentions },
  };
}

// Curated so the classic complaints are demonstrable:
//  • "Golden Fork Diner" — a very close national-chain-feel spot with a
//    mediocre 3.9 that Google would push up. We rank it low.
//  • "Nonna's Table" — a 5.0 with only 18 reviews right nearby; trust-
//    adjustment stops it from beating established gems.
//  • "Hidden Lantern" — a 4.8 from 900+ reviews ~1.9 mi away: exactly the
//    "why did I never see this?" place the user described.
const SEEDS: Seed[] = [
  { name: "Nonna's Table", cuisines: ["italian"], price: 3, rating: 5.0, ratingCount: 18, distance: 260, bearing: 20, vibe: "cozy", openNow: true, reviewCount: 5, note: "Brand-new — only 18 reviews so far" },
  { name: "Golden Fork Diner", cuisines: ["american", "breakfast"], price: 2, rating: 3.9, ratingCount: 2400, distance: 180, bearing: 220, vibe: "casual", openNow: true, reviewCount: 5, note: "Popular chain — high traffic, middling food", aspects: { food: 3.5, service: 4.0, atmosphere: 3.5 } },
  { name: "Hidden Lantern", cuisines: ["thai"], price: 2, rating: 4.8, ratingCount: 940, distance: 3050, bearing: 300, vibe: "cozy", openNow: true, reviewCount: 6, note: "Beloved local gem, rarely surfaces in map search" },
  { name: "Trattoria Vino", cuisines: ["italian"], price: 3, rating: 4.6, ratingCount: 5200, distance: 1400, bearing: 110, vibe: "romantic", openNow: true, reviewCount: 6 },
  { name: "El Farolito Rojo", cuisines: ["mexican"], price: 1, rating: 4.7, ratingCount: 3100, distance: 1650, bearing: 200, vibe: "casual", openNow: true, reviewCount: 6 },
  { name: "Taqueria La Cima", cuisines: ["mexican"], price: 1, rating: 4.9, ratingCount: 210, distance: 900, bearing: 160, vibe: "casual", openNow: false, reviewCount: 5, note: "Cash only, closes early" },
  { name: "Sakura Ramen-ya", cuisines: ["japanese", "ramen"], price: 2, rating: 4.5, ratingCount: 1800, distance: 520, bearing: 45, vibe: "lively", openNow: true, reviewCount: 6 },
  { name: "Omakase Kaze", cuisines: ["japanese", "sushi"], price: 4, rating: 4.9, ratingCount: 620, distance: 1100, bearing: 75, vibe: "upscale", openNow: true, reviewCount: 5, note: "Tasting menu only, reservations essential", aspects: { food: 4.95, service: 4.75, atmosphere: 4.85 } },
  { name: "Dragon Pearl", cuisines: ["chinese"], price: 2, rating: 4.4, ratingCount: 2700, distance: 780, bearing: 350, vibe: "groups", openNow: true, reviewCount: 6 },
  { name: "Spice Route", cuisines: ["indian"], price: 2, rating: 4.6, ratingCount: 1500, distance: 1350, bearing: 15, vibe: "groups", openNow: true, reviewCount: 6 },
  { name: "The Smoke Pit", cuisines: ["bbq", "american"], price: 2, rating: 4.7, ratingCount: 2100, distance: 2400, bearing: 250, vibe: "casual", openNow: true, reviewCount: 6 },
  { name: "Prime & Ember", cuisines: ["american", "steak"], price: 4, rating: 4.5, ratingCount: 1900, distance: 700, bearing: 130, vibe: "upscale", openNow: true, reviewCount: 5 },
  { name: "Blue Wave Oyster Co.", cuisines: ["seafood"], price: 3, rating: 4.6, ratingCount: 1600, distance: 1750, bearing: 285, vibe: "lively", openNow: true, reviewCount: 6 },
  { name: "Pho Saigon Star", cuisines: ["vietnamese"], price: 1, rating: 4.5, ratingCount: 2200, distance: 2100, bearing: 190, vibe: "casual", openNow: true, reviewCount: 6 },
  { name: "Olive & Cedar", cuisines: ["mediterranean"], price: 2, rating: 4.7, ratingCount: 880, distance: 1200, bearing: 60, vibe: "cozy", openNow: true, reviewCount: 5 },
  { name: "The Corner Slice", cuisines: ["italian", "pizza"], price: 1, rating: 4.3, ratingCount: 3400, distance: 400, bearing: 340, vibe: "casual", openNow: true, reviewCount: 6 },
  { name: "Bangkok Orchid", cuisines: ["thai"], price: 2, rating: 4.4, ratingCount: 1250, distance: 950, bearing: 280, vibe: "quiet", openNow: true, reviewCount: 5 },
  { name: "Casa Verde Cantina", cuisines: ["mexican"], price: 2, rating: 4.2, ratingCount: 4100, distance: 600, bearing: 240, vibe: "lively", openNow: true, reviewCount: 6, note: "Great food, but service lags when packed", aspects: { food: 4.5, service: 3.5, atmosphere: 4.4 } },
  { name: "Little Tokyo Izakaya", cuisines: ["japanese"], price: 3, rating: 4.6, ratingCount: 760, distance: 1500, bearing: 90, vibe: "lively", openNow: false, reviewCount: 5 },
  { name: "Golden Bowl Noodle House", cuisines: ["chinese"], price: 1, rating: 4.5, ratingCount: 1950, distance: 1900, bearing: 20, vibe: "casual", openNow: true, reviewCount: 6 },
  { name: "Tandoor Nights", cuisines: ["indian"], price: 3, rating: 4.8, ratingCount: 430, distance: 2600, bearing: 40, vibe: "romantic", openNow: true, reviewCount: 5, note: "Underrated — worth the trip" },
  { name: "Harbor & Hook", cuisines: ["seafood"], price: 3, rating: 4.4, ratingCount: 2900, distance: 2200, bearing: 310, vibe: "groups", openNow: true, reviewCount: 6 },
  { name: "The Daily Yolk", cuisines: ["breakfast", "american"], price: 2, rating: 4.6, ratingCount: 3300, distance: 350, bearing: 70, vibe: "casual", openNow: false, reviewCount: 6, note: "Weekend brunch lines are long" },
  { name: "Fog City Burgers", cuisines: ["american", "burger"], price: 1, rating: 4.1, ratingCount: 5600, distance: 300, bearing: 150, vibe: "casual", openNow: true, reviewCount: 6, note: "Cheap and cheerful — great value", aspects: { food: 4.2, service: 3.8, atmosphere: 3.4 } },
  { name: "Saffron & Sage", cuisines: ["mediterranean"], price: 3, rating: 4.9, ratingCount: 340, distance: 2800, bearing: 130, vibe: "romantic", openNow: true, reviewCount: 5, note: "Hidden gem, tiny room" },
  { name: "Pinegrove Pizza Co.", cuisines: ["italian", "pizza"], price: 2, rating: 4.7, ratingCount: 1100, distance: 1600, bearing: 330, vibe: "casual", openNow: true, reviewCount: 6 },
  { name: "Seoul Fire BBQ", cuisines: ["korean", "bbq"], price: 3, rating: 4.6, ratingCount: 1450, distance: 1250, bearing: 210, vibe: "groups", openNow: true, reviewCount: 6 },
  { name: "The Green Fork", cuisines: ["vegetarian", "vegan"], price: 2, rating: 4.5, ratingCount: 690, distance: 800, bearing: 100, vibe: "quiet", openNow: true, reviewCount: 5 },
  { name: "Nick's Corner Deli", cuisines: ["american"], price: 1, rating: 3.7, ratingCount: 5, distance: 120, bearing: 10, vibe: "casual", openNow: true, reviewCount: 3, note: "Too few reviews to trust the rating" },
  { name: "Marisco Bay", cuisines: ["mexican", "seafood"], price: 2, rating: 4.7, ratingCount: 1050, distance: 2000, bearing: 175, vibe: "lively", openNow: true, reviewCount: 6 },
  { name: "Café Lumière", cuisines: ["breakfast", "coffee"], price: 2, rating: 4.4, ratingCount: 2600, distance: 500, bearing: 15, vibe: "cozy", openNow: true, reviewCount: 5 },
  { name: "Ashford Chophouse", cuisines: ["american", "steak"], price: 4, rating: 4.3, ratingCount: 980, distance: 4200, bearing: 95, vibe: "upscale", openNow: true, reviewCount: 5, note: "Farther out, classic steakhouse" },
];

function buildRestaurants(): Restaurant[] {
  return SEEDS.map((s, i) => {
    const rnd = mulberry32(1000 + i * 97);
    const primary = s.cuisines[0];
    const location = offset(DEMO_ORIGIN, s.distance, s.bearing);
    const slug = s.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
    return {
      id: `demo-${slug}`,
      name: s.name,
      location,
      address: fakeAddress(s.distance, s.bearing, rnd),
      rating: s.rating,
      ratingCount: s.ratingCount,
      priceLevel: s.price,
      cuisines: s.cuisines.map((c) => c.toLowerCase()),
      aspects: computeAspects(s, rnd),
      openNow: s.openNow,
      phone: fakePhone(rnd),
      website: `https://example.com/${slug}`,
      googleMapsUri: undefined,
      reviews: composeReviews(primary, s.rating, s.vibe, s.reviewCount, rnd),
      reviewsAreComplete: true, // synthetic set is "complete" by definition
      description: s.note,
    } satisfies Restaurant;
  });
}

const STREETS = ["Market St", "Mission St", "Valencia St", "Hayes St", "Polk St", "Grant Ave", "Fillmore St", "Geary Blvd", "Clement St", "Union St"];

function fakeAddress(distance: number, bearing: number, rnd: () => number): string {
  const num = 100 + Math.floor(rnd() * 2400);
  const street = STREETS[Math.floor((bearing / 360) * STREETS.length) % STREETS.length];
  return `${num} ${street}, San Francisco, CA`;
}

function fakePhone(rnd: () => number): string {
  const n = () => Math.floor(rnd() * 10);
  return `(415) ${n()}${n()}${n()}-${n()}${n()}${n()}${n()}`;
}

/** Frozen, reproducible demo dataset. */
export const DEMO_RESTAURANTS: Restaurant[] = buildRestaurants();
