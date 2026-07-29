import { NextResponse } from "next/server";
import { isVerified } from "@/lib/gate";
import { GeocodeError } from "@/lib/providers/geocode";
import { suggestPlaces, type SuggestKind } from "@/lib/providers/autocomplete";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Below this a query matches half the country, so it isn't worth a call. */
const MIN_CHARS = 2;

/**
 * `?q=<partial>&kind=address|restaurant`, plus optional `&lat=&lng=` to
 * bias vague addresses and `&session=` to bill a typing session as one.
 *
 * Fired per keystroke by the client, so it stays quiet: an unusable
 * query or a missing API key returns an empty list rather than an error,
 * because there is nothing useful to say under a half-typed word.
 */
export async function GET(request: Request) {
  if (!isVerified(request)) {
    return NextResponse.json({ error: "Not verified." }, { status: 401 });
  }

  const url = new URL(request.url);
  const q = (url.searchParams.get("q") ?? "").trim();
  const kind: SuggestKind =
    url.searchParams.get("kind") === "restaurant" ? "restaurant" : "address";

  const apiKey = process.env.GOOGLE_MAPS_API_KEY?.trim();
  if (q.length < MIN_CHARS || !apiKey) {
    return NextResponse.json({ suggestions: [] });
  }

  const lat = Number(url.searchParams.get("lat"));
  const lng = Number(url.searchParams.get("lng"));
  const near =
    Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : undefined;

  try {
    const suggestions = await suggestPlaces(
      apiKey,
      q,
      kind,
      near,
      url.searchParams.get("session") ?? undefined,
    );
    return NextResponse.json({ suggestions });
  } catch (err) {
    const message =
      err instanceof GeocodeError ? err.message : "Lookup failed.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
