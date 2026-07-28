import { describe, it, expect } from "vitest";
import {
  adjustedRating,
  haversineMeters,
  metersToMiles,
  passesFilters,
  qualityRatingFor,
  rankRestaurants,
  scoreRestaurant,
} from "@/lib/ranking";
import { WEIGHT_PRESETS } from "@/lib/params";
import type { Restaurant, SearchFilters } from "@/lib/types";

const ORIGIN = { lat: 37.7879, lng: -122.4074 };

function makeRestaurant(p: Partial<Restaurant> & { id: string }): Restaurant {
  return {
    id: p.id,
    name: p.name ?? p.id,
    location: p.location ?? { lat: 37.79, lng: -122.41 },
    address: p.address ?? "",
    rating: p.rating ?? 4.5,
    ratingCount: p.ratingCount ?? 100,
    priceLevel: p.priceLevel ?? 2,
    cuisines: p.cuisines ?? ["american"],
    aspects: p.aspects,
    openNow: p.openNow ?? true,
    reviews: p.reviews ?? [],
    reviewsAreComplete: p.reviewsAreComplete ?? true,
    description: p.description,
  };
}

function baseFilters(over: Partial<SearchFilters> = {}): SearchFilters {
  return {
    query: "",
    origin: ORIGIN,
    radiusMeters: 8000,
    minRating: 0,
    maxRating: 5,
    priceLevels: [],
    openNow: false,
    minRatingCount: 0,
    aspects: [],
    sort: "best",
    weights: WEIGHT_PRESETS.balanced,
    ...over,
  };
}

describe("haversine", () => {
  it("is zero for identical points", () => {
    expect(haversineMeters(ORIGIN, ORIGIN)).toBeCloseTo(0, 5);
  });

  it("matches a known distance (~1.11 km per 0.01° latitude)", () => {
    const d = haversineMeters(ORIGIN, { lat: ORIGIN.lat + 0.01, lng: ORIGIN.lng });
    expect(d).toBeGreaterThan(1100);
    expect(d).toBeLessThan(1120);
  });

  it("converts meters to miles", () => {
    expect(metersToMiles(1609.344)).toBeCloseTo(1, 5);
  });
});

describe("adjustedRating (Bayesian)", () => {
  it("pulls sparse high ratings toward the prior", () => {
    const adj = adjustedRating(5.0, 12);
    expect(adj).toBeLessThan(4.4);
    expect(adj).toBeGreaterThan(3.9);
  });

  it("leaves well-reviewed ratings essentially intact", () => {
    const adj = adjustedRating(4.6, 5000);
    expect(adj).toBeGreaterThan(4.59);
    expect(adj).toBeLessThan(4.61);
  });

  it("THE key scenario: 4.6 from 5000 beats 5.0 from 12", () => {
    expect(adjustedRating(4.6, 5000)).toBeGreaterThan(adjustedRating(5.0, 12));
  });

  it("returns the prior for unrated places", () => {
    expect(adjustedRating(null, 0)).toBeCloseTo(3.9, 5);
  });
});

describe("passesFilters", () => {
  const r = makeRestaurant({ id: "x", rating: 4.5, ratingCount: 100, priceLevel: 2, openNow: false });

  it("rejects places outside the radius", () => {
    expect(passesFilters(r, 9000, baseFilters({ radiusMeters: 8000 }))).toBe(false);
    expect(passesFilters(r, 5000, baseFilters({ radiusMeters: 8000 }))).toBe(true);
  });

  it("enforces minimum rating on the raw rating", () => {
    expect(passesFilters(r, 100, baseFilters({ minRating: 4.8 }))).toBe(false);
    expect(passesFilters(r, 100, baseFilters({ minRating: 4.0 }))).toBe(true);
  });

  it("enforces price levels", () => {
    expect(passesFilters(r, 100, baseFilters({ priceLevels: [1] }))).toBe(false);
    expect(passesFilters(r, 100, baseFilters({ priceLevels: [2, 3] }))).toBe(true);
  });

  it("enforces minimum review count", () => {
    expect(passesFilters(r, 100, baseFilters({ minRatingCount: 500 }))).toBe(false);
  });

  it("hides closed places when openNow is required", () => {
    expect(passesFilters(r, 100, baseFilters({ openNow: true }))).toBe(false);
  });
});

