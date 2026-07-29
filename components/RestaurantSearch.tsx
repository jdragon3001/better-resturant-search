"use client";

import { UtensilsCrossed } from "lucide-react";
import type { Restaurant } from "@/lib/types";
import type { Suggestion } from "@/lib/use-suggestions";
import { SuggestBox } from "./SuggestBox";

/**
 * Look up one named restaurant anywhere, and open it.
 *
 * Kept apart from the location box on purpose: picking a place here
 * means "show me this one", never "search around here". The two got
 * confused when a single box tried to do both.
 */
export function RestaurantSearch({
  value,
  onChange,
  onOpen,
  enabled,
}: {
  value: string;
  onChange: (v: string) => void;
  onOpen: (place: Restaurant) => void;
  /** Off against the demo dataset, which has no nationwide index. */
  enabled: boolean;
}) {
  return (
    <SuggestBox
      id="restaurant"
      kind="restaurant"
      enabled={enabled}
      value={value}
      onChange={onChange}
      onPick={(s) => {
        onChange("");
        onOpen(stubRestaurant(s));
      }}
      ariaLabel="Find a restaurant by name"
      placeholder="Find a restaurant by name — add the town, e.g. “Miru Chicago”"
      icon={<UtensilsCrossed size={16} strokeWidth={2} />}
      // Google returns at most five predictions for the whole world, so a
      // bare name never reaches a specific branch. Say so where it bites,
      // rather than leaving a short list looking like the complete answer.
      hint="Only five matches show worldwide — add the town or city to narrow it down."
    />
  );
}

/**
 * A suggestion carries only a name, a town and an id. That is enough to
 * paint the modal header at once; PlaceModal replaces this wholesale as
 * soon as it fetches the real record.
 */
function stubRestaurant(s: Suggestion): Restaurant {
  return {
    id: s.placeId,
    name: s.primary,
    location: { lat: 0, lng: 0 },
    address: s.secondary,
    rating: null,
    ratingCount: 0,
    priceLevel: 0,
    cuisines: [],
    openNow: null,
    reviews: [],
    reviewsAreComplete: false,
  };
}
