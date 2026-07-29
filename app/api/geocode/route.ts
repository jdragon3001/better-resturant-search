import { NextResponse } from "next/server";
import { isVerified } from "@/lib/gate";
import { geocodeAddress, GeocodeError } from "@/lib/providers/geocode";
import { resolvePlace } from "@/lib/providers/autocomplete";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Either `?placeId=<id>` to resolve a suggestion the user clicked, or
 * `?q=<address>` to search free text. Both take optional `&lat=&lng=`
 * to bias vague queries and `&session=` to close an autocomplete session.
 */
export async function GET(request: Request) {
  if (!isVerified(request)) {
    return NextResponse.json({ error: "Not verified." }, { status: 401 });
  }

  const url = new URL(request.url);
  const q = (url.searchParams.get("q") ?? "").trim();
  const placeId = (url.searchParams.get("placeId") ?? "").trim();
  if (!q && !placeId) {
    return NextResponse.json({ error: "Type an address first." }, { status: 400 });
  }

  const apiKey = process.env.GOOGLE_MAPS_API_KEY?.trim();
  if (!apiKey) {
    return NextResponse.json(
      { error: "Address search needs a GOOGLE_MAPS_API_KEY. Demo mode is San Francisco only." },
      { status: 400 },
    );
  }

  if (placeId) {
    try {
      const hit = await resolvePlace(
        apiKey,
        placeId,
        url.searchParams.get("session") ?? undefined,
      );
      return NextResponse.json({ results: hit ? [hit] : [] });
    } catch (err) {
      const message =
        err instanceof GeocodeError ? err.message : "Address lookup failed.";
      return NextResponse.json({ error: message }, { status: 502 });
    }
  }

  const lat = Number(url.searchParams.get("lat"));
  const lng = Number(url.searchParams.get("lng"));
  const near =
    Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : undefined;

  try {
    const results = await geocodeAddress(apiKey, q, near);
    return NextResponse.json({ results });
  } catch (err) {
    const message =
      err instanceof GeocodeError ? err.message : "Address lookup failed.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
