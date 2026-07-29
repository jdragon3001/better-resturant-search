// ─────────────────────────────────────────────────────────────
//  Google Places API (New) provider.
//
//  Used automatically when GOOGLE_MAPS_API_KEY is set. The key is
//  read only here, on the server, and never sent to the browser.
//
//  Important limits baked into this file:
//    • Reviews are capped at 5 per place by Google (no way around it).
//    • Requesting rating / priceLevel / reviews bills at the Enterprise
//      SKU tier, so masks are kept as tight as each call allows.
//    • We re-rank candidates ourselves; Google is only the finder.
// ─────────────────────────────────────────────────────────────

import type { LatLng, PriceLevel, Restaurant, Review } from "../types";
import { deriveAspects } from "../text";
import type { CandidateQuery, CandidateResult, PlacesProvider } from "./index";

const BASE = "https://places.googleapis.com/v1";
const TIMEOUT_MS = 10_000;

/** Google's own per-request ceiling. */
const PAGE_SIZE = 20;
/**
 * Google stops issuing page tokens after three pages, so 60 is the real
 * maximum however hard we ask. Each page is a separate billed call.
 */
const MAX_PAGES = 3;

// Fields for list calls (no reviews — we fetch those lazily per place).
const SEARCH_MASK = [
  "places.id",
  "places.displayName",
  "places.formattedAddress",
  "places.location",
  "places.rating",
  "places.userRatingCount",
  "places.priceLevel",
  "places.currentOpeningHours.openNow",
  "places.types",
  "places.primaryType",
  "places.googleMapsUri",
  "nextPageToken",
].join(",");

const DETAILS_MASK = [
  "id",
  "displayName",
  "formattedAddress",
  "location",
  "rating",
  "userRatingCount",
  "priceLevel",
  "currentOpeningHours.openNow",
  "types",
  "primaryType",
  "nationalPhoneNumber",
  "websiteUri",
  "googleMapsUri",
  "reviews",
].join(",");

export class GooglePlacesProvider implements PlacesProvider {
  readonly source = "google" as const;
  constructor(private readonly apiKey: string) {}

  async findCandidates(q: CandidateQuery): Promise<CandidateResult> {
    const notices: string[] = [];
    const endpoint = `${BASE}/places:searchText`;
    const seen = new Set<string>();
    const restaurants: Restaurant[] = [];
    let pageToken: string | undefined;

    // Text Search is used even for a blank query (as "restaurant"),
    // because searchNearby has no pagination at all — it caps at 20 and
    // offers no nextPageToken, so it can never show you more.
    for (let page = 0; page < MAX_PAGES; page++) {
      const data = await this.post(
        endpoint,
        this.textSearchBody(q, pageToken),
        SEARCH_MASK,
      );
      for (const p of (data?.places ?? []) as any[]) {
        if (!isActuallyARestaurant(p)) continue;
        const r = this.mapPlace(p);
        if (r && !seen.has(r.id)) {
          seen.add(r.id);
          restaurants.push(r);
        }
      }
      pageToken = data?.nextPageToken;
      if (!pageToken) break;
    }

    if (restaurants.length === 0) {
      notices.push("Google returned no restaurants for this search area.");
    }
    return { restaurants, notices };
  }

  async getPlace(id: string): Promise<Restaurant | null> {
    const url = `${BASE}/places/${encodeURIComponent(id)}`;
    const data = await this.get(url, DETAILS_MASK);
    if (!data) return null;
    return this.mapPlace(data, true);
  }

  // ── request bodies ─────────────────────────────────────────

  private textSearchBody(q: CandidateQuery, pageToken?: string) {
    return {
      // A blank query still has to be *some* text for Text Search.
      textQuery: q.query.trim() || "restaurant",
      includedType: "restaurant",
      maxResultCount: PAGE_SIZE,
      ...(pageToken && { pageToken }),
      locationBias: {
        circle: {
          center: { latitude: q.origin.lat, longitude: q.origin.lng },
          radius: Math.min(50_000, Math.max(1, q.radiusMeters)),
        },
      },
    };
  }

  // ── HTTP ───────────────────────────────────────────────────

  private async post(url: string, body: unknown, mask: string): Promise<any> {
    return this.request(url, mask, {
      method: "POST",
      body: JSON.stringify(body),
    });
  }

  private async get(url: string, mask: string): Promise<any> {
    return this.request(url, mask, { method: "GET" });
  }

