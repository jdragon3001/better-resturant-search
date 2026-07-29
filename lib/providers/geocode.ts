// ─────────────────────────────────────────────────────────────
//  Address → coordinates.
//
//  Deliberately built on Places Text Search rather than the Geocoding
//  API: the key already has Places (New) enabled, so this needs no new
//  API turned on, and it resolves landmarks and business names
//  ("Union Station", "Nori Old Saybrook") as happily as street
//  addresses — which is how people actually describe where they are.
//
//  Called on submit, never per keystroke. Every call is billable.
// ─────────────────────────────────────────────────────────────

import type { LatLng } from "../types";

const ENDPOINT = "https://places.googleapis.com/v1/places:searchText";
const TIMEOUT_MS = 10_000;
const MAX_RESULTS = 5;

const MASK = [
  "places.id",
  "places.displayName",
  "places.formattedAddress",
  "places.location",
].join(",");

export interface GeocodeHit extends LatLng {
  /** Short name for the chip, e.g. "Nori" or "286 Main St". */
  label: string;
  /** Full postal address, for disambiguating two places of the same name. */
  address: string;
}

export class GeocodeError extends Error {}

export async function geocodeAddress(
  apiKey: string,
  query: string,
  /** Biases results toward here when the address is vague. */
  near?: LatLng,
): Promise<GeocodeHit[]> {
  const textQuery = query.trim();
  if (!textQuery) return [];

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(ENDPOINT, {
      method: "POST",
      signal: controller.signal,
      cache: "no-store",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": apiKey,
        "X-Goog-FieldMask": MASK,
      },
      body: JSON.stringify({
        textQuery,
        maxResultCount: MAX_RESULTS,
        ...(near && {
          locationBias: {
            circle: {
              center: { latitude: near.lat, longitude: near.lng },
              radius: 50_000,
            },
          },
        }),
      }),
    });

    if (!res.ok) {
      const body = await res.text().catch(() => "");
      throw new GeocodeError(errorMessage(res.status, body));
    }

    const data = await res.json();
    return ((data?.places ?? []) as any[])
      .map(toHit)
      .filter((h): h is GeocodeHit => h !== null);
  } catch (err) {
    if (err instanceof GeocodeError) throw err;
    if ((err as Error)?.name === "AbortError") {
      throw new GeocodeError("Looking up that address timed out.");
    }
    throw new GeocodeError("Couldn't reach Google to look up that address.");
  } finally {
    clearTimeout(timer);
  }
}

function toHit(p: any): GeocodeHit | null {
  const lat = p?.location?.latitude;
  const lng = p?.location?.longitude;
  if (typeof lat !== "number" || typeof lng !== "number") return null;

  const address: string = p.formattedAddress ?? "";
  const name: string | undefined = p.displayName?.text;
  // For a plain street address Google echoes the address as the name,
  // which would render the same string twice in the UI.
  const label =
    name && !address.startsWith(name) ? name : address.split(",")[0] || "Pinned spot";

  return { lat, lng, label, address };
}

function errorMessage(status: number, body: string): string {
  let detail = "";
  try {
    detail = JSON.parse(body)?.error?.message ?? "";
  } catch {
    /* non-JSON error body */
  }
  if (status === 403 || /API key|not authorized|denied/i.test(detail)) {
    return "Google rejected the API key for address lookup.";
  }
  if (status === 429) return "Google rate-limited the address lookup. Try again shortly.";
  return detail ? `Address lookup failed: ${detail}` : "Address lookup failed.";
}
