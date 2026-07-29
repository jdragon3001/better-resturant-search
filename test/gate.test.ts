import { describe, it, expect, vi, afterEach } from "vitest";
import { newChallenge, solveChallenge, isVerified } from "@/lib/gate";
import {
  ROUND_COUNT,
  isHit,
  needleAt,
  roundSpec,
  hitOffset,
  windowMs,
  blindOdds,
} from "@/lib/gate-dial";

function req(token?: string): Request {
  return new Request("http://x/api/search", {
    headers: token ? { "x-gate": token } : {},
  });
}

/**
 * Play a round honestly: sweep forward in 1ms steps and stop somewhere
 * inside the green, `offset` of the way out from its centre.
 */
function play(seed: number, round: number, offset = 0.5): number {
  const spec = roundSpec(seed, round);
  for (let t = 1; t < spec.period; t++) {
    const d = Math.abs(needleAt(spec.period, t) - spec.center) / spec.halfWidth;
    if (d <= offset) return t;
  }
  throw new Error("never entered the band");
}

/**
 * A time genuinely outside the green. The needle crosses every position
 * twice per sweep, so nudging a hit by half a period lands back inside
 * the band as often as not — search for a real miss instead.
 */
function miss(seed: number, round: number): number {
  const spec = roundSpec(seed, round);
  for (let t = 1; t < spec.period; t++) {
    if (Math.abs(needleAt(spec.period, t) - spec.center) > spec.halfWidth * 2) {
      return t;
    }
  }
  throw new Error("no miss found");
}

/** Solving takes real seconds, so the timing floor needs real time to pass. */
function afterPlaying(taps: number[]) {
  vi.setSystemTime(Date.now() + taps.reduce((a, b) => a + b, 0) + 200);
}

afterEach(() => vi.useRealTimers());

describe("dial geometry", () => {
  it("sweeps 0 → 1 → 0 and stays in range", () => {
    const p = 1000;
    expect(needleAt(p, 0)).toBeCloseTo(0);
    expect(needleAt(p, 500)).toBeCloseTo(1);
    expect(needleAt(p, 1000)).toBeCloseTo(0);
    for (let t = 0; t < 3000; t += 7) {
      const v = needleAt(p, t);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
    }
  });

  it("keeps the band off the ends, where the needle turns around", () => {
    for (let seed = 1; seed < 200; seed++) {
      for (let r = 0; r < ROUND_COUNT; r++) {
        const s = roundSpec(seed, r);
        expect(s.center - s.halfWidth).toBeGreaterThan(0);
        expect(s.center + s.halfWidth).toBeLessThan(1);
      }
    }
  });

  // The bug this locks down: the first cut left the green open for
  // 173ms against a ~250ms human reaction time, so it could not be hit
  // reactively at all. Playability is a number, so assert the number.
  it("leaves the green open longer than a human reaction takes", () => {
    for (let seed = 1; seed < 50; seed++) {
      for (let r = 0; r < ROUND_COUNT; r++) {
        expect(windowMs(roundSpec(seed, r))).toBeGreaterThan(250);
      }
    }
  });

  // ...but not so wide that tapping blind gets you in. Buying the window
  // with a slower needle keeps these odds low; a fatter band would not.
  it("stays hard to beat with blind, randomly-timed taps", () => {
    const odds = Array.from({ length: ROUND_COUNT }, (_, r) =>
      blindOdds(roundSpec(1234, r)),
    ).reduce((a, b) => a * b, 1);
    expect(odds).toBeLessThan(0.02);
  });

  it("gets harder each round", () => {
    const w = Array.from({ length: ROUND_COUNT }, (_, r) => roundSpec(42, r).halfWidth);
    expect(w).toEqual([...w].sort((a, b) => b - a));
    expect(w[ROUND_COUNT - 1]).toBeLessThan(w[0]);
  });

  it("is deterministic — server and browser agree", () => {
    expect(roundSpec(12345, 1)).toEqual(roundSpec(12345, 1));
    expect(roundSpec(12345, 1)).not.toEqual(roundSpec(54321, 1));
  });

  it("rejects taps outside the band", () => {
    const spec = roundSpec(7, 0);
    const miss = (spec.center + spec.halfWidth * 3) % 1;
    // Find a time when the needle sits well clear of the green.
    for (let t = 1; t < spec.period; t++) {
      if (Math.abs(needleAt(spec.period, t) - miss) < 0.001) {
        expect(isHit(spec, t)).toBe(false);
        return;
      }
    }
  });
});

