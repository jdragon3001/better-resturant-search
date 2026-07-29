// ─────────────────────────────────────────────────────────────
//  Cache + queue in front of the review fetch.
//
//  A fetch is ~1-2s, but it hits an undocumented Google endpoint, so:
//    • single-flight — N viewers of one place share one fetch
//    • a global queue — one request at a time, so a page of results
//      can't fire twenty parallel calls at Google
// ─────────────────────────────────────────────────────────────

import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import type { Review } from "../types";
import { scrapeAllReviews } from "./scrape";

const CACHE_DIR = path.join(process.cwd(), ".cache", "reviews");
const TTL_MS = 7 * 24 * 60 * 60 * 1000;

export interface CachedReviews {
  placeId: string;
  fetchedAt: number;
  reviews: Review[];
  complete: boolean;
  reportedTotal: number | null;
}

const inFlight = new Map<string, Promise<CachedReviews>>();
/** Serialises scrapes; each waits on the previous one's tail. */
let queue: Promise<unknown> = Promise.resolve();

export async function getAllReviews(
  placeId: string,
  { force = false }: { force?: boolean } = {},
): Promise<CachedReviews> {
  if (!force) {
    const hit = await readCache(placeId);
    if (hit) return hit;
  }

  const existing = inFlight.get(placeId);
  if (existing) return existing;

  const job = runQueued(async () => {
    // A scrape may have finished while we sat in the queue.
    if (!force) {
      const hit = await readCache(placeId);
      if (hit) return hit;
    }
    const result = await scrapeAllReviews(placeId);
    const entry: CachedReviews = {
      placeId,
      fetchedAt: Date.now(),
      reviews: result.reviews,
      complete: result.complete,
      reportedTotal: result.reportedTotal,
    };
    // Don't cache an empty result — that's a failed scrape, not a
    // restaurant with no reviews. Retry next time instead.
    if (entry.reviews.length > 0) await writeCache(entry);
    return entry;
  }).finally(() => inFlight.delete(placeId));

  inFlight.set(placeId, job);
  return job;
}

export async function peekCache(placeId: string): Promise<CachedReviews | null> {
  return readCache(placeId);
}

function runQueued<T>(fn: () => Promise<T>): Promise<T> {
  const run = queue.then(fn, fn);
  queue = run.catch(() => {});
  return run;
}

// ── disk ───────────────────────────────────────────────────

function cachePath(placeId: string): string {
  // Place ids are URL-safe base64-ish; keep the filename tame anyway.
  const safe = placeId.replace(/[^a-zA-Z0-9_-]/g, "_");
  return path.join(CACHE_DIR, `${safe}.json`);
}

async function readCache(placeId: string): Promise<CachedReviews | null> {
  try {
    const raw = await readFile(cachePath(placeId), "utf8");
    const entry = JSON.parse(raw) as CachedReviews;
    if (Date.now() - entry.fetchedAt > TTL_MS) return null;
    if (!Array.isArray(entry.reviews) || entry.reviews.length === 0) return null;
    return entry;
  } catch {
    return null;
  }
}

async function writeCache(entry: CachedReviews): Promise<void> {
  try {
    await mkdir(CACHE_DIR, { recursive: true });
    await writeFile(cachePath(entry.placeId), JSON.stringify(entry), "utf8");
  } catch {
    // Cache is an optimisation; a write failure must not fail the request.
  }
}
