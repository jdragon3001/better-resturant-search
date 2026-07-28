// ─────────────────────────────────────────────────────────────
//  Ranking engine
//
//  Design goals (straight from the complaints research):
//    • No paid placement, ever. Rank purely on merit.
//    • Transparent + tunable: the user controls the weights and we
//      show exactly why each place ranks where it does.
//    • Trust-adjusted ratings so "5.0 from 12 reviews" can't beat
//      "4.6 from 5,000 reviews".
//    • True straight-line distance, always shown.
// ─────────────────────────────────────────────────────────────

import type {
  Aspect,
  LatLng,
  RankWeights,
  RankedRestaurant,
  Restaurant,
  ScoreBreakdown,
  SearchFilters,
} from "./types";

const EARTH_RADIUS_M = 6_371_000;

/** Great-circle distance between two points, in meters. */
export function haversineMeters(a: LatLng, b: LatLng): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function metersToMiles(m: number): number {
  return m / 1609.344;
}

// ── Trust-adjusted (Bayesian) rating ─────────────────────────
//
// adjusted = (C * PRIOR + count * rating) / (C + count)
//
// A place with few reviews is pulled toward the prior mean; a place
// with thousands of reviews keeps essentially its raw average.
// This is the standard "Bayesian average" used by IMDb-style charts.

/** Prior mean rating. Google restaurant ratings skew high (~3.9). */
export const RATING_PRIOR = 3.9;
/** Confidence constant, in "phantom reviews". Higher = more shrinkage. */
export const RATING_CONFIDENCE = 25;

export function adjustedRating(
  rating: number | null,
  count: number,
): number {
  if (rating == null || count <= 0) return RATING_PRIOR;
  return (
    (RATING_CONFIDENCE * RATING_PRIOR + count * rating) /
    (RATING_CONFIDENCE + count)
  );
}

/**
 * Confidence for aspect ratings. Lower than the overall constant because
 * aspect "mention counts" are naturally smaller (derived from a handful of
 * reviews), but still enough to shrink a one-off mention toward the mean.
 */
export const ASPECT_CONFIDENCE = 8;

function aspectAdjusted(rating: number, mentions: number): number {
  return (
    (ASPECT_CONFIDENCE * RATING_PRIOR + mentions * rating) /
    (ASPECT_CONFIDENCE + mentions)
  );
}

/**
 * The rating that should drive the quality component, given which aspects
 * the user chose to rank by. Falls back to the overall trust-adjusted
 * rating when no aspects are selected or the place has none of them.
 */
export function qualityRatingFor(
  restaurant: Restaurant,
  selectedAspects: Aspect[],
): { rating: number; basis: Aspect[] } {
  const overall = adjustedRating(restaurant.rating, restaurant.ratingCount);
  if (selectedAspects.length === 0 || !restaurant.aspects) {
    return { rating: overall, basis: [] };
  }

  const used: Aspect[] = [];
  let sum = 0;
  for (const a of selectedAspects) {
    const score = restaurant.aspects[a];
    if (score) {
      sum += aspectAdjusted(score.rating, score.mentions);
      used.push(a);
    }
  }
  if (used.length === 0) return { rating: overall, basis: [] };
  return { rating: sum / used.length, basis: used };
}

// ── Component normalizers (each returns 0–1) ─────────────────

function distanceScore(distanceMeters: number, radiusMeters: number): number {
  if (radiusMeters <= 0) return 0;
  // Linear falloff: right on top of you = 1, at the edge of the
  // radius = 0. Simple and honest to explain.
  return clamp01(1 - distanceMeters / radiusMeters);
}

function qualityScore(adjusted: number): number {
  // Restaurants meaningfully differentiate between ~3.5 and 5.0.
  // Map that band onto 0–1 so the scale isn't wasted on the
  // 1.0–3.5 range that almost nothing occupies.
  return clamp01((adjusted - 3.5) / (5.0 - 3.5));
}

/** Reference review count that counts as "very established". */
export const POPULARITY_REFERENCE = 1500;

function popularityScore(count: number): number {
  if (count <= 0) return 0;
  // Log scale: the jump from 10→100 reviews matters far more than
  // 4000→4100.
  return clamp01(Math.log1p(count) / Math.log1p(POPULARITY_REFERENCE));
}

function clamp01(n: number): number {
  return Math.max(0, Math.min(1, n));
}

// ── Scoring ──────────────────────────────────────────────────

export function scoreRestaurant(
  restaurant: Restaurant,
  origin: LatLng,
  radiusMeters: number,
  weights: RankWeights,
  selectedAspects: Aspect[] = [],
): ScoreBreakdown {
  const distanceMeters = haversineMeters(origin, restaurant.location);
  const adjusted = adjustedRating(restaurant.rating, restaurant.ratingCount);
  const quality = qualityRatingFor(restaurant, selectedAspects);

  const components = {
    distance: distanceScore(distanceMeters, radiusMeters),
    quality: qualityScore(quality.rating),
    popularity: popularityScore(restaurant.ratingCount),
  };

  const weightSum = weights.distance + weights.quality + weights.popularity;
  const blended =
    weightSum === 0
      ? 0
      : (weights.distance * components.distance +
          weights.quality * components.quality +
          weights.popularity * components.popularity) /
        weightSum;

  return {
    adjustedRating: adjusted,
    qualityRating: quality.rating,
    qualityBasis: quality.basis,
    distanceMeters,
    components,
    total: Math.round(blended * 1000) / 10, // 0–100, one decimal
    reasons: buildReasons(
      restaurant,
      adjusted,
      quality,
      distanceMeters,
      components,
    ),
  };
}

