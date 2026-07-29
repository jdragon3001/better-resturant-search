import { describe, it, expect } from "vitest";
import { runSearch } from "@/lib/search";
import { DemoProvider } from "@/lib/providers/demo";
import { DEMO_ORIGIN, DEMO_RESTAURANTS } from "@/lib/providers/demo-data";
import { WEIGHT_PRESETS } from "@/lib/params";
import type { SearchFilters } from "@/lib/types";

function filters(over: Partial<SearchFilters> = {}): SearchFilters {
  return {
    query: "",
    origin: DEMO_ORIGIN,
    radiusMeters: 8000,
    minRating: 0,
    maxRating: 5,
    priceLevels: [],
    openNow: false,
    minRatingCount: 0,
    aspects: [],
    sort: "closest",
    weights: WEIGHT_PRESETS.balanced,
    ...over,
  };
}

const provider = new DemoProvider();

describe("runSearch (demo)", () => {
  it("returns demo source and some results", async () => {
    const res = await runSearch(filters(), provider);
    expect(res.source).toBe("demo");
    expect(res.results.length).toBeGreaterThan(5);
  });

  it("respects the price filter", async () => {
    const res = await runSearch(filters({ priceLevels: [1] }), provider);
    expect(res.results.every((r) => r.restaurant.priceLevel === 1)).toBe(true);
  });

  it("respects the minimum review count (kills sparse 5.0s)", async () => {
    const res = await runSearch(filters({ minRatingCount: 500 }), provider);
    expect(res.results.every((r) => r.restaurant.ratingCount >= 500)).toBe(true);
    // Nonna's Table (5.0, 18 reviews) must be excluded.
    expect(res.results.find((r) => r.restaurant.name === "Nonna's Table")).toBeUndefined();
  });

  it("open-now filter excludes closed places", async () => {
    const res = await runSearch(filters({ openNow: true }), provider);
    expect(res.results.every((r) => r.restaurant.openNow !== false)).toBe(true);
  });

  it("query filters to matching cuisines and attaches match info", async () => {
    const res = await runSearch(filters({ query: "tacos" }), provider);
    expect(res.results.length).toBeGreaterThan(0);
    // Every result should relate to mexican/tacos somehow.
    for (const r of res.results) {
      expect(r.match).toBeDefined();
      expect(r.match!.score).toBeGreaterThan(0);
    }
    // A known taco place should be present.
    expect(res.results.some((r) => r.restaurant.name.includes("Farolito"))).toBe(true);
  });

  it("finds places by DISH mentioned only in reviews (carbonara → italian)", async () => {
    const res = await runSearch(filters({ query: "carbonara" }), provider);
    expect(res.results.length).toBeGreaterThan(0);
    // At least one result matched via review snippet.
    const withSnippet = res.results.filter((r) => r.match!.reviewSnippets.length > 0);
    expect(withSnippet.length).toBeGreaterThan(0);
  });

  it("food-only ranking rates a great-food/weak-service place above its overall", async () => {
    // Casa Verde Cantina is seeded food 4.5 / service 3.5.
    const byQuality = { sort: "top_rated" as const };
    const overall = await runSearch(filters(byQuality), provider);
    const food = await runSearch(
      filters({ ...byQuality, aspects: ["food"] }),
      provider,
    );
    const pos = (res: typeof overall, name: string) =>
      res.results.findIndex((r) => r.restaurant.name === name);
    // Its quality basis should reflect the food selection.
    const casa = food.results.find((r) => r.restaurant.name === "Casa Verde Cantina");
    expect(casa?.score.qualityBasis).toEqual(["food"]);
    // And it should rank at least as high by food as by overall.
    expect(pos(food, "Casa Verde Cantina")).toBeLessThanOrEqual(
      pos(overall, "Casa Verde Cantina"),
    );
  });

  it("every demo place exposes all four aspect ratings", async () => {
    const res = await runSearch(filters(), provider);
    for (const r of res.results) {
      const a = r.restaurant.aspects;
      expect(a?.food && a?.service && a?.atmosphere && a?.value).toBeTruthy();
    }
  });

  it("closest sort orders by true distance", async () => {
    const res = await runSearch(filters({ sort: "closest" }), provider);
    const dists = res.results.map((r) => r.score.distanceMeters);
    const sorted = [...dists].sort((a, b) => a - b);
    expect(dists).toEqual(sorted);
  });

  it("does not include a place beyond the radius", async () => {
    const res = await runSearch(filters({ radiusMeters: 1000 }), provider);
    expect(res.results.every((r) => r.score.distanceMeters <= 1000)).toBe(true);
  });
});

describe("demo dataset integrity", () => {
  it("every restaurant has an id, location and reviews", () => {
    for (const r of DEMO_RESTAURANTS) {
      expect(r.id).toBeTruthy();
      expect(typeof r.location.lat).toBe("number");
      expect(r.reviews.length).toBeGreaterThan(0);
    }
  });

  it("ids are unique", () => {
    const ids = new Set(DEMO_RESTAURANTS.map((r) => r.id));
    expect(ids.size).toBe(DEMO_RESTAURANTS.length);
  });
});
