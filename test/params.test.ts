import { describe, it, expect } from "vitest";
import {
  DEFAULT_RADIUS_METERS,
  MAX_RADIUS_METERS,
  parseFilters,
  ValidationError,
  WEIGHT_PRESETS,
} from "@/lib/params";

describe("parseFilters", () => {
  it("requires a valid location", () => {
    expect(() => parseFilters({})).toThrow(ValidationError);
    expect(() => parseFilters({ lat: 200, lng: 0 })).toThrow(ValidationError);
  });

  it("accepts string coordinates", () => {
    const f = parseFilters({ lat: "37.78", lng: "-122.4" });
    expect(f.origin.lat).toBeCloseTo(37.78);
    expect(f.origin.lng).toBeCloseTo(-122.4);
  });

  it("applies defaults", () => {
    const f = parseFilters({ lat: 37, lng: -122 });
    expect(f.radiusMeters).toBe(DEFAULT_RADIUS_METERS);
    expect(f.minRating).toBe(0);
    expect(f.maxRating).toBe(5);
    expect(f.sort).toBe("top_rated");
    expect(f.weights).toEqual(WEIGHT_PRESETS.balanced);
  });

  it("clamps radius to Google's hard cap", () => {
    const f = parseFilters({ lat: 37, lng: -122, radiusMeters: 999999 });
    expect(f.radiusMeters).toBe(MAX_RADIUS_METERS);
  });

  it("swaps min/max rating if inverted", () => {
    const f = parseFilters({ lat: 37, lng: -122, minRating: 5, maxRating: 3 });
    expect(f.minRating).toBe(3);
    expect(f.maxRating).toBe(5);
  });

  it("only keeps valid price levels", () => {
    const f = parseFilters({ lat: 37, lng: -122, priceLevels: [0, 1, 2, 5, "3"] });
    expect(f.priceLevels).toEqual([1, 2, 3]);
  });

  it("falls back to a valid sort", () => {
    const f = parseFilters({ lat: 37, lng: -122, sort: "nonsense" });
    expect(f.sort).toBe("top_rated");
  });

  it("truncates an overlong query", () => {
    const f = parseFilters({ lat: 37, lng: -122, query: "x".repeat(500) });
    expect(f.query!.length).toBe(120);
  });
});
