import { NextResponse } from "next/server";
import { isLiveConfigured } from "@/lib/providers";
import { DEMO_ORIGIN } from "@/lib/providers/demo-data";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const live = isLiveConfigured();
  return NextResponse.json({
    source: live ? "google" : "demo",
    live,
    // Used to center the demo experience when no geolocation is given.
    demoOrigin: DEMO_ORIGIN,
  });
}
