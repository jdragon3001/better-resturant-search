import { NextResponse } from "next/server";
import { newChallenge, solveChallenge } from "@/lib/gate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(newChallenge());
}

export async function POST(request: Request) {
  let body: { challenge?: unknown; taps?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const token = solveChallenge(body.challenge, body.taps);
  if (!token) {
    return NextResponse.json(
      { error: "Not quite — give it another go." },
      { status: 400 },
    );
  }
  return NextResponse.json({ token });
}
