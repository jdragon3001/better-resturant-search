// ─────────────────────────────────────────────────────────────
//  Provider selection.
//
//  The app talks to one PlacesProvider. Which one is chosen depends
//  on configuration, but the rest of the app never has to care.
// ─────────────────────────────────────────────────────────────

import type { LatLng, Restaurant } from "../types";
import { DemoProvider } from "./demo";
import { GooglePlacesProvider } from "./google";

export interface CandidateQuery {
  origin: LatLng;
  radiusMeters: number;
  /** Free-text food/cuisine query, or empty for "best near me". */
  query: string;
}

export interface CandidateResult {
  restaurants: Restaurant[];
  notices: string[];
}

export interface PlacesProvider {
  readonly source: "google" | "demo";
  /** Return unranked candidate restaurants near the origin. */
  findCandidates(q: CandidateQuery): Promise<CandidateResult>;
  /** Fetch full details (including reviews) for one place. */
  getPlace(id: string): Promise<Restaurant | null>;
}

export type DataSourceMode = "auto" | "google" | "demo";

/** Decide which provider to use from environment configuration. */
export function resolveProvider(): PlacesProvider {
  const key = process.env.GOOGLE_MAPS_API_KEY?.trim();
  const mode = (process.env.DATA_SOURCE?.trim().toLowerCase() ||
    "auto") as DataSourceMode;

  if (mode === "demo") return new DemoProvider();
  if (mode === "google") {
    if (!key) {
      throw new Error(
        "DATA_SOURCE=google but GOOGLE_MAPS_API_KEY is not set.",
      );
    }
    return new GooglePlacesProvider(key);
  }
  // auto
  return key ? new GooglePlacesProvider(key) : new DemoProvider();
}

export function isLiveConfigured(): boolean {
  const key = process.env.GOOGLE_MAPS_API_KEY?.trim();
  const mode = (process.env.DATA_SOURCE?.trim().toLowerCase() || "auto");
  if (mode === "demo") return false;
  return Boolean(key);
}