function buildReasons(
  r: Restaurant,
  adjusted: number,
  quality: { rating: number; basis: Aspect[] },
  distanceMeters: number,
  components: ScoreBreakdown["components"],
): string[] {
  const reasons: string[] = [];
  const miles = metersToMiles(distanceMeters);

  reasons.push(
    `${miles < 0.15 ? "Right next to you" : `${miles.toFixed(1)} mi away`} (proximity ${pct(components.distance)})`,
  );

  if (quality.basis.length > 0) {
    reasons.push(
      `Ranked by ${quality.basis.join(" + ")}: ${quality.rating.toFixed(2)}★`,
    );
  }

  if (r.rating != null) {
    const drift = r.rating - adjusted;
    if (r.ratingCount < 30) {
      reasons.push(
        `${r.rating.toFixed(1)}★ from only ${r.ratingCount} reviews — trust-adjusted to ${adjusted.toFixed(2)}★`,
      );
    } else if (Math.abs(drift) < 0.05) {
      reasons.push(
        `${r.rating.toFixed(1)}★ across ${formatCount(r.ratingCount)} reviews — well established`,
      );
    } else {
      reasons.push(
        `${r.rating.toFixed(1)}★ (${formatCount(r.ratingCount)} reviews) → ${adjusted.toFixed(2)}★ trust-adjusted`,
      );
    }
  } else {
    reasons.push("No ratings yet");
  }

  if (components.popularity > 0.75) {
    reasons.push("Very popular");
  }
  return reasons;
}

function pct(n: number): string {
  return `${Math.round(n * 100)}%`;
}

function formatCount(n: number): string {
  if (n >= 1000) return `${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}k`;
  return String(n);
}

// ── Filtering + sorting ──────────────────────────────────────

export function passesFilters(
  r: Restaurant,
  distanceMeters: number,
  f: SearchFilters,
): boolean {
  if (distanceMeters > f.radiusMeters) return false;
  if (f.openNow && r.openNow === false) return false;
  if (r.ratingCount < f.minRatingCount) return false;

  // Rating range applies to the *raw* rating so the filter matches
  // what the user sees on the badge; unrated places are excluded
  // whenever a minimum above 0 is requested.
  if (f.minRating > 0 && (r.rating == null || r.rating < f.minRating)) {
    return false;
  }
  if (r.rating != null && r.rating > f.maxRating) return false;

  if (f.priceLevels.length > 0) {
    // priceLevel 0 = unknown; only include it when the user allows all.
    if (r.priceLevel === 0 || !f.priceLevels.includes(r.priceLevel)) {
      return false;
    }
  }
  return true;
}

export function rankRestaurants(
  restaurants: Restaurant[],
  filters: SearchFilters,
): RankedRestaurant[] {
  const scored: RankedRestaurant[] = [];

  for (const r of restaurants) {
    const score = scoreRestaurant(
      r,
      filters.origin,
      filters.radiusMeters,
      filters.weights,
      filters.aspects,
    );
    if (!passesFilters(r, score.distanceMeters, filters)) continue;
    scored.push({ restaurant: r, score });
  }

  return sortRanked(scored, filters);
}

function sortRanked(
  ranked: RankedRestaurant[],
  filters: SearchFilters,
): RankedRestaurant[] {
  const byDistance = (a: RankedRestaurant, b: RankedRestaurant) =>
    a.score.distanceMeters - b.score.distanceMeters;

  switch (filters.sort) {
    case "closest":
      return ranked.sort(byDistance);

    case "top_rated":
      // Uses the quality rating, so "Top rated" respects the aspect
      // selection (e.g. top-rated *for food*).
      return ranked.sort(
        (a, b) =>
          b.score.qualityRating - a.score.qualityRating ||
          b.restaurant.ratingCount - a.restaurant.ratingCount,
      );

    case "best_value":
      // Reward high trust-adjusted rating and low price; break ties
      // by distance. Unknown price is treated as mid ($$).
      return ranked.sort((a, b) => valueScore(b) - valueScore(a) || byDistance(a, b));

    case "best":
    default:
      return ranked.sort(
        (a, b) => b.score.total - a.score.total || byDistance(a, b),
      );
  }
}

function valueScore(r: RankedRestaurant): number {
  const price = r.restaurant.priceLevel === 0 ? 2 : r.restaurant.priceLevel;
  // Each price tier above $ costs ~0.35★ of "worth it". Uses the quality
  // rating so value respects the aspect selection too.
  return r.score.qualityRating - (price - 1) * 0.35;
}
