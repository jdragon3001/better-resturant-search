"use client";

import { Clock, Footprints, Info, TriangleAlert } from "lucide-react";
import type { RankedRestaurant } from "@/lib/types";
import { Stars } from "./Stars";
import { AspectChips } from "./Aspects";
import {
  formatCount,
  formatDistance,
  formatWalk,
  markupSnippet,
  priceString,
  titleCase,
} from "@/lib/format";

export const FAIR_RATING_TIP =
  "A 5.0 from 3 reviews isn't as reliable as a 4.6 from 800. We pull barely-reviewed places toward the average so they can't jump the queue on a fluke.";

export function ResultCard({
  item,
  rank,
  onOpen,
}: {
  item: RankedRestaurant;
  rank: number;
  onOpen: () => void;
}) {
  const { restaurant: r, score, match } = item;
  const adjusted = score.adjustedRating;
  const lowTrust = r.ratingCount < 30;

  return (
    <button
      onClick={onOpen}
      className="group w-full text-left rounded-2xl bg-surface hover:border-faint border border-line transition-colors p-4 sm:p-5 animate-fade-in"
    >
      <div className="flex items-start gap-3.5">
        <div className="shrink-0 w-8 h-8 rounded-full bg-brand-tint text-brand grid place-items-center font-bold text-[13px]">
          {rank}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="font-semibold text-[15px] sm:text-base truncate text-fg">
                {r.name}
              </h3>
              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
                <span className="font-medium text-fg">
                  {priceString(r.priceLevel)}
                </span>
                {r.cuisines.slice(0, 3).map((c) => (
                  <span key={c}>{titleCase(c)}</span>
                ))}
                {r.openNow === true && (
                  <span className="inline-flex items-center gap-1 text-good font-medium">
                    <Clock size={11} strokeWidth={2.25} />
                    Open now
                  </span>
                )}
                {r.openNow === false && (
                  <span className="inline-flex items-center gap-1 text-faint">
                    <Clock size={11} strokeWidth={2.25} />
                    Closed
                  </span>
                )}
              </div>
            </div>

            <div className="shrink-0 text-right">
              <div className="text-[13px] font-semibold text-fg">
                {formatDistance(score.distanceMeters)}
              </div>
              <div className="text-[11px] text-faint inline-flex items-center gap-1">
                <Footprints size={10} strokeWidth={2} />
                {formatWalk(score.distanceMeters)}
              </div>
            </div>
          </div>

          {/* rating */}
          <div className="mt-2.5 flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <Stars value={adjusted} />
            <span className="text-sm font-bold text-fg">
              {adjusted.toFixed(1)}
            </span>
            {/* Native `title`, not an InfoTip — the whole card is a
                <button> and a nested one is invalid HTML. */}
            <span
              className="inline-flex items-center gap-1 text-[11px] text-faint underline decoration-dotted decoration-faint/50 underline-offset-2 cursor-help"
              title={FAIR_RATING_TIP}
            >
              <Info size={11} strokeWidth={2} />
              fair rating
            </span>
            {r.rating != null && (
              <span className="text-[11px] text-muted">
                Google says {r.rating.toFixed(1)} from{" "}
                {formatCount(r.ratingCount)} reviews
              </span>
            )}
            {lowTrust && r.rating != null && (
              <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-warn bg-warn-tint rounded px-1.5 py-0.5">
                <TriangleAlert size={10} strokeWidth={2.25} />
                Barely reviewed
              </span>
            )}
          </div>

          {r.aspects && (
            <div className="mt-2.5">
              <AspectChips aspects={r.aspects} highlight={score.qualityBasis} />
            </div>
          )}

          {r.description && (
            <p className="mt-2 text-xs text-faint italic">{r.description}</p>
          )}

          {match && match.reviewSnippets.length > 0 && (
            <div className="mt-3 space-y-1.5">
              {match.reviewSnippets.map((s, i) => (
                <p
                  key={i}
                  className="text-xs text-muted bg-recess rounded-lg px-2.5 py-1.5 leading-relaxed"
                >
                  &ldquo;
                  <span dangerouslySetInnerHTML={markupSnippet(s.snippet)} />
                  &rdquo; <span className="text-faint">— {s.author}</span>
                </p>
              ))}
            </div>
          )}

          <ScoreBar score={score} />
        </div>
      </div>
    </button>
  );
}

function ScoreBar({ score }: { score: RankedRestaurant["score"] }) {
  const parts = [
    {
      label: "How close",
      value: score.components.distance,
      color: "bg-sky-500",
    },
    {
      label: "How good",
      value: score.components.quality,
      color: "bg-emerald-500",
    },
    {
      label: "How well known",
      value: score.components.popularity,
      color: "bg-violet-500",
    },
  ];
  return (
    <div className="mt-3">
      <div className="flex items-center gap-1.5 text-[11px] text-faint mb-1.5">
        <span
          className="inline-flex items-center gap-1 underline decoration-dotted decoration-faint/50 underline-offset-2 cursor-help"
          title="Three things decide the order: how close it is, how good the reviews are, and how many people have been. A full bar means it scores near the top of today's results on that one."
        >
          <Info size={11} strokeWidth={2} />
          Why it ranks here
        </span>
        <span className="ml-auto font-semibold text-muted">
          {score.total.toFixed(0)}/100
        </span>
      </div>
      <div className="flex gap-2">
        {parts.map((p) => (
          <div key={p.label} className="flex-1">
            <div className="h-1.5 rounded-full bg-line overflow-hidden">
              <div
                className={`h-full ${p.color} rounded-full`}
                style={{ width: `${Math.round(p.value * 100)}%` }}
              />
            </div>
            <div className="mt-1 text-[9px] text-faint text-center truncate">
              {p.label}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
