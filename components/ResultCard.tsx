"use client";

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
  const rawDiffers =
    r.rating != null && Math.abs(r.rating - adjusted) >= 0.15;
  const lowTrust = r.ratingCount < 30;

  return (
    <button
      onClick={onOpen}
      className="group w-full text-left rounded-2xl bg-ink-soft/80 hover:bg-ink-softer border border-white/5 hover:border-white/15 transition-colors p-4 sm:p-5 animate-fade-in"
    >
      <div className="flex items-start gap-4">
        {/* rank */}
        <div className="shrink-0 w-9 h-9 rounded-full bg-brand/15 text-brand grid place-items-center font-bold text-sm">
          {rank}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="font-semibold text-[15px] sm:text-base truncate group-hover:text-white">
                {r.name}
              </h3>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-white/50">
                <span className="text-white/70">{priceString(r.priceLevel)}</span>
                {r.cuisines.slice(0, 3).map((c) => (
                  <span key={c} className="text-white/45">
                    {titleCase(c)}
                  </span>
                ))}
                {r.openNow === true && (
                  <span className="text-emerald-400">Open now</span>
                )}
                {r.openNow === false && (
                  <span className="text-white/30">Closed</span>
                )}
              </div>
            </div>

            <div className="shrink-0 text-right">
              <div className="text-[13px] font-medium text-white">
                {formatDistance(score.distanceMeters)}
              </div>
              <div className="text-[11px] text-white/40">
                {formatWalk(score.distanceMeters)}
              </div>
            </div>
          </div>

          {/* ratings row */}
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="inline-flex items-center gap-1.5">
              <Stars value={adjusted} />
              <span className="text-sm font-semibold text-white">
                {adjusted.toFixed(2)}
              </span>
              <span className="text-[11px] text-white/35">trust-adjusted</span>
            </span>
            {r.rating != null && (
              <span className="text-xs text-white/45">
                {rawDiffers ? `raw ${r.rating.toFixed(1)}★ · ` : ""}
                {formatCount(r.ratingCount)} reviews
              </span>
            )}
            {lowTrust && r.rating != null && (
              <span className="text-[10px] uppercase tracking-wide font-semibold text-amber-400/90 bg-amber-400/10 rounded px-1.5 py-0.5">
                Too few reviews
              </span>
            )}
          </div>

          {r.aspects && (
            <div className="mt-2">
              <AspectChips aspects={r.aspects} highlight={score.qualityBasis} />
            </div>
          )}

          {r.description && (
            <p className="mt-2 text-xs text-white/45 italic">{r.description}</p>
          )}

          {/* matched review snippets */}
          {match && match.reviewSnippets.length > 0 && (
            <div className="mt-3 space-y-1.5">
              {match.reviewSnippets.map((s, i) => (
                <p
                  key={i}
                  className="text-xs text-white/60 bg-black/20 rounded-lg px-2.5 py-1.5"
                >
                  <span className="text-white/35">“</span>
                  <span dangerouslySetInnerHTML={markupSnippet(s.snippet)} />
                  <span className="text-white/35">” — {s.author}</span>
                </p>
              ))}
            </div>
          )}

          {/* score breakdown */}
          <ScoreBar score={score} />
        </div>
      </div>
    </button>
  );
}

function ScoreBar({ score }: { score: RankedRestaurant["score"] }) {
  const parts = [
    { label: "Proximity", value: score.components.distance, color: "bg-sky-400" },
    { label: "Quality", value: score.components.quality, color: "bg-emerald-400" },
    { label: "Popularity", value: score.components.popularity, color: "bg-violet-400" },
  ];
  return (
    <div className="mt-3">
      <div className="flex items-center justify-between text-[11px] text-white/40 mb-1">
        <span>Match score</span>
        <span className="font-semibold text-white/70">{score.total.toFixed(0)}/100</span>
      </div>
      <div className="flex gap-1">
        {parts.map((p) => (
          <div key={p.label} className="flex-1" title={`${p.label}: ${(p.value * 100).toFixed(0)}%`}>
            <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
              <div
                className={`h-full ${p.color} rounded-full`}
                style={{ width: `${Math.round(p.value * 100)}%` }}
              />
            </div>
            <div className="mt-1 text-[9px] text-white/35 text-center truncate">
              {p.label}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
