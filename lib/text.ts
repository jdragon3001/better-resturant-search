// ─────────────────────────────────────────────────────────────
//  Lightweight text matching for restaurant + review search.
//
//  This is "semantic-lite": tokenization + a hand-built synonym /
//  concept map, no external model or network needed. It runs the
//  same in demo mode and live mode, so review search works offline.
// ─────────────────────────────────────────────────────────────

/** Words that carry no search signal. */
const STOPWORDS = new Set([
  "the", "a", "an", "and", "or", "of", "for", "to", "in", "on", "at",
  "is", "are", "was", "were", "be", "with", "near", "me", "my", "i",
  "best", "good", "great", "place", "food", "restaurant", "restaurants",
  "some", "any", "that", "this", "it", "get", "got", "really", "very",
]);

/**
 * Concept map: a search term expands to related terms so that, e.g.,
 * searching "pasta" also surfaces reviews mentioning "carbonara" and
 * places tagged "italian". Keys and values are all lowercase stems.
 */
const CONCEPTS: Record<string, string[]> = {
  // cuisines ↔ dishes
  italian: ["pasta", "pizza", "carbonara", "risotto", "lasagna", "gnocchi", "tiramisu"],
  pasta: ["italian", "carbonara", "spaghetti", "fettuccine", "penne", "ravioli"],
  pizza: ["italian", "pizzeria", "margherita", "pepperoni", "neapolitan", "slice"],
  mexican: ["taco", "tacos", "burrito", "quesadilla", "salsa", "guacamole", "enchilada", "birria"],
  taco: ["mexican", "tacos", "taqueria", "burrito", "carnitas", "al pastor"],
  thai: ["curry", "padthai", "noodle", "noodles", "tomyum", "satay", "asian"],
  chinese: ["dumpling", "dumplings", "noodle", "noodles", "dimsum", "szechuan", "asian", "wonton"],
  japanese: ["sushi", "ramen", "sashimi", "tempura", "udon", "izakaya", "asian", "nigiri"],
  sushi: ["japanese", "sashimi", "nigiri", "roll", "omakase"],
  ramen: ["japanese", "noodle", "noodles", "broth", "tonkotsu"],
  indian: ["curry", "tikka", "masala", "naan", "biryani", "tandoori", "vindaloo"],
  korean: ["bbq", "kimchi", "bulgogi", "bibimbap", "asian", "gochujang"],
  vietnamese: ["pho", "banhmi", "noodle", "noodles", "asian", "vermicelli"],
  mediterranean: ["hummus", "falafel", "kebab", "shawarma", "gyro", "greek"],
  greek: ["gyro", "souvlaki", "feta", "mediterranean", "tzatziki"],
  american: ["burger", "burgers", "bbq", "wings", "fries", "steak", "diner"],
  burger: ["american", "burgers", "cheeseburger", "fries", "smash"],
  bbq: ["barbecue", "brisket", "ribs", "smoked", "pulledpork", "american"],
  seafood: ["oyster", "oysters", "lobster", "crab", "shrimp", "fish", "clam"],
  vegan: ["vegetarian", "plantbased", "tofu", "vegetables"],
  vegetarian: ["vegan", "veggie", "plantbased", "tofu"],
  breakfast: ["brunch", "pancake", "pancakes", "eggs", "omelette", "coffee"],
  brunch: ["breakfast", "mimosa", "pancakes", "eggs", "bloody"],
  dessert: ["icecream", "cake", "pastry", "bakery", "gelato", "sweet"],
  coffee: ["cafe", "espresso", "latte", "cappuccino", "pastry"],
  // vibes
  cozy: ["intimate", "warm", "charming", "quaint"],
  romantic: ["intimate", "date", "candlelit", "cozy"],
  cheap: ["affordable", "value", "inexpensive", "budget"],
  fancy: ["upscale", "fine", "elegant", "highend"],
  quiet: ["calm", "peaceful", "relaxed"],
  lively: ["busy", "loud", "bustling", "energetic"],
  groups: ["group", "large", "party", "family"],
};

/** Break a string into lowercase alphanumeric stems, dropping stopwords. */
export function tokenize(input: string): string[] {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .map(stem)
    .filter((t) => t.length > 1 && !STOPWORDS.has(t));
}

/**
 * Like tokenize but keeps stopwords. Aspect detection needs words such as
 * "food" that the search stopword list deliberately drops.
 */
export function tokenizeRaw(input: string): string[] {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .map(stem)
    .filter((t) => t.length > 1);
}

