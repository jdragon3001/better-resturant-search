import { NextResponse } from "next/server";
import { parseFilters, ValidationError } from "@/lib/params";
import { runSearch } from "@/lib/search";
import { resolveProvider } from "@/lib/providers";
import { isVerified } from "@/lib/gate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!isVerified(request)) {
    return NextResponse.json({ error: "Not verified." }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  let filters;
  try {
    filters = parseFilters(body);
  } catch (err) {
    if (err instanceof ValidationError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    return NextResponse.json({ error: "Bad request." }, { status: 400 });
  }

  try {
    const provider = resolveProvider();
    const result = await runSearch(filters, provider);
    return NextResponse.json(result);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Unexpected search error.";
    // Surface the data-source failure clearly rather than silently
    // returning nothing.
    return NextResponse.json(
      { error: `Search failed: ${message}` },
      { status: 502 },
    );
  }
}
