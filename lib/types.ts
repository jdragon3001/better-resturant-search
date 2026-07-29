// ─────────────────────────────────────────────────────────────
//  Shared domain types
// ─────────────────────────────────────────────────────────────

export interface LatLng {
  lat: number;
  lng: number;
}

/** Price level, normalized to 1–4 ($ – $$$$). 0 = unknown. */
export type PriceLevel = 0 | 1 | 2 | 3 | 4;

/** Review criteria the user can rank/filter by. */
export type Aspect = "food" | "service" | "atmosphere" | "value";

export const ASPECTS: Aspect[] = ["food", "service", "atmosphere", "value"];

export interface AspectScore {
  /** 1–5 star rating for this aspect. */
  rating: number;
  /**
   * Confidence signal: how many reviews contributed to it (for derived
   * aspects) or a stand-in review count (for curated demo data). Used to
   * shrink sparse aspect ratings toward the mean.
   */
  mentions: number;
}

export type AspectRatings = Partial<Record<Aspect, AspectScore>>;

export interface Review {
  author: string;
  /** 1–5 stars for this individual review. */
  rating: number;
  /** Full review text (may be empty for rating-only reviews). */
  text: string;
  /** Human-friendly relative time, e.g. "2 months ago". */
  relativeTime: string;
  /** ISO timestamp when known, else null. */
  publishedAt: string | null;
  /** Optional language code, e.g. "en". */
  language?: string;
}

export interface Restaurant {
  id: string;
  name: string;
  location: LatLng;
  address: string;
  /** Raw average star rating from the source (1–5), or null if unrated. */
  rating: number | null;
  /** How many ratings back that average. */
  ratingCount: number;
  priceLevel: PriceLevel;
  /** Cuisine / category tags, lowercased, e.g. ["thai", "asian"]. */
  cuisines: string[];
  /** Per-aspect ratings (curated in demo, derived from reviews for Google). */
  aspects?: AspectRatings;
  /** True if we know it is open right now; null when unknown. */
  openNow: boolean | null;
  phone?: string;
  website?: string;
  googleMapsUri?: string;
  /** Optional short editorial note (e.g. "too few reviews to trust"). */
  description?: string;
  /** Up to N reviews the source made available (Google caps this at 5). */
  reviews: Review[];
  /** Whether the source exposed the full review set (almost never true for Google). */
  reviewsAreComplete: boolean;
}

// ── Ranking ──────────────────────────────────────────────────

export interface RankWeights {
  /** How much proximity matters (0–1). */
  distance: number;
  /** How much the trust-adjusted rating matters (0–1). */
  quality: number;
  /** How much the raw popularity (rating count) matters (0–1). */
  popularity: number;
}

export interface ScoreBreakdown {
  /** Trust-adjusted (Bayesian) overall rating on the 1–5 scale. */
  adjustedRating: number;
  /**
   * The rating that actually drove the quality component. Equals
   * adjustedRating when ranking by overall, or a trust-adjusted blend of
   * the selected aspects (e.g. food-only) otherwise.
   */
  qualityRating: number;
  /** Which aspects fed the quality score; empty = overall rating. */
  qualityBasis: Aspect[];
  /** Straight-line distance from the search origin, in meters. */
  distanceMeters: number;
  /** Each component's normalized 0–1 contribution before weighting. */
  components: {
    distance: number;
    quality: number;
    popularity: number;
  };
  /** Final blended score, 0–100. Higher is better. */
  total: number;
  /** Plain-English reasons this place ranks where it does. */
  reasons: string[];
}

export interface ReviewSnippet {
  author: string;
  rating: number;
  /** Snippet text with matched words wrapped in «». */
  snippet: string;
}

export interface QueryMatch {
  /** Text-relevance score for the query (0 = no query / no match). */
  score: number;
  /** Distinct concepts that matched (e.g. ["carbonara", "italian"]). */
  terms: string[];
  /** Where the match came from. */
  inName: boolean;
  inCuisine: boolean;
  /** Review snippets that matched the query, for display on the card. */
  reviewSnippets: ReviewSnippet[];
}

export interface RankedRestaurant {
  restaurant: Restaurant;
  score: ScoreBreakdown;
  /** Present only when the search had a text query. */
  match?: QueryMatch;
}

// ── Search request / response ────────────────────────────────

/**
 * Quality is a filter, not part of the ordering — you set a minimum
 * rating and review count, then choose whether the survivors come back
 * nearest-first or best-rated-first. There is deliberately no blended
 * "best overall" score.
 */
export type SortMode = "closest" | "top_rated";

export interface SearchFilters {
  /** e.g. "thai", "best food", "tacos" — free text, optional. */
  query?: string;
  origin: LatLng;
  /** Max straight-line radius in meters. */
  radiusMeters: number;
  minRating: number; // 0–5
  maxRating: number; // 0–5
  /** Allowed price levels; empty array = allow all. */
  priceLevels: PriceLevel[];
  /** Only include places open right now. */
  openNow: boolean;
  /** Require at least this many ratings (kills the "5.0 from 3 reviews" trap). */
  minRatingCount: number;
  /**
   * Aspects to base the quality score on (e.g. ["food"] = rank by food
   * only). Empty = use the overall rating.
   */
  aspects: Aspect[];
  sort: SortMode;
  weights: RankWeights;
}

export interface SearchResponse {
  source: "google" | "demo";
  origin: LatLng;
  count: number;
  results: RankedRestaurant[];
  /** Non-fatal notes for the UI (e.g. "showing demo data"). */
  notices: string[];
}
