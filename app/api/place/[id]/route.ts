import { NextResponse } from "next/server";
import { resolveProvider } from "@/lib/providers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: { params: { id: string } },
) {
  const id = params.id;
  if (!id) {
    return NextResponse.json({ error: "Missing place id." }, { status: 400 });
  }
  try {
    const provider = resolveProvider();
    const place = await provider.getPlace(id);
    if (!place) {
      return NextResponse.json({ error: "Place not found." }, { status: 404 });
    }
    return NextResponse.json({ source: provider.source, place });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Unexpected error.";
    return NextResponse.json(
      { error: `Could not load place: ${message}` },
      { status: 502 },
    );
  }
}