  private async request(
    url: string,
    mask: string,
    init: RequestInit,
  ): Promise<any> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const res = await fetch(url, {
        ...init,
        signal: controller.signal,
        headers: {
          "Content-Type": "application/json",
          "X-Goog-Api-Key": this.apiKey,
          "X-Goog-FieldMask": mask,
        },
        // Never cache secrets/results at the fetch layer.
        cache: "no-store",
      });
      if (!res.ok) {
        const text = await res.text().catch(() => "");
        throw new GoogleApiError(res.status, safeMessage(text));
      }
      return await res.json();
    } catch (err) {
      if (err instanceof GoogleApiError) throw err;
      if ((err as Error)?.name === "AbortError") {
        throw new GoogleApiError(504, "Google Places request timed out.");
      }
      throw new GoogleApiError(502, (err as Error)?.message ?? "network error");
    } finally {
      clearTimeout(timer);
    }
  }

  // ── mapping ────────────────────────────────────────────────

  private mapPlace(p: any, withReviews = false): Restaurant | null {
    if (!p?.id || !p?.location) return null;
    const location: LatLng = {
      lat: p.location.latitude,
      lng: p.location.longitude,
    };
    const reviews = withReviews ? mapReviews(p.reviews ?? []) : [];
    return {
      id: p.id,
      name: p.displayName?.text ?? "Unnamed",
      location,
      address: p.formattedAddress ?? "",
      rating: typeof p.rating === "number" ? p.rating : null,
      ratingCount: typeof p.userRatingCount === "number" ? p.userRatingCount : 0,
      priceLevel: mapPriceLevel(p.priceLevel),
      cuisines: mapCuisines(p.types ?? []),
      // Aspect ratings aren't in the API; derive them from review text
      // when we have reviews (i.e. on the detail fetch).
      aspects: reviews.length ? deriveAspects(reviews) : undefined,
      openNow:
        typeof p.currentOpeningHours?.openNow === "boolean"
          ? p.currentOpeningHours.openNow
          : null,
      phone: p.nationalPhoneNumber,
      website: p.websiteUri,
      googleMapsUri: p.googleMapsUri,
      reviews,
      // Google never exposes the full set — at most 5.
      reviewsAreComplete: false,
    };
  }
}

class GoogleApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "GoogleApiError";
  }
}

function safeMessage(text: string): string {
  try {
    const j = JSON.parse(text);
    return j?.error?.message ?? text.slice(0, 200);
  } catch {
    return text.slice(0, 200);
  }
}

function mapPriceLevel(level: unknown): PriceLevel {
  switch (level) {
    case "PRICE_LEVEL_FREE":
    case "PRICE_LEVEL_INEXPENSIVE":
      return 1;
    case "PRICE_LEVEL_MODERATE":
      return 2;
    case "PRICE_LEVEL_EXPENSIVE":
      return 3;
    case "PRICE_LEVEL_VERY_EXPENSIVE":
      return 4;
    default:
      return 0;
  }
}

/**
 * A hotel with a dining room still comes back from a restaurant search,
 * and it outranks real restaurants because it carries the hotel's whole
 * review count. Judge by what the place primarily *is*.
 */
const NOT_A_RESTAURANT = new Set([
  "hotel",
  "lodging",
  "motel",
  "resort_hotel",
  "extended_stay_hotel",
  "bed_and_breakfast",
  "guest_house",
  "hostel",
  "inn",
  "campground",
  "rv_park",
  "apartment_complex",
  "shopping_mall",
  "supermarket",
  "grocery_store",
  "convenience_store",
  "gas_station",
  "department_store",
  "stadium",
  "casino",
  "amusement_park",
  "airport",
  "tourist_attraction",
]);

function isActuallyARestaurant(p: any): boolean {
  const primary: string | undefined = p?.primaryType;
  if (primary) return !NOT_A_RESTAURANT.has(primary);
  // No primaryType — fall back to rejecting obvious lodging in `types`.
  const types: string[] = p?.types ?? [];
  return !types.some((t) => NOT_A_RESTAURANT.has(t));
}

/** Google place `types` → clean cuisine tags. */
function mapCuisines(types: string[]): string[] {
  const out = new Set<string>();
  for (const t of types) {
    if (t === "restaurant" || t === "food" || t === "point_of_interest") continue;
    if (t === "establishment" || NOT_A_RESTAURANT.has(t)) continue;
    // e.g. "italian_restaurant" → "italian", "meal_takeaway" → skip
    const cleaned = t.replace(/_restaurant$/, "").replace(/_/g, " ").trim();
    if (
      cleaned &&
      cleaned !== "meal takeaway" &&
      cleaned !== "meal delivery" &&
      cleaned.length <= 20
    ) {
      out.add(cleaned.toLowerCase());
    }
  }
  return [...out];
}

export function mapReviews(reviews: any[]): Review[] {
  return reviews.map((r) => ({
    author: r.authorAttribution?.displayName ?? "Google user",
    rating: typeof r.rating === "number" ? r.rating : 0,
    text: r.text?.text ?? r.originalText?.text ?? "",
    relativeTime: r.relativePublishTimeDescription ?? "",
    publishedAt: r.publishTime ?? null,
    language: r.text?.languageCode,
  }));
}
