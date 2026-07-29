// ─────────────────────────────────────────────────────────────
//  The dial puzzle — pure geometry, no crypto, no DOM.
//
//  Both sides import this. The browser draws the needle from it; the
//  server replays the same maths against the timestamps the browser
//  reports back. Identical functions on both ends is the whole trick:
//  the server never has to trust "I hit it", only "I hit it at t=812ms",
//  which it can check for itself.
//
//  Why a moving target instead of a question:
//
//  Any question with a text answer — arithmetic, trivia, riddles,
//  "which of these is a fruit" — is something a language model answers
//  better than the friends this is meant to let in. Distorted text and
//  object-spotting fall to vision models. Knowledge is the wrong axis.
//
//  Reaction time is the right axis. An agent driving a browser sees the
//  page through screenshots and acts through tool calls, so a full
//  perceive-decide-act cycle costs it a second or more. The green band
//  is open for roughly 200ms. It cannot get there in time, and the
//  needle's position exists only in an animation frame, not in the DOM.
//
//  This is not unbreakable and is not meant to be. Someone who reads
//  this file can compute the answer and post it — see the timing floor
//  in `gate.ts`, which makes them at least spend the real seconds. The
//  goal is to stop a scraper or an agent pointed at the URL, not a
//  motivated human. Rate limiting is what caps a bill.
// ─────────────────────────────────────────────────────────────

export const ROUND_COUNT = 3;

/** A round is abandoned after this long — stops a stuck tab hanging forever. */
export const ROUND_TIMEOUT_MS = 12_000;

export interface RoundSpec {
  /** Milliseconds for one full left→right→left sweep. */
  period: number;
  /** Centre of the green band, as a fraction of the dial (0 = left). */
  center: number;
  /** Half the band's width, same units. Smaller = harder. */
  halfWidth: number;
}

/**
 * Tuned against human reaction time, which is around 250ms.
 *
 * The first cut had a 173ms window and was unhittable — you cannot react
 * to something that is gone before you've seen it. `windowMs` below is
 * the number that matters, and a test holds it above 250ms.
 *
 * The window is bought by slowing the needle, NOT by fattening the band.
 * A fat band is easy to hit blind: the odds of a random tap landing in
 * the green are exactly the band's width, so widening it invites
 * brute-forcing. A slow needle over a narrow band gives a human a long
 * run-up to anticipate while keeping the blind odds low.
 */
const HALF_WIDTHS = [0.13, 0.11, 0.1];
const PERIODS = [3600, 3200, 2800];

/** mulberry32 — small, fast, and identical in both runtimes. */
function rng(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function roundSpec(seed: number, round: number): RoundSpec {
  // Offsetting by a prime keeps consecutive rounds from correlating.
  const next = rng(seed + round * 7919);
  const halfWidth = HALF_WIDTHS[round] ?? HALF_WIDTHS[HALF_WIDTHS.length - 1];
  return {
    period: PERIODS[round] ?? PERIODS[PERIODS.length - 1],
    // Kept off the ends, where the needle slows and turns around and the
    // band would be far easier to hit than its width suggests.
    center: 0.25 + next() * 0.5,
    halfWidth,
  };
}

/**
 * Needle position at time `t`, as a fraction of the dial.
 * A triangle wave: 0 → 1 → 0, forever.
 */
export function needleAt(period: number, t: number): number {
  const x = (((t % period) + period) % period) / period;
  return x < 0.5 ? x * 2 : 2 - x * 2;
}

export function isHit(spec: RoundSpec, t: number): boolean {
  if (!Number.isFinite(t) || t < 0 || t > ROUND_TIMEOUT_MS) return false;
  return Math.abs(needleAt(spec.period, t) - spec.center) <= spec.halfWidth;
}

/**
 * How long the needle sits inside the green on one crossing, in ms.
 * This is the number that decides whether a person can play the game.
 */
export function windowMs(spec: RoundSpec): number {
  return spec.halfWidth * 2 * (spec.period / 2);
}

/** Odds a blind, randomly-timed tap lands in the green. */
export function blindOdds(spec: RoundSpec): number {
  return spec.halfWidth * 2;
}

/** 0 = dead centre of the band, 1 = right on its edge. */
export function hitOffset(spec: RoundSpec, t: number): number {
  return Math.abs(needleAt(spec.period, t) - spec.center) / spec.halfWidth;
}