/** Naive suffix stemmer — enough to unify plurals/tenses for matching. */
export function stem(word: string): string {
  let w = word;
  // berries → berry
  if (w.length > 4 && w.endsWith("ies")) return w.slice(0, -3) + "y";
  // running → run (guard against "spring" etc. by length)
  if (w.length > 5 && w.endsWith("ing")) w = w.slice(0, -3);
  // dishes/boxes/buses → dish/box/bus  (only "es" after a sibilant)
  else if (w.length > 4 && /(?:ss|x|z|ch|sh)es$/.test(w)) w = w.slice(0, -2);
  // noodles → noodle, tacos → taco  (plain plural, but not "ss")
  else if (w.length > 3 && w.endsWith("s") && !w.endsWith("ss")) {
    w = w.slice(0, -1);
  }
  return w;
}

/**
 * Expand a set of query tokens with related concept terms. The
 * original tokens keep full weight (1.0); expanded terms are weaker
 * (0.5) so a direct hit always beats a related one.
 */
export function expandQuery(tokens: string[]): Map<string, number> {
  const weights = new Map<string, number>();
  for (const t of tokens) {
    weights.set(t, Math.max(weights.get(t) ?? 0, 1));
    const related = CONCEPTS[t];
    if (related) {
      for (const r of related) {
        const rs = stem(r);
        weights.set(rs, Math.max(weights.get(rs) ?? 0, 0.5));
      }
    }
  }
  return weights;
}

/**
 * Someone typing "edamam" is part-way through "edamame", so a query term
 * also matches any longer word that starts with it. Guarded two ways:
 * the term must be at least this long, so "a" doesn't match everything…
 */
const MIN_PREFIX_LEN = 3;
/** …and a prefix hit scores below an exact one, so "roll" still beats "rolled". */
const PREFIX_PENALTY = 0.6;

/**
 * Weight of one word of text against the expanded query — exact match
 * first, then longest prefix. Returns null when nothing matches.
 */
export function termWeightFor(
  token: string,
  expanded: Map<string, number>,
): { term: string; weight: number } | null {
  const exact = expanded.get(token);
  if (exact !== undefined) return { term: token, weight: exact };

  let best: { term: string; weight: number } | null = null;
  for (const [term, weight] of expanded) {
    if (
      term.length >= MIN_PREFIX_LEN &&
      token.length > term.length &&
      token.startsWith(term)
    ) {
      const scored = weight * PREFIX_PENALTY;
      // Longer prefix = more specific, so prefer it on ties.
      if (!best || scored > best.weight || term.length > best.term.length) {
        best = { term, weight: scored };
      }
    }
  }
  return best;
}

export interface TextField {
  text: string;
  /** Multiplier for hits in this field (name > cuisine > review). */
  weight: number;
}

export interface MatchResult {
  /** Total relevance score across all fields (0 = no match). */
  score: number;
  /** Distinct query concepts that matched anywhere. */
  matchedTerms: string[];
}

/**
 * Score a bag of weighted fields against an expanded query.
 * Term frequency is dampened with sqrt so one keyword-stuffed field
 * can't dominate.
 */
export function matchFields(
  fields: TextField[],
  expanded: Map<string, number>,
): MatchResult {
  let score = 0;
  const matched = new Set<string>();

  for (const field of fields) {
    if (!field.text) continue;
    const counts = new Map<string, number>();
    for (const tok of tokenize(field.text)) {
      counts.set(tok, (counts.get(tok) ?? 0) + 1);
    }
    // Walk the text's words, not the query's, so a word can match a
    // query term by prefix as well as exactly.
    for (const [tok, c] of counts) {
      const hit = termWeightFor(tok, expanded);
      if (hit) {
        score += hit.weight * field.weight * Math.sqrt(c);
        matched.add(hit.term);
      }
    }
  }
  return { score, matchedTerms: [...matched] };
}

/**
 * Find the best-matching snippet of a review for a query, with the
 * matched words wrapped in «» markers for the UI to highlight.
 * Returns null if nothing matches.
 */
export function highlightSnippet(
  text: string,
  expanded: Map<string, number>,
  radius = 90,
): string | null {
  if (!text) return null;
  const words = text.split(/(\s+)/); // keep whitespace tokens
  let bestIdx = -1;
  for (let i = 0; i < words.length; i++) {
    const s = stem(words[i].toLowerCase().replace(/[^a-z0-9]/g, ""));
    if (s && termWeightFor(s, expanded)) {
      bestIdx = i;
      break;
    }
  }
  if (bestIdx === -1) return null;

  // Build a window of characters around the first match.
  const charIdx = words.slice(0, bestIdx).join("").length;
  const start = Math.max(0, charIdx - radius);
  const end = Math.min(text.length, charIdx + radius);
  let snippet = text.slice(start, end).trim();
  if (start > 0) snippet = "…" + snippet;
  if (end < text.length) snippet = snippet + "…";

  // Wrap matched words.
  return snippet.replace(/[A-Za-z0-9']+/g, (w) => {
    const s = stem(w.toLowerCase());
    return termWeightFor(s, expanded) ? `«${w}»` : w;
  });
}

