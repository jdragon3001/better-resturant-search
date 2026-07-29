"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Clock,
  ExternalLink,
  Globe,
  Loader2,
  MapPin,
  Phone,
  Search,
  TriangleAlert,
  X,
} from "lucide-react";
import type { Aspect, Restaurant, Review } from "@/lib/types";
import {
  expandQuery,
  highlightAll,
  queryTermGroups,
  textMatchesAll,
  tokenize,
} from "@/lib/text";
import { adjustedRating, haversineMeters } from "@/lib/ranking";
import type { Origin } from "./LocationBar";
import { Stars } from "./Stars";
import { AspectChips } from "./Aspects";
import { InfoTip } from "./InfoTip";
import { FAIR_RATING_TIP } from "./ResultCard";
import { fetchJson } from "@/lib/fetch-json";
import {
  formatCount,
  formatDistance,
  formatWalk,
  markupSnippet,
  priceLabel,
  priceString,
  titleCase,
} from "@/lib/format";

type FullState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "done"; reviews: Review[]; complete: boolean }
  | { status: "error"; message: string };

export function PlaceModal({
  initial,
  origin,
  locationKnown = true,
  qualityBasis,
  onClose,
}: {
  initial: Restaurant;
  /** Where "distance" is measured from. */
  origin: Origin;
  /** Aspects that drove this place's rank; absent when it wasn't ranked. */
  qualityBasis?: Aspect[];
  /**
   * False when the modal was opened straight from the search box, where
   * all we had was a name and a town — there is no honest distance to
   * show until the details land.
   */
  locationKnown?: boolean;
  onClose: () => void;
}) {
  const [place, setPlace] = useState<Restaurant>(initial);
  const [source, setSource] = useState<"google" | "demo">("demo");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reviewQuery, setReviewQuery] = useState("");
  const [full, setFull] = useState<FullState>({ status: "idle" });
  const [located, setLocated] = useState(locationKnown);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetchJson<{ place: Restaurant; source: "google" | "demo" }>(
      `/api/place/${encodeURIComponent(initial.id)}`,
    )
      .then((data) => {
        if (cancelled) return;
        setPlace(data.place);
        setSource(data.source);
        setLocated(true);
      })
      .catch((e) => !cancelled && setError(e instanceof Error ? e.message : String(e)))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [initial.id]);

  const loadAll = useCallback(
    async (signal?: AbortSignal) => {
      setFull({ status: "loading" });
      try {
        const d = await fetchJson<{ reviews?: Review[]; complete?: boolean }>(
          `/api/reviews/${encodeURIComponent(initial.id)}`,
          { signal },
        );
        if (signal?.aborted) return;
        setFull({
          status: "done",
          reviews: d.reviews ?? [],
          complete: !!d.complete,
        });
      } catch (e) {
        if (signal?.aborted) return;
        setFull({
          status: "error",
          message:
            e instanceof Error ? e.message : "Could not load the full reviews.",
        });
      }
    },
    [initial.id],
  );

  // Fetching the whole history takes a second or two, so just do it —
  // no reason to make someone click a button for it.
  useEffect(() => {
    const ac = new AbortController();
    loadAll(ac.signal);
    return () => ac.abort();
  }, [loadAll]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [onClose]);

  const hasFull = full.status === "done" && full.reviews.length > 0;
  const activeReviews = hasFull ? full.reviews : place.reviews;

  const expanded = useMemo(
    () => (reviewQuery.trim() ? expandQuery(tokenize(reviewQuery)) : null),
    [reviewQuery],
  );
  // Highlighting stays generous (any matched word lights up); the filter
  // itself demands every word, so "fried rice" means the dish.
  const groups = useMemo(() => queryTermGroups(reviewQuery), [reviewQuery]);
  const filteredReviews = useMemo(
    () =>
      groups.length
        ? activeReviews.filter((rv) => textMatchesAll(rv.text, groups))
        : activeReviews,
    [activeReviews, groups],
  );

  const adjusted = adjustedRating(place.rating, place.ratingCount);
  const dist = located ? haversineMeters(origin, place.location) : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={place.name}
    >
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" />
      <div
        className="relative w-full sm:max-w-2xl max-h-[92vh] sm:max-h-[88vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-surface border border-line shadow-2xl animate-fade-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 z-10 bg-surface/95 backdrop-blur border-b border-line px-5 sm:px-6 py-4">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <h2 className="text-lg sm:text-xl font-bold truncate text-fg">
                {place.name}
              </h2>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
                <span className="font-semibold text-fg">
                  {priceString(place.priceLevel)}
                </span>
                <span>{priceLabel(place.priceLevel)}</span>
                {place.cuisines.slice(0, 4).map((c) => (
                  <span
                    key={c}
                    className="rounded bg-recess border border-line px-1.5 py-0.5"
                  >
                    {titleCase(c)}
                  </span>
                ))}
              </div>
            </div>
            <button
              onClick={onClose}
              className="shrink-0 w-8 h-8 grid place-items-center rounded-full bg-recess hover:bg-line text-muted hover:text-fg transition-colors"
              aria-label="Close"
            >
              <X size={17} strokeWidth={2.25} />
            </button>
          </div>
        </div>

        <div className="px-5 sm:px-6 py-5 space-y-6">
          <div className="grid grid-cols-3 gap-3">
            <Stat label="Distance">
              <div className="text-base font-semibold text-fg">
                {dist == null ? "—" : formatDistance(dist)}
              </div>
              <div className="text-[11px] text-faint">
                {dist == null ? "working it out…" : formatWalk(dist)}
              </div>
            </Stat>
            <Stat label="Fair rating" tip={FAIR_RATING_TIP}>
              <div className="flex items-center gap-1.5">
                <span className="text-base font-semibold text-fg">
                  {adjusted.toFixed(1)}
                </span>
                <Stars value={adjusted} size={12} />
              </div>
              {place.rating != null && (
                <div className="text-[11px] text-faint">
                  Google: {place.rating.toFixed(1)}
                </div>
              )}
            </Stat>
            <Stat label="Reviews">
              <div className="text-base font-semibold text-fg">
                {formatCount(place.ratingCount)}
              </div>
              <div className="text-[11px] text-faint inline-flex items-center gap-1">
                <Clock size={10} strokeWidth={2} />
                {place.openNow === true
                  ? "Open now"
                  : place.openNow === false
                    ? "Closed"
                    : "Hours unknown"}
              </div>
            </Stat>
          </div>

          {place.aspects && (
            <div>
              <div className="flex items-center gap-1.5 mb-2">
                <h3 className="text-sm font-semibold text-fg">
                  What people praise
                </h3>
                <InfoTip align="left">
                  Google doesn&apos;t publish per-category scores, so these are
                  worked out from the words in the reviews themselves. Treat
                  them as a hint, not a measurement.
                </InfoTip>
              </div>
              <AspectChips
                aspects={place.aspects}
                highlight={qualityBasis}
                size="md"
              />
            </div>
          )}

          {place.rating != null && place.ratingCount < 60 && (
            <p className="flex gap-2 text-xs text-warn bg-warn-tint rounded-xl px-3 py-2.5 leading-relaxed">
              <TriangleAlert size={14} strokeWidth={2} className="shrink-0 mt-px" />
              <span>
                Only {place.ratingCount} people have rated this place, so its{" "}
                {place.rating.toFixed(1)} average could still swing a lot. We
                show {adjusted.toFixed(1)} instead until more people weigh in.
              </span>
            </p>
          )}

          <div className="flex flex-wrap gap-2 text-sm">
            {place.address && (
              <Info icon={MapPin}>{place.address}</Info>
            )}
            {place.phone && <Info icon={Phone}>{place.phone}</Info>}
            {place.website && (
              <LinkOut href={place.website} icon={Globe}>
                Website
              </LinkOut>
            )}
            {place.googleMapsUri && (
              <LinkOut href={place.googleMapsUri} icon={MapPin}>
                Directions
              </LinkOut>
            )}
          </div>

          <ReviewSection
            place={place}
            source={source}
            loading={loading}
            error={error}
            full={full}
            hasFull={hasFull}
            onLoadAll={loadAll}
            reviewQuery={reviewQuery}
            setReviewQuery={setReviewQuery}
            filteredReviews={filteredReviews}
            activeReviews={activeReviews}
            expanded={expanded}
          />

          {source === "google" && (
            <p className="text-[10px] text-faint pt-2 border-t border-line">
              Place data and reviews from Google, shown with author
              attribution.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

function ReviewSection({
  place,
  source,
  loading,
  error,
  full,
  hasFull,
  onLoadAll,
  reviewQuery,
  setReviewQuery,
  filteredReviews,
  activeReviews,
  expanded,
}: {
  place: Restaurant;
  source: "google" | "demo";
  loading: boolean;
  error: string | null;
  full: FullState;
  hasFull: boolean;
  onLoadAll: () => void;
  reviewQuery: string;
  setReviewQuery: (v: string) => void;
  filteredReviews: Review[];
  activeReviews: Review[];
  expanded: Map<string, number> | null;
}) {
  const fetchingFull = full.status === "loading";

  return (
    <div>
      <div className="flex items-center justify-between gap-3 mb-2">
        <h3 className="text-sm font-semibold text-fg">Search the reviews</h3>
        <span className="text-[11px] text-faint shrink-0">
          {loading
            ? "loading…"
            : reviewQuery
              ? `${filteredReviews.length} of ${activeReviews.length} match`
              : `${activeReviews.length} reviews`}
        </span>
      </div>

      <div className="relative">
        <Search
          size={15}
          strokeWidth={2}
          className="absolute left-3 top-1/2 -translate-y-1/2 text-faint pointer-events-none"
        />
        <input
          value={reviewQuery}
          onChange={(e) => setReviewQuery(e.target.value)}
          placeholder='Try "carbonara", "quiet", "good for groups"…'
          className="w-full rounded-xl bg-recess border border-line focus:border-brand outline-none pl-9 pr-3 py-2.5 text-sm text-fg placeholder:text-faint"
        />
      </div>

      {fetchingFull && source === "google" && (
        <p className="mt-2.5 flex items-center gap-2 text-[11px] text-muted">
          <Loader2 size={13} className="animate-spin shrink-0" />
          Fetching all {formatCount(place.ratingCount)} reviews from Google
          Maps…
        </p>
      )}

      {full.status === "error" && source === "google" && (
        <div className="mt-2.5 rounded-xl border border-line bg-recess px-3.5 py-3 text-xs text-muted space-y-2">
          <p className="flex gap-2 text-warn">
            <TriangleAlert size={14} strokeWidth={2} className="shrink-0 mt-px" />
            <span>{full.message}</span>
          </p>
          <p className="leading-relaxed">
            Showing the {activeReviews.length} reviews Google&apos;s official
            API allows instead.
          </p>
          <button
            onClick={onLoadAll}
            className="text-brand font-medium hover:underline"
          >
            Try again
          </button>
        </div>
      )}

      {hasFull && full.status === "done" && (
        <p className="mt-2 text-[11px] text-good">
          {full.complete
            ? `Showing all ${activeReviews.length} reviews, newest first.`
            : `Showing the ${activeReviews.length} most recent reviews of ${formatCount(place.ratingCount)}.`}
        </p>
      )}

      <div className="mt-3 space-y-2.5">
        {error && <p className="text-sm text-bad">{error}</p>}
        {!error && filteredReviews.length === 0 && !loading && (
          <p className="text-sm text-faint">
            {reviewQuery
              ? "No reviews mention that. Try another word."
              : "No reviews available."}
          </p>
        )}
        {filteredReviews.map((rv, i) => (
          <ReviewRow key={`${rv.author}-${i}`} review={rv} expanded={expanded} />
        ))}
        {fetchingFull && (
          <p className="flex items-center justify-center gap-2 py-4 text-xs text-muted">
            <Loader2 size={14} className="animate-spin shrink-0" />
            Loading more reviews…
          </p>
        )}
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
    <div className="rounded-xl bg-recess border border-line px-3.5 py-3">
      <div className="flex items-center justify-between gap-3 mb-1.5">
        <span className="text-sm font-medium text-fg truncate">
          {review.author}
        </span>
        <div className="flex items-center gap-2 shrink-0">
          <Stars value={review.rating} size={11} />
          {review.relativeTime && (
            <span className="text-[11px] text-faint">
              {review.relativeTime}
            </span>
          )}
        </div>
      </div>
      {review.text ? (
        <p
          className="text-[13px] leading-relaxed text-muted whitespace-pre-line"
          dangerouslySetInnerHTML={markupSnippet(html)}
        />
      ) : (
        <p className="text-[13px] italic text-faint">Rating only, no comment.</p>
      )}
    </div>
  );
}

function Stat({
  label,
  tip,
  children,
}: {
  label: string;
  tip?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-xl bg-recess border border-line px-3 py-2.5">
      <div className="flex items-center gap-1 mb-1">
        <span className="text-[10px] uppercase tracking-wide text-faint">
          {label}
        </span>
        {tip && <InfoTip align="left" size={11}>{tip}</InfoTip>}
      </div>
      {children}
    </div>
  );
}

function Info({
  icon: Icon,
  children,
}: {
  icon: typeof MapPin;
  children: React.ReactNode;
}) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-lg bg-recess border border-line px-3 py-1.5 text-xs text-muted">
      <Icon size={13} strokeWidth={1.75} className="shrink-0" />
      {children}
    </span>
  );
}

function LinkOut({
  href,
  icon: Icon,
  children,
}: {
  href: string;
  icon: typeof MapPin;
  children: React.ReactNode;
}) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-1.5 rounded-lg bg-recess border border-line hover:border-faint px-3 py-1.5 text-xs font-medium text-brand transition-colors"
    >
      <Icon size={13} strokeWidth={1.75} />
      {children}
      <ExternalLink size={11} strokeWidth={2} className="text-faint" />
    </a>
  );
}
