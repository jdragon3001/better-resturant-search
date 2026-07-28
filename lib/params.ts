// ─────────────────────────────────────────────────────────────
//  Parse + validate + clamp incoming search parameters into a safe
//  SearchFilters object. Never trusts client input.
// ─────────────────────────────────────────────────────────────

import {
  ASPECTS,
  type Aspect,
  type PriceLevel,
  type RankWeights,
  type SearchFilters,
  type SortMode,
} from "./types";

export const MILES_TO_METERS = 1609.344;
export const DEFAULT_RADIUS_METERS = Math.round(3 * MILES_TO_METERS);
export const MAX_RADIUS_METERS = 50_000; // Google's hard cap

const SORTS: SortMode[] = ["best", "closest", "top_rated", "best_value"];

/** Named weight presets the UI exposes. */
export const WEIGHT_PRESETS: Record<string, RankWeights> = {
  balanced: { distance: 0.5, quality: 0.35, popularity: 0.15 },
  nearest: { distance: 0.8, quality: 0.15, popularity: 0.05 },
  quality: { distance: 0.2, quality: 0.6, popularity: 0.2 },
  hidden_gems: { distance: 0.35, quality: 0.6, popularity: 0.05 },
};

export class ValidationError extends Error {}

export function parseFilters(input: unknown): SearchFilters {
  const o = (input ?? {}) as Record<string, unknown>;

  const lat = num(o.lat);
  const lng = num(o.lng);
  if (lat == null || lng == null || !isFiniteCoord(lat, lng)) {
    throw new ValidationError("A valid location (lat, lng) is required.");
  }

  const radiusMeters = clamp(
    num(o.radiusMeters) ?? DEFAULT_RADIUS_METERS,
    100,
    MAX_RADIUS_METERS,
  );

  let minRating = clamp(num(o.minRating) ?? 0, 0, 5);
  let maxRating = clamp(num(o.maxRating) ?? 5, 0, 5);
  if (minRating > maxRating) [minRating, maxRating] = [maxRating, minRating];

  const priceLevels = parsePriceLevels(o.priceLevels);
  const minRatingCount = clamp(num(o.minRatingCount) ?? 0, 0, 100_000);
  const aspects = parseAspects(o.aspects);

  const sort = SORTS.includes(o.sort as SortMode)
    ? (o.sort as SortMode)
    : "best";

  return {
    query: typeof o.query === "string" ? o.query.slice(0, 120) : "",
    origin: { lat, lng },
    radiusMeters,
    minRating,
    maxRating,
    priceLevels,
    openNow: o.openNow === true,
    minRatingCount,
    aspects,
    sort,
    weights: parseWeights(o.weights),
  };
}

function parseAspects(input: unknown): Aspect[] {
  if (!Array.isArray(input)) return [];
  const out = new Set<Aspect>();
  for (const v of input) {
    if (typeof v === "string" && (ASPECTS as string[]).includes(v)) {
      out.add(v as Aspect);
    }
  }
  return [...out];
}

function parsePriceLevels(input: unknown): PriceLevel[] {
  if (!Array.isArray(input)) return [];
  const out = new Set<PriceLevel>();
  for (const v of input) {
    const n = num(v);
    if (n === 1 || n === 2 || n === 3 || n === 4) out.add(n);
  }
  return [...out].sort();
}

function parseWeights(input: unknown): RankWeights {
  const o = (input ?? {}) as Record<string, unknown>;
  const d = num(o.distance);
  const q = num(o.quality);
  const p = num(o.popularity);
  if (d == null && q == null && p == null) return WEIGHT_PRESETS.balanced;
  return {
    distance: clamp(d ?? 0, 0, 1),
    quality: clamp(q ?? 0, 0, 1),
    popularity: clamp(p ?? 0, 0, 1),
  };
}

function num(v: unknown): number | null {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && v.trim() !== "") {
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function clamp(n: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, n));
}

function isFiniteCoord(lat: number, lng: number): boolean {
  return lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;
}