describe("scoreRestaurant", () => {
  it("scores closer places higher on the distance component", () => {
    const near = makeRestaurant({ id: "near", location: { lat: 37.788, lng: -122.4075 } });
    const far = makeRestaurant({ id: "far", location: { lat: 37.82, lng: -122.44 } });
    const w = WEIGHT_PRESETS.balanced;
    const sNear = scoreRestaurant(near, ORIGIN, 8000, w);
    const sFar = scoreRestaurant(far, ORIGIN, 8000, w);
    expect(sNear.components.distance).toBeGreaterThan(sFar.components.distance);
  });

  it("produces human-readable reasons", () => {
    const r = makeRestaurant({ id: "r", rating: 5.0, ratingCount: 12 });
    const s = scoreRestaurant(r, ORIGIN, 8000, WEIGHT_PRESETS.balanced);
    expect(s.reasons.join(" ")).toMatch(/trust-adjusted/i);
  });
});

describe("rankRestaurants — the buried-gem scenario", () => {
  // A very close mediocre chain vs. a slightly farther proven gem.
  const chain = makeRestaurant({
    id: "chain",
    name: "Close Chain",
    rating: 3.9,
    ratingCount: 2400,
    location: { lat: 37.7881, lng: -122.4076 }, // ~30m away
  });
  const gem = makeRestaurant({
    id: "gem",
    name: "Proven Gem",
    rating: 4.8,
    ratingCount: 940,
    location: { lat: 37.775, lng: -122.43 }, // ~2 km away
  });

  it("closest sort puts the chain first", () => {
    const ranked = rankRestaurants([chain, gem], baseFilters({ sort: "closest" }));
    expect(ranked[0].restaurant.id).toBe("chain");
  });

  it("top_rated sort surfaces the gem the user never saw", () => {
    const ranked = rankRestaurants([chain, gem], baseFilters({ sort: "top_rated" }));
    expect(ranked[0].restaurant.id).toBe("gem");
  });

  it("quality-weighted best match surfaces the gem", () => {
    const ranked = rankRestaurants(
      [chain, gem],
      baseFilters({ sort: "best", weights: WEIGHT_PRESETS.quality }),
    );
    expect(ranked[0].restaurant.id).toBe("gem");
  });

  it("best_value rewards rating relative to price", () => {
    const cheapGood = makeRestaurant({ id: "cheap", rating: 4.7, ratingCount: 1000, priceLevel: 1 });
    const priceyGood = makeRestaurant({ id: "pricey", rating: 4.7, ratingCount: 1000, priceLevel: 4 });
    const ranked = rankRestaurants([priceyGood, cheapGood], baseFilters({ sort: "best_value" }));
    expect(ranked[0].restaurant.id).toBe("cheap");
  });
});

describe("aspect-based quality (rate on what you care about)", () => {
  const greatFoodBadService = makeRestaurant({
    id: "food-first",
    rating: 4.2,
    ratingCount: 2000,
    aspects: {
      food: { rating: 4.8, mentions: 2000 },
      service: { rating: 3.3, mentions: 2000 },
      atmosphere: { rating: 4.0, mentions: 2000 },
      value: { rating: 4.2, mentions: 2000 },
    },
  });
  const politeButBland = makeRestaurant({
    id: "service-first",
    rating: 4.2,
    ratingCount: 2000,
    aspects: {
      food: { rating: 3.6, mentions: 2000 },
      service: { rating: 4.8, mentions: 2000 },
      atmosphere: { rating: 4.4, mentions: 2000 },
      value: { rating: 4.2, mentions: 2000 },
    },
  });

  it("qualityRatingFor uses the selected aspect", () => {
    const q = qualityRatingFor(greatFoodBadService, ["food"]);
    expect(q.basis).toEqual(["food"]);
    expect(q.rating).toBeGreaterThan(4.6);
  });

  it("falls back to overall when no aspects are selected", () => {
    const q = qualityRatingFor(greatFoodBadService, []);
    expect(q.basis).toEqual([]);
    expect(q.rating).toBeCloseTo(adjustedRating(4.2, 2000), 1);
  });

  it("falls back to overall when the place lacks the aspect data", () => {
    const noAspects = makeRestaurant({ id: "none", rating: 4.5, ratingCount: 500 });
    const q = qualityRatingFor(noAspects, ["food"]);
    expect(q.basis).toEqual([]);
  });

  it("food-only ranking flips the order vs service-only", () => {
    const pair = [politeButBland, greatFoodBadService];
    const byFood = rankRestaurants(pair, baseFilters({ sort: "top_rated", aspects: ["food"] }));
    expect(byFood[0].restaurant.id).toBe("food-first");

    const byService = rankRestaurants(pair, baseFilters({ sort: "top_rated", aspects: ["service"] }));
    expect(byService[0].restaurant.id).toBe("service-first");
  });

  it("records the quality basis in the score breakdown", () => {
    const s = scoreRestaurant(
      greatFoodBadService,
      ORIGIN,
      8000,
      WEIGHT_PRESETS.balanced,
      ["food"],
    );
    expect(s.qualityBasis).toEqual(["food"]);
    expect(s.reasons.join(" ")).toMatch(/Ranked by food/i);
  });
});
