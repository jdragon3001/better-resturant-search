/**
 * Manual end-to-end check against a running `npm run dev`.
 * Not part of the suite — run with:  npx vitest run test/live-gate.manual.ts
 */
import { describe, it, expect } from "vitest";
import { ROUND_COUNT, needleAt, roundSpec } from "@/lib/gate-dial";

const BASE = "http://localhost:3000";
const SEARCH = { lat: 37.78, lng: -122.4, query: "tacos" };

/** Tap somewhere inside the green, `offset` of the way out from centre. */
function play(seed: number, round: number, offset: number): number {
  const s = roundSpec(seed, round);
  for (let t = 1; t < s.period; t++) {
    if (Math.abs(needleAt(s.period, t) - s.center) / s.halfWidth <= offset) return t;
  }
  throw new Error("no hit");
}

/**
 * A time that genuinely sits outside the green.
 *
 * Not `t + period/2` — the needle crosses every position twice per
 * sweep, so an offset guess lands back inside the band as often as not.
 * Search for a real miss and assert it before using it.
 */
function miss(seed: number, round: number): number {
  const s = roundSpec(seed, round);
  for (let t = 1; t < s.period; t++) {
    if (Math.abs(needleAt(s.period, t) - s.center) > s.halfWidth * 2) return t;
  }
  throw new Error("no miss found");
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function challenge() {
  const r = await fetch(`${BASE}/api/captcha`, { cache: "no-store" });
  return (await r.json()) as { seed: number; challenge: string };
}

async function solve(ch: string, taps: number[]) {
  const r = await fetch(`${BASE}/api/captcha`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ challenge: ch, taps }),
  });
  return { status: r.status, body: await r.json() };
}

async function search(token?: string) {
  const r = await fetch(`${BASE}/api/search`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { "x-gate": token } : {}),
    },
    body: JSON.stringify(SEARCH),
  });
  return r.status;
}

// Needs `npm run dev`. Skips itself rather than failing the suite for
// anyone who just runs the tests.
const serverUp = await fetch(`${BASE}/api/config`)
  .then((r) => r.ok)
  .catch(() => false);

describe.skipIf(!serverUp)("live gate", () => {
  // A leftover dev server from an older build rejects everything, which
  // makes every "rejects X" test below pass for entirely the wrong
  // reason. Refuse to run unless we're talking to this build.
  it("is talking to a server running this code", async () => {
    const c = await challenge();
    expect(typeof c.seed, "no seed — stale server on this port?").toBe("number");
    expect(typeof c.challenge).toBe("string");
  });

  it("blocks search until the dial is beaten, then allows it", async () => {
    expect(await search()).toBe(401);
    expect(await search("forged.token")).toBe(401);

    const { seed, challenge: ch } = await challenge();
    // A human hits off-centre and spends the real seconds doing it.
    const taps = Array.from({ length: ROUND_COUNT }, (_, i) => play(seed, i, 0.55));
    await sleep(taps.reduce((a, b) => a + b, 0) + 250);

    const { status, body } = await solve(ch, taps);
    expect(status).toBe(200);
    expect(await search(body.token)).toBe(200);
  }, 30_000);

  it("rejects an instant solve (no time to have played)", async () => {
    const { seed, challenge: ch } = await challenge();
    const taps = Array.from({ length: ROUND_COUNT }, (_, i) => play(seed, i, 0.55));
    const { status } = await solve(ch, taps); // posted immediately
    expect(status).toBe(400);
  }, 30_000);

  it("rejects machine-perfect centre hits even after waiting", async () => {
    const { seed, challenge: ch } = await challenge();
    const taps = Array.from({ length: ROUND_COUNT }, (_, i) => play(seed, i, 0.01));
    await sleep(taps.reduce((a, b) => a + b, 0) + 250);
    const { status } = await solve(ch, taps);
    expect(status).toBe(400);
  }, 30_000);

  it("rejects a missed round", async () => {
    const { seed, challenge: ch } = await challenge();
    const taps = Array.from({ length: ROUND_COUNT }, (_, i) => play(seed, i, 0.55));
    taps[1] = miss(seed, 1);
    await sleep(taps.reduce((a, b) => a + b, 0) + 250);
    const { status } = await solve(ch, taps);
    expect(status).toBe(400);
  }, 30_000);
});
