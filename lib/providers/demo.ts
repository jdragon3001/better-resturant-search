// ─────────────────────────────────────────────────────────────
//  Demo provider — serves the built-in synthetic dataset.
//  Zero configuration; review search works fully offline.
// ─────────────────────────────────────────────────────────────

import { haversineMeters } from "../ranking";
import type { Restaurant } from "../types";
import type { CandidateQuery, CandidateResult, PlacesProvider } from "./index";
import { DEMO_RESTAURANTS } from "./demo-data";

export class DemoProvider implements PlacesProvider {
  readonly source = "demo" as const;

  async findCandidates(q: CandidateQuery): Promise<CandidateResult> {
    // Return everything within a generous margin of the radius; the
    // ranking/filter layer applies the precise cutoff. Query-relevance
    // filtering is also applied there so we can show *why* each place
    // matched. Here we only bound by geography.
    const margin = 1.15;
    const restaurants = DEMO_RESTAURANTS.filter(
      (r) => haversineMeters(q.origin, r.location) <= q.radiusMeters * margin,
    );
    return {
      restaurants,
      notices: [
        "Showing the built-in demo dataset. Add a GOOGLE_MAPS_API_KEY to search live places.",
      ],
    };
  }

  async getPlace(id: string): Promise<Restaurant | null> {
    return DEMO_RESTAURANTS.find((r) => r.id === id) ?? null;
  }
}
