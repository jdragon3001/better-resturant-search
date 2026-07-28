"use client";

import { useEffect, useMemo, useState } from "react";
import type { RankedRestaurant, Restaurant, Review } from "@/lib/types";
import {
  expandQuery,
  highlightAll,
  textMatches,
  tokenize,
} from "@/lib/text";
import { adjustedRating } from "@/lib/ranking";
import { Stars } from "./Stars";
import { AspectChips } from "./Aspects";
import {
  formatCount,
  formatDistance,
  formatWalk,
  markupSnippet,
  priceLabel,
  priceString,
  titleCase,
} from "@/lib/format";

export function PlaceModal({
  item,
  onClose,
}: {
  item: RankedRestaurant;
  onClose: () => void;
}) {
  const initial = item.restaurant;
  const [place, setPlace] = useState<Restaurant>(initial);
  const [source, setSource] = useState<"google" | "demo">("demo");
  const [loading, setLoading] = useState(!initial.reviewsAreComplete);
  const [error, setError] = useState<string | null>(null);
  const [reviewQuery, setReviewQuery] = useState("");

  useEffect(() => {
    // Always refetch to guarantee we have the fullest available review
    // set (demo already ships complete; Google returns up to 5).
    let cancelled = false;
    setLoading(true);
    fetch(`/api/place/${encodeURIComponent(initial.id)}`)
      .then((r) => r.json())
      .then((data) => {
        if (cancelled) return;
        if (data.error) {
          setError(data.error);
        } else {
          setPlace(data.place);
          setSource(data.source);
        }
      })
      .catch((e) => !cancelled && setError(String(e)))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [initial.id]);

  // Lock body scroll + escape to close.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [onClose]);

  const expanded = useMemo(
    () => (reviewQuery.trim() ? expandQuery(tokenize(reviewQuery)) : null),
    [reviewQuery],
  );

  const filteredReviews = useMemo(() => {
    if (!expanded) return place.reviews;
    return place.reviews.filter((rv) => textMatches(rv.text, expanded));
  }, [place.reviews, expanded]);

  const adjusted = adjustedRating(place.rating, place.ratingCount);
  const dist = item.score.distanceMeters;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" />
      <div
        className="relative w-full sm:max-w-2xl max-h-[92vh] sm:max-h-[88vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-ink-soft border border-white/10 animate-fade-in"
        onClick={(e) => e.stopPropagation()}
      >
        {/* header */}
        <div className="sticky top-0 z-10 bg-ink-soft/95 backdrop-blur border-b border-white/10 px-5 sm:px-6 py-4">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <h2 className="text-lg sm:text-xl font-bold truncate">{place.name}</h2>
              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-white/50">
                <span className="text-white/75">{priceString(place.priceLevel)}</span>
                <span>{priceLabel(place.priceLevel)}</span>
                {place.cuisines.slice(0, 4).map((c) => (
                  <span key={c} className="rounded bg-white/5 px-1.5 py-0.5">
                    {titleCase(c)}
                  </span>
                ))}
              </div>
            </div>
            <button
              onClick={onClose}
              className="shrink-0 w-8 h-8 grid place-items-center rounded-full bg-white/10 hover:bg-white/20 text-white/70"
              aria-label="Close"
            >
              ✕
            </button>
          </div>
        </div>

        <div className="px-5 sm:px-6 py-5 space-y-6">
          {/* key stats */}
          <div className="grid grid-cols-3 gap-3">
            <Stat label="Distance">
              <div className="text-base font-semibold">{formatDistance(dist)}</div>
              <div className="text-[11px] text-white/40">{formatWalk(dist)}</div>
            </Stat>
            <Stat label="Trust-adjusted">
              <div className="flex items-center gap-1.5">
                <span className="text-base font-semibold">{adjusted.toFixed(2)}</span>
                <Stars value={adjusted} size={12} />
              </div>
              {place.rating != null && (
                <div className="text-[11px] text-white/40">
                  raw {place.rating.toFixed(1)}★
                </div>
              )}
            </Stat>
            <Stat label="Reviews">
              <div className="text-base font-semibold">
                {formatCount(place.ratingCount)}
              </div>
              <div className="text-[11px] text-white/40">
                {place.openNow === true
                  ? "Open now"
                  : place.openNow === false
                    ? "Closed"
                    : "Hours n/a"}
              </div>
            </Stat>
          </div>

          {/* aspect ratings */}
          {place.aspects && (
            <div>
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-sm font-semibold">Ratings by category</h3>
                {!place.reviewsAreComplete && (
                  <span className="text-[11px] text-white/40">
                    inferred from reviews
                  </span>
                )}
              </div>
              <AspectChips
                aspects={place.aspects}
                highlight={item.score.qualityBasis}
                size="md"
              />
            </div>
          )}

          {/* why trust-adjusted */}
          {place.rating != null && place.ratingCount < 60 && (
            <p className="text-xs text-amber-300/90 bg-amber-400/10 rounded-xl px-3 py-2">
              This place has only {place.ratingCount} review
              {place.ratingCount === 1 ? "" : "s"}, so its {place.rating.toFixed(1)}★
              average isn&apos;t proven yet. We show a trust-adjusted{" "}
              {adjusted.toFixed(2)}★ that pulls sparse ratings toward the norm.
            </p>
          )}

          {/* contact / links */}
          <div className="flex flex-wrap gap-2 text-sm">
            {place.address && <Info>{place.address}</Info>}
            {place.phone && <Info>{place.phone}</Info>}
            {place.website && (
              <a
                href={place.website}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-lg bg-white/5 hover:bg-white/10 px-3 py-1.5 text-brand"
              >
                Website ↗
              </a>
            )}
            {place.googleMapsUri && (
              <a
                href={place.googleMapsUri}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-lg bg-white/5 hover:bg-white/10 px-3 py-1.5 text-white/70"
              >
                Directions ↗
              </a>
            )}
          </div>

          {/* review search */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-sm font-semibold">Search the reviews</h3>
              <span className="text-[11px] text-white/40">
                {loading
                  ? "loading…"
                  : `${filteredReviews.length}/${place.reviews.length} shown`}
              </span>
            </div>
            <input
              value={reviewQuery}
              onChange={(e) => setReviewQuery(e.target.value)}
              placeholder='Try "carbonara", "quiet", "good for groups"…'
              className="w-full rounded-xl bg-black/30 border border-white/10 focus:border-brand/60 outline-none px-3.5 py-2.5 text-sm placeholder:text-white/30"
            />

            {!place.reviewsAreComplete && (
              <p className="mt-2 text-[11px] text-white/40">
                Google exposes at most 5 reviews per place through its API, so
                this is a sample — not the full review history.
              </p>
            )}

            <div className="mt-3 space-y-3">
              {error && <p className="text-sm text-red-400">{error}</p>}
              {!error && filteredReviews.length === 0 && !loading && (
                <p className="text-sm text-white/45">
                  {reviewQuery
                    ? "No reviews mention that. Try another word."
                    : "No reviews available."}
                </p>
              )}
              {filteredReviews.map((rv, i) => (
                <ReviewRow key={i} review={rv} expanded={expanded} />
              ))}
            </div>
          </div>

          {source === "google" && (
            <p className="text-[10px] text-white/30 pt-2 border-t border-white/5">
              Place data &amp; reviews from Google. Reviews shown with author
              attribution per Google&apos;s terms.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

function ReviewRow({
  review,
  expanded,
}: {
  review: Review;
  expanded: Map<string, number> | null;
}) {
  const html = expanded ? highlightAll(review.text, expanded) : review.text;
  return (
    <div className="rounded-xl bg-black/20 border border-white/5 px-3.5 py-3">
      <div className="flex items-center justify-between mb-1.5">
        <span className="text-sm font-medium text-white/85">{review.author}</span>
        <div className="flex items-center gap-2">
          <Stars value={review.rating} size={11} />
          {review.relativeTime && (
            <span className="text-[11px] text-white/35">{review.relativeTime}</span>
          )}
        </div>
      </div>
      <p
        className="text-[13px] leading-relaxed text-white/70"
        dangerouslySetInnerHTML={markupSnippet(html)}
      />
    </div>
  );
}

function Stat({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl bg-black/20 border border-white/5 px-3 py-2.5">
      <div className="text-[10px] uppercase tracking-wide text-white/35 mb-1">
        {label}
      </div>
      {children}
    </div>
  );
}

function Info({ children }: { children: React.ReactNode }) {
  return (
    <span className="rounded-lg bg-white/5 px-3 py-1.5 text-white/60">
      {children}
    </span>
  );
}