describe("gate", () => {
  it("issues a token for three honest hits", () => {
    vi.useFakeTimers();
    const { seed, challenge } = newChallenge();
    const taps = [play(seed, 0), play(seed, 1), play(seed, 2)];
    afterPlaying(taps);

    const token = solveChallenge(challenge, taps);
    expect(token).toBeTruthy();
    expect(isVerified(req(token!))).toBe(true);
  });

  it("rejects a miss on any single round", () => {
    vi.useFakeTimers();
    const { seed, challenge } = newChallenge();
    const taps = [play(seed, 0), play(seed, 1), play(seed, 2)];
    afterPlaying(taps);

    for (let i = 0; i < ROUND_COUNT; i++) {
      const bad = [...taps];
      bad[i] = miss(seed, i);
      expect(isHit(roundSpec(seed, i), bad[i])).toBe(false);
      expect(solveChallenge(challenge, bad)).toBeNull();
    }
  });

  it("rejects the wrong number of taps", () => {
    vi.useFakeTimers();
    const { seed, challenge } = newChallenge();
    const taps = [play(seed, 0), play(seed, 1), play(seed, 2)];
    afterPlaying(taps);
    expect(solveChallenge(challenge, taps.slice(0, 2))).toBeNull();
    expect(solveChallenge(challenge, [...taps, 500])).toBeNull();
    expect(solveChallenge(challenge, "nope")).toBeNull();
  });

  it("rejects taps for a different seed's rounds", () => {
    vi.useFakeTimers();
    const a = newChallenge();
    const b = newChallenge();
    const taps = [play(b.seed, 0), play(b.seed, 1), play(b.seed, 2)];
    afterPlaying(taps);
    // Overwhelmingly likely to miss; assert the pairing, not luck.
    const rightAnswers = taps.every((t, i) => isHit(roundSpec(a.seed, i), t));
    if (!rightAnswers) expect(solveChallenge(a.challenge, taps)).toBeNull();
  });

  // A solver that reads gate-dial.ts computes the exact midpoint of each
  // band. No hand does that three times running.
  it("rejects machine-perfect centre hits", () => {
    vi.useFakeTimers();
    const { seed, challenge } = newChallenge();
    const taps = [play(seed, 0, 0.01), play(seed, 1, 0.01), play(seed, 2, 0.01)];
    expect(taps.every((t, i) => hitOffset(roundSpec(seed, i), t) < 0.08)).toBe(true);
    afterPlaying(taps);
    expect(solveChallenge(challenge, taps)).toBeNull();
  });

  // A script can compute the answer instantly. It still has to sit out
  // the seconds a real player would have spent.
  it("rejects a solve posted faster than it could be played", () => {
    vi.useFakeTimers();
    const { seed, challenge } = newChallenge();
    const taps = [play(seed, 0), play(seed, 1), play(seed, 2)];
    // No time advanced — posted the instant the challenge was issued.
    expect(solveChallenge(challenge, taps)).toBeNull();
  });

  it("rejects taps beyond the round timeout", () => {
    vi.useFakeTimers();
    const { seed, challenge } = newChallenge();
    const spec = roundSpec(seed, 0);
    // A time that lands in the band, but far too late to be this round.
    const late = play(seed, 0) + spec.period * 40;
    const taps = [late, play(seed, 1), play(seed, 2)];
    afterPlaying(taps);
    expect(solveChallenge(challenge, taps)).toBeNull();
  });

  it("rejects a missing, empty, or garbage token", () => {
    expect(isVerified(req())).toBe(false);
    expect(isVerified(req(""))).toBe(false);
    expect(isVerified(req("nonsense"))).toBe(false);
    expect(isVerified(req("a.b"))).toBe(false);
  });

  it("rejects a token whose payload was edited", () => {
    vi.useFakeTimers();
    const { seed, challenge } = newChallenge();
    const taps = [play(seed, 0), play(seed, 1), play(seed, 2)];
    afterPlaying(taps);
    const token = solveChallenge(challenge, taps)!;
    const [, sig] = token.split(".");
    const forged = Buffer.from(
      JSON.stringify({ exp: Date.now() + 10_000_000 }),
    ).toString("base64url");
    expect(isVerified(req(`${forged}.${sig}`))).toBe(false);
  });

  // Challenge and token are both signed blobs. Without domain separation
  // you could skip the dial by replaying the one you were just handed.
  it("will not accept a challenge as an access token", () => {
    const { challenge } = newChallenge();
    expect(isVerified(req(challenge))).toBe(false);
  });

  it("rejects an expired challenge", () => {
    const stale = Buffer.from(
      JSON.stringify({ seed: 1, issued: 0, exp: Date.now() - 1 }),
    ).toString("base64url");
    expect(solveChallenge(`${stale}.whatever`, [1, 2, 3])).toBeNull();
  });
});
