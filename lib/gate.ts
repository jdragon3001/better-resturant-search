// ─────────────────────────────────────────────────────────────
//  Human gate.
//
//  A reaction-timing puzzle (see `gate-dial.ts` for why that shape)
//  stands in front of every route that costs money (Places API calls)
//  or hammers Google (review scrapes).
//
//  It is enforced SERVER-side. The browser stores a token, but the
//  token is an HMAC the server issues and re-checks on every request,
//  so deleting the overlay in devtools gets you nothing.
//
//  What this stops: drive-by scrapers, and AI agents driving a browser.
//  What it does NOT stop: anyone who solves it once and then scripts
//  against the token, or who reads this file and automates the puzzle.
//  Rate limiting is the thing that caps a bill; this caps casual abuse.
// ─────────────────────────────────────────────────────────────

import { createHmac, randomInt, timingSafeEqual } from "crypto";
import {
  ROUND_COUNT,
  hitOffset,
  isHit,
  roundSpec,
} from "./gate-dial";

const SECRET = process.env.CAPTCHA_SECRET || "dev-only-insecure-secret";

const CHALLENGE_TTL_MS = 5 * 60_000;
const TOKEN_TTL_MS = 7 * 24 * 60 * 60_000;

/**
 * A challenge and an access token are both signed blobs. Without this
 * label they'd be interchangeable, and you could skip the puzzle by
 * replaying the challenge you were just handed as your access token.
 */
type Kind = "challenge" | "token";

function sign(kind: Kind, payload: string): string {
  return createHmac("sha256", SECRET).update(`${kind}.${payload}`).digest("base64url");
}

function pack(kind: Kind, obj: Record<string, unknown>): string {
  const payload = Buffer.from(JSON.stringify(obj)).toString("base64url");
  return `${payload}.${sign(kind, payload)}`;
}

function unpack<T>(kind: Kind, blob: string | null | undefined): T | null {
  if (!blob) return null;
  const dot = blob.indexOf(".");
  if (dot < 1) return null;
  const payload = blob.slice(0, dot);
  const got = Uint8Array.from(Buffer.from(blob.slice(dot + 1)));
  const want = Uint8Array.from(Buffer.from(sign(kind, payload)));
  // timingSafeEqual throws rather than returns false on a length mismatch.
  if (got.length !== want.length || !timingSafeEqual(got, want)) return null;

  try {
    const obj = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (typeof obj?.exp !== "number" || Date.now() > obj.exp) return null;
    return obj as T;
  } catch {
    return null;
  }
}

export function newChallenge(): { seed: number; challenge: string } {
  const seed = randomInt(1, 2 ** 31 - 1);
  const issued = Date.now();
  return {
    seed,
    challenge: pack("challenge", { seed, issued, exp: issued + CHALLENGE_TTL_MS }),
  };
}

/**
 * A round is only ever open for a couple of hundred milliseconds, so
 * three clean hits in a row is a strong human signal on its own. The
 * extra checks below exist to make a *replayed* solve — computed from
 * this file rather than played — cost something too.
 */
export function solveChallenge(challenge: unknown, taps: unknown): string | null {
  if (typeof challenge !== "string") return null;
  const c = unpack<{ seed: number; issued: number }>("challenge", challenge);
  if (!c) return null;

  if (!Array.isArray(taps) || taps.length !== ROUND_COUNT) return null;
  const times = taps.map((t) => (typeof t === "number" ? t : NaN));

  const specs = times.map((_, i) => roundSpec(c.seed, i));
  if (!times.every((t, i) => isHit(specs[i], t))) return null;

  // Playing three rounds takes at least as long as the taps themselves.
  // A script that solves the maths instantly and posts has to sit and
  // wait out the real seconds instead, which is the point.
  const played = times.reduce((a, b) => a + b, 0);
  if (Date.now() - c.issued < played * 0.9) return null;

  // Nobody hits dead centre three times running on a moving needle.
  // That is a solver computing the exact midpoint, not a hand.
  if (times.every((t, i) => hitOffset(specs[i], t) < 0.08)) return null;

  return pack("token", { exp: Date.now() + TOKEN_TTL_MS });
}

export function isVerified(request: Request): boolean {
  return unpack("token", request.headers.get("x-gate")) !== null;
}
