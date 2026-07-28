// ─────────────────────────────────────────────────────────────
//  Search orchestration.
//
//  provider → candidates → query relevance → transparent ranking.
//  Shared by the API route and the tests so behavior is identical.
// ─────────────────────────────────────────────────────────────

import { rankRestaurants } from "./ranking";
import {
  expandQuery,
  highlightSnippet,
  matchFields,
  tokenize,
  type TextField,
} from "./text";
import type {
  QueryMatch,
  RankedRestaurant,
  Restaurant,
  SearchFilters,
  SearchResponse,
} from "./types";
import { resolveProvider, type PlacesProvider } from "./providers";

const NAME_WEIGHT = 3;
const CUISINE_WEIGHT = 2.5;
const REVIEW_WEIGHT = 1;
const MAX_SNIPPETS = 3;

export async function runSearch(
  filters: SearchFilters,
  provider: PlacesProvider = resolveProvider(),
): Promise<SearchResponse> {
  const notices: string[] = [];
  const { restaurants, notices: providerNotices } =
    await provider.findCandidates({
      origin: filters.origin,
      radiusMeters: filters.radiusMeters,
      query: filters.query ?? "",
    });
  notices.push(...providerNotices);

  if (filters.aspects.length > 0 && provider.source === "google") {
    notices.push(
      "Category ranking (e.g. food-only) is inferred from review text and applies most fully in the demo dataset; Google exposes no per-category ratings.",
    );
  }

  const query = (filters.query ?? "").trim();
  const expanded = query ? expandQuery(tokenize(query)) : null;

  // Attach query relevance + snippets, and (for the demo source) drop
  // places that don't match the query at all. In live mode we trust
  // Google Text Search's own relevance and keep its candidates.
  const withMatch: Restaurant[] = [];
  const matchById = new Map<string, QueryMatch>();

  for (const r of restaurants) {
    if (!expanded) {
      withMatch.push(r);
      continue;
    }
    const match = buildMatch(r, expanded);
    const keep = provider.source === "google" || match.score > 0;
    if (keep) {
      withMatch.push(r);
      matchById.set(r.id, match);
    }
  }

  let ranked: RankedRestaurant[] = rankRestaurants(withMatch, filters);
  if (expanded) {
    ranked = ranked.map((item) => ({
      ...item,
      match: matchById.get(item.restaurant.id),
    }));
  }

  if (ranked.length === 0 && restaurants.length > 0) {
    notices.push("No places matched every filter — try widening the radius, price, or rating range.");
  }

  return {
    source: provider.source,
    origin: filters.origin,
    count: ranked.length,
    results: ranked,
    notices,
  };
}

function buildMatch(
  r: Restaurant,
  expanded: Map<string, number>,
): QueryMatch {
  const fields: TextField[] = [
    { text: r.name, weight: NAME_WEIGHT },
    { text: r.cuisines.join(" "), weight: CUISINE_WEIGHT },
    { text: r.reviews.map((rv) => rv.text).join("  "), weight: REVIEW_WEIGHT },
  ];
  const { score, matchedTerms } = matchFields(fields, expanded);

  const nameHit = matchFields([fields[0]], expanded).score > 0;
  const cuisineHit = matchFields([fields[1]], expanded).score > 0;

  const reviewSnippets = [];
  for (const rv of r.reviews) {
    const snippet = highlightSnippet(rv.text, expanded);
    if (snippet) {
      reviewSnippets.push({ author: rv.author, rating: rv.rating, snippet });
      if (reviewSnippets.length >= MAX_SNIPPETS) break;
    }
  }

  return {
    score,
    terms: matchedTerms,
    inName: nameHit,
    inCuisine: cuisineHit,
    reviewSnippets,
  };
}
