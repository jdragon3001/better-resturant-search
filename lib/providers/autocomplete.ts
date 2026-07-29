// ─────────────────────────────────────────────────────────────
//  Type-ahead suggestions, and resolving a picked one to a point.
//
//  This is the per-keystroke counterpart to geocode.ts. It exists
//  because Text Search is far too expensive to fire on every letter:
//  Autocomplete is the endpoint Google built for typing, and a whole
//  typing session plus the one Place Details call that follows it bill
//  as a single unit when they share a session token.
//
//  So: the client mints one token per typing session, sends it with
//  every keystroke, and sends it once more when the user picks. Losing
//  the token doesn't break anything — it just costs more.
// ─────────────────────────────────────────────────────────────

import type { LatLng } from "../types";
import { GeocodeError, type GeocodeHit } from "./geocode";

const AUTOCOMPLETE = "https://places.googleapis.com/v1/places:autocomplete";
const DETAILS = "https://places.googleapis.com/v1/places";
const TIMEOUT_MS = 6_000;

/** Keeps the Place Details call inside the cheapest ("Essentials") tier. */
const DETAILS_MASK = "id,displayName,formattedAddress,location";

/** How far around the origin a vague address query is nudged. */
const BIAS_RADIUS_M = 50_000;

export type SuggestKind = "address" | "restaurant";

export interface Suggestion {
  placeId: string;
  /** Bold line — a street address, a landmark, or a restaurant name. */
  primary: string;
  /** Grey line beneath it: the town, which is what disambiguates two Noris. */
  secondary: string;
}

export async function suggestPlaces(
  apiKey: string,
  input: string,
  kind: SuggestKind,
  /** Only used for addresses; restaurant lookups are deliberately nationwide. */
  near?: LatLng,
  sessionToken?: string,
): Promise<Suggestion[]> {
  const text = input.trim();
  if (!text) return [];

  const body: Record<string, unknown> = { input: text };
  if (sessionToken) body.sessionToken = sessionToken;

  if (kind === "restaurant") {
    // "food" covers cafes, bakeries and bars as well as restaurants,
    // where "restaurant" alone would drop a coffee shop. Google will not
    // usefully combine this with `geocode` — asking for both returns
    // almost nothing — which is exactly why the two boxes stay separate.
    body.includedPrimaryTypes = ["food"];
    // No locationBias on purpose. Looking up a place in another state is
    // the whole point of this search, and biasing it toward the current
    // origin buries the one the user actually meant.
  } else {
    // Addresses, towns and neighbourhoods only. Without this the box
    // offers up hair salons and dentists, and picking one would quietly
    // move the search there instead of opening it.
    body.includedPrimaryTypes = ["geocode"];
    if (near) {
      body.locationBias = {
        circle: {
          center: { latitude: near.lat, longitude: near.lng },
          radius: BIAS_RADIUS_M,
        },
      };
    }
  }

  const data = await call(AUTOCOMPLETE, apiKey, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  return ((data?.suggestions ?? []) as any[])
    .map(toSuggestion)
    .filter((s): s is Suggestion => s !== null);
}

/** Turns the id the user clicked into real coordinates. */
export async function resolvePlace(
  apiKey: string,
  placeId: string,
  sessionToken?: string,
): Promise<GeocodeHit | null> {
  const url = new URL(`${DETAILS}/${encodeURIComponent(placeId)}`);
  if (sessionToken) url.searchParams.set("sessionToken", sessionToken);

  const p = await call(url.toString(), apiKey, {
    method: "GET",
    headers: { "X-Goog-FieldMask": DETAILS_MASK },
  });

  const lat = p?.location?.latitude;
  const lng = p?.location?.longitude;
  if (typeof lat !== "number" || typeof lng !== "number") return null;

  const address: string = p.formattedAddress ?? "";
  const name: string | undefined = p.displayName?.text;
  // For a plain street address Google echoes the address back as the
  // name, which would print the same string twice in the chip.
  const label =
    name && !address.startsWith(name)
      ? name
      : address.split(",")[0] || "Pinned spot";

  return { lat, lng, label, address };
}

function toSuggestion(s: any): Suggestion | null {
  const p = s?.placePrediction;
  const placeId: string | undefined = p?.placeId;
  if (!placeId) return null;

  const primary: string =
    p.structuredFormat?.mainText?.text ?? p.text?.text ?? "";
  if (!primary) return null;

  return {
    placeId,
    primary,
    secondary: p.structuredFormat?.secondaryText?.text ?? "",
  };
}

async function call(
  url: string,
  apiKey: string,
  init: RequestInit,
): Promise<any> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      ...init,
      signal: controller.signal,
      cache: "no-store",
      headers: { ...init.headers, "X-Goog-Api-Key": apiKey },
    });

    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      throw new GeocodeError(errorMessage(res.status, detail));
    }
    return await res.json();
  } catch (err) {
    if (err instanceof GeocodeError) throw err;
    if ((err as Error)?.name === "AbortError") {
      throw new GeocodeError("That lookup timed out.");
    }
    throw new GeocodeError("Couldn't reach Google to look that up.");
  } finally {
    clearTimeout(timer);
  }
}

function errorMessage(status: number, body: string): string {
  let detail = "";
  try {
    detail = JSON.parse(body)?.error?.message ?? "";
  } catch {
    /* not JSON — the status alone will have to do */
  }
  if (status === 403 || status === 401) {
    return "The Google API key was rejected. Check it allows the Places API.";
  }
  if (status === 429) return "Too many lookups at once. Give it a second.";
  return detail || `Google returned ${status}.`;
}