/** Wrap every matched word in the full text with «» markers. */
export function highlightAll(
  text: string,
  expanded: Map<string, number>,
): string {
  if (!text) return text;
  return text.replace(/[A-Za-z0-9']+/g, (w) => {
    const s = stem(w.toLowerCase());
    return termWeightFor(s, expanded) ? `«${w}»` : w;
  });
}

/** Does this text match any expanded query term? */
export function textMatches(
  text: string,
  expanded: Map<string, number>,
): boolean {
  for (const tok of tokenize(text)) {
    if (termWeightFor(tok, expanded)) return true;
  }
  return false;
}

/**
 * One expansion group per word the user typed, so the words can be
 * required independently instead of being flattened into one bag of
 * terms where any single hit counts.
 */
export function queryTermGroups(query: string): Map<string, number>[] {
  return tokenize(query).map((t) => expandQuery([t]));
}

/**
 * Does this text match EVERY word the user typed?
 *
 * Ranking can afford to treat a query as "any of these, scored" — a
 * yes/no filter cannot. Someone searching "fried rice" wants the dish,
 * and matching either word alone buries it under every review that
 * merely mentions rice. Each word may still be satisfied by one of its
 * concept synonyms, so this tightens the filter without making it
 * literal-minded.
 */
export function textMatchesAll(
  text: string,
  groups: Map<string, number>[],
): boolean {
  if (groups.length === 0) return true;
  const words = tokenize(text);
  if (words.length === 0) return false;
  return groups.every((g) => words.some((w) => termWeightFor(w, g)));
}

// ── Aspect derivation ────────────────────────────────────────
//
// Google's API has no per-aspect (food/service/atmosphere/value)
// ratings, so when we only have review text we infer them: a review
// that talks about "service" contributes its star rating to the
// service aspect, and so on. Sparse aspects get shrunk toward the mean
// later, in ranking.

import type { AspectRatings, Review } from "./types";

const ASPECT_LEXICON: Record<string, string[]> = {
  food: [
    "food", "dish", "taste", "tasty", "flavor", "flavour", "delicious",
    "meal", "menu", "cooked", "portion", "fresh", "ingredient", "entree",
    "appetizer", "dessert", "bland", "overcooked", "undercooked", "seasoned",
    "flavorful", "hearty", "authentic",
  ],
  service: [
    "service", "staff", "waiter", "waitress", "server", "host", "hostess",
    "friendly", "rude", "attentive", "slow", "waited", "manager", "prompt",
    "accommodating", "welcoming", "unfriendly", "helpful",
  ],
  atmosphere: [
    "atmosphere", "ambiance", "ambience", "vibe", "decor", "music", "loud",
    "quiet", "cozy", "romantic", "lighting", "seating", "patio", "noisy",
    "intimate", "charming", "crowded", "lively", "relaxed",
  ],
  value: [
    "price", "priced", "expensive", "cheap", "worth", "overpriced", "value",
    "pricey", "affordable", "deal", "bargain", "cost",
  ],
};

/** Pre-stemmed lexicon sets for fast lookup. */
const ASPECT_SETS: Record<string, Set<string>> = Object.fromEntries(
  Object.entries(ASPECT_LEXICON).map(([k, words]) => [
    k,
    new Set(words.map(stem)),
  ]),
);

/**
 * Derive per-aspect ratings from a set of reviews. Each review's star
 * rating is attributed to whichever aspects it discusses, weighted by how
 * much it discusses them (capped so one review can't dominate).
 */
export function deriveAspects(reviews: Review[]): AspectRatings {
  const acc: Record<
    string,
    { weightedSum: number; weight: number; reviews: number }
  > = {
    food: { weightedSum: 0, weight: 0, reviews: 0 },
    service: { weightedSum: 0, weight: 0, reviews: 0 },
    atmosphere: { weightedSum: 0, weight: 0, reviews: 0 },
    value: { weightedSum: 0, weight: 0, reviews: 0 },
  };

  for (const rv of reviews) {
    if (!rv.text || !rv.rating) continue;
    const tokens = tokenizeRaw(rv.text);
    for (const aspect of Object.keys(ASPECT_SETS)) {
      const set = ASPECT_SETS[aspect];
      let hits = 0;
      for (const t of tokens) if (set.has(t)) hits++;
      if (hits > 0) {
        const w = Math.min(hits, 3); // cap influence of one review
        acc[aspect].weightedSum += rv.rating * w;
        acc[aspect].weight += w;
        acc[aspect].reviews += 1;
      }
    }
  }

  const out: AspectRatings = {};
  for (const [aspect, a] of Object.entries(acc)) {
    if (a.weight > 0) {
      out[aspect as keyof AspectRatings] = {
        rating: a.weightedSum / a.weight,
        mentions: a.reviews,
      };
    }
  }
  return out;
}
