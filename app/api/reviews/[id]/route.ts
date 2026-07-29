import { NextResponse } from "next/server";
import { getAllReviews, peekCache } from "@/lib/reviews/store";
import { isLiveConfigured } from "@/lib/providers";
import { isVerified } from "@/lib/gate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * Full review history for a place, scraped from the Google Maps page.
 *
 *   ?peek=1    cache-only; never starts a scrape
 *   ?refresh=1 ignore the cache and re-scrape
 */
export async function GET(
  request: Request,
  { params }: { params: { id: string } },
) {
  if (!isVerified(request)) {
    return NextResponse.json({ error: "Not verified." }, { status: 401 });
  }

  const id = params.id;
  if (!id) {
    return NextResponse.json({ error: "Missing place id." }, { status: 400 });
  }
  // Only meaningful against real Google place ids.
  if (!isLiveConfigured()) {
    return NextResponse.json(
      { error: "Full reviews need live Google data." },
      { status: 400 },
    );
  }

  const url = new URL(request.url);
  const peek = url.searchParams.get("peek") === "1";
  const refresh = url.searchParams.get("refresh") === "1";

  try {
    const entry = peek
      ? await peekCache(id)
      : await getAllReviews(id, { force: refresh });

    if (!entry) {
      return NextResponse.json({ cached: false, reviews: [] });
    }
    return NextResponse.json({
      cached: true,
      reviews: entry.reviews,
      complete: entry.complete,
      reportedTotal: entry.reportedTotal,
      fetchedAt: entry.fetchedAt,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unexpected error.";
    const code = (err as { code?: string })?.code;
    return NextResponse.json(
      { error: message, code: code ?? "SCRAPE_FAILED" },
      { status: 502 },
    );
  }
}
