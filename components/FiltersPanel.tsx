"use client";

import type { Aspect, PriceLevel, RankWeights, SortMode } from "@/lib/types";
import { MILES_TO_METERS, WEIGHT_PRESETS } from "@/lib/params";

export interface UiFilters {
  radiusMeters: number;
  priceLevels: PriceLevel[];
  minRating: number;
  minRatingCount: number;
  openNow: boolean;
  aspects: Aspect[];
  sort: SortMode;
  preset: keyof typeof WEIGHT_PRESETS;
  weights: RankWeights;
}

export const DEFAULT_UI_FILTERS: UiFilters = {
  radiusMeters: Math.round(3 * MILES_TO_METERS),
  priceLevels: [],
  minRating: 0,
  minRatingCount: 0,
  openNow: false,
  aspects: [],
  sort: "best",
  preset: "balanced",
  weights: WEIGHT_PRESETS.balanced,
};

const ASPECT_OPTIONS: { id: Aspect; label: string; icon: string }[] = [
  { id: "food", label: "Food", icon: "🍽️" },
  { id: "service", label: "Service", icon: "🛎️" },
  { id: "atmosphere", label: "Atmosphere", icon: "🕯️" },
  { id: "value", label: "Value", icon: "💵" },
];

const SORTS: { id: SortMode; label: string; hint: string }[] = [
  { id: "best", label: "Best match", hint: "Your weighted blend" },
  { id: "closest", label: "Closest", hint: "Pure distance" },
  { id: "top_rated", label: "Top rated", hint: "Trust-adjusted" },
  { id: "best_value", label: "Best value", hint: "Rating vs. price" },
];

const RATINGS = [
  { v: 0, label: "Any" },
  { v: 3.5, label: "3.5+" },
  { v: 4.0, label: "4.0+" },
  { v: 4.5, label: "4.5+" },
  { v: 4.8, label: "4.8+" },
];

const REVIEW_MINS = [
  { v: 0, label: "Any" },
  { v: 50, label: "50+" },
  { v: 200, label: "200+" },
  { v: 1000, label: "1k+" },
];

const PRESETS: { id: keyof typeof WEIGHT_PRESETS; label: string }[] = [
  { id: "balanced", label: "Balanced" },
  { id: "nearest", label: "Nearest" },
  { id: "quality", label: "Best food" },
  { id: "hidden_gems", label: "Hidden gems" },
];

export function FiltersPanel({
  value,
  onChange,
}: {
  value: UiFilters;
  onChange: (patch: Partial<UiFilters>) => void;
}) {
  const miles = value.radiusMeters / MILES_TO_METERS;

  const togglePrice = (p: PriceLevel) => {
    const has = value.priceLevels.includes(p);
    onChange({
      priceLevels: has
        ? value.priceLevels.filter((x) => x !== p)
        : [...value.priceLevels, p].sort() as PriceLevel[],
    });
  };

  const toggleAspect = (a: Aspect) => {
    const has = value.aspects.includes(a);
    onChange({
      aspects: has
        ? value.aspects.filter((x) => x !== a)
        : [...value.aspects, a],
    });
  };

  return (
    <div className="space-y-5 text-sm">
      {/* Sort */}
      <Section title="Sort by">
        <div className="grid grid-cols-2 gap-2">
          {SORTS.map((s) => (
            <button
              key={s.id}
              onClick={() => onChange({ sort: s.id })}
              className={chip(value.sort === s.id)}
            >
              <span className="block font-medium">{s.label}</span>
              <span className="block text-[10px] opacity-60">{s.hint}</span>
            </button>
          ))}
        </div>
      </Section>

      {/* Rate on what you care about */}
      <Section
        title="Rate on"
        hint={value.aspects.length === 0 ? "Overall" : undefined}
      >
        <div className="grid grid-cols-2 gap-2">
          {ASPECT_OPTIONS.map((a) => (
            <button
              key={a.id}
              onClick={() => toggleAspect(a.id)}
              className={`flex items-center gap-1.5 ${pill(value.aspects.includes(a.id))}`}
            >
              <span>{a.icon}</span>
              {a.label}
            </button>
          ))}
        </div>
        <p className="mt-2 text-[11px] text-white/40">
          {value.aspects.length === 0
            ? "Using each place's overall rating."
            : `Quality = ${value.aspects.join(" + ")} only. Service & atmosphere won't drag down a great kitchen.`}
        </p>
      </Section>

      {/* Ranking preset — only meaningful for "Best match" */}
      <Section
        title="Ranking priority"
        hint={value.sort === "best" ? undefined : "Applies to Best match sort"}
      >
        <div className="flex flex-wrap gap-2">
          {PRESETS.map((p) => (
            <button
              key={p.id}
              onClick={() =>
                onChange({ preset: p.id, weights: WEIGHT_PRESETS[p.id] })
              }
              className={pill(value.preset === p.id)}
            >
              {p.label}
            </button>
          ))}
        </div>
        <WeightBars weights={value.weights} />
      </Section>

      {/* Distance */}
      <Section title="Distance" hint={`${miles.toFixed(1)} mi`}>
        <input
          type="range"
          min={0.5}
          max={15}
          step={0.5}
          value={miles}
          onChange={(e) =>
            onChange({
              radiusMeters: Math.round(Number(e.target.value) * MILES_TO_METERS),
            })
          }
          className="w-full accent-brand"
        />
        <div className="flex justify-between text-[10px] text-white/35 mt-1">
          <span>0.5 mi</span>
          <span>15 mi</span>
        </div>
      </Section>

      {/* Price */}
      <Section title="Price" hint={value.priceLevels.length ? undefined : "Any"}>
        <div className="flex gap-2">
          {([1, 2, 3, 4] as PriceLevel[]).map((p) => (
            <button
              key={p}
              onClick={() => togglePrice(p)}
              className={`flex-1 ${pill(value.priceLevels.includes(p))}`}
            >
              {"$".repeat(p)}
            </button>
          ))}
        </div>
      </Section>

      {/* Minimum rating */}
      <Section title="Minimum rating">
        <div className="flex flex-wrap gap-2">
          {RATINGS.map((r) => (
            <button
              key={r.v}
              onClick={() => onChange({ minRating: r.v })}
              className={pill(value.minRating === r.v)}
            >
              {r.label}
            </button>
          ))}
        </div>
      </Section>

      {/* Minimum reviews — kills the "5.0 from 3 reviews" trap */}
      <Section
        title="Minimum reviews"
        hint="Filters out unproven ratings"
      >
        <div className="flex flex-wrap gap-2">
          {REVIEW_MINS.map((r) => (
            <button
              key={r.v}
              onClick={() => onChange({ minRatingCount: r.v })}
              className={pill(value.minRatingCount === r.v)}
            >
              {r.label}
            </button>
          ))}
        </div>
      </Section>

      {/* Open now */}
      <label className="flex items-center justify-between cursor-pointer">
        <span>
          <span className="font-medium">Open now only</span>
          <span className="block text-[11px] text-white/40">
            Don&apos;t send me to a closed door
          </span>
        </span>
        <button
          role="switch"
          aria-checked={value.openNow}
          onClick={() => onChange({ openNow: !value.openNow })}
          className={`relative w-11 h-6 rounded-full transition-colors ${
            value.openNow ? "bg-brand" : "bg-white/15"
          }`}
        >
          <span
            className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white transition-transform ${
              value.openNow ? "translate-x-5" : ""
            }`}
          />
        </button>
      </label>
    </div>
  );
}

function WeightBars({ weights }: { weights: RankWeights }) {
  const total = weights.distance + weights.quality + weights.popularity || 1;
  const rows = [
    { label: "Proximity", v: weights.distance / total, color: "bg-sky-400" },
    { label: "Quality", v: weights.quality / total, color: "bg-emerald-400" },
    { label: "Popularity", v: weights.popularity / total, color: "bg-violet-400" },
  ];
  return (
    <div className="mt-3 space-y-1.5">
      {rows.map((r) => (
        <div key={r.label} className="flex items-center gap-2">
          <span className="w-16 text-[10px] text-white/45">{r.label}</span>
          <div className="flex-1 h-1.5 bg-white/10 rounded-full overflow-hidden">
            <div className={`h-full ${r.color}`} style={{ width: `${r.v * 100}%` }} />
          </div>
          <span className="w-8 text-right text-[10px] text-white/40">
            {Math.round(r.v * 100)}%
          </span>
        </div>
      ))}
    </div>
  );
}

function Section({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <div className="flex items-center justify-between mb-2">
        <h4 className="text-xs font-semibold uppercase tracking-wide text-white/50">
          {title}
        </h4>
        {hint && <span className="text-[11px] text-brand/80">{hint}</span>}
      </div>
      {children}
    </div>
  );
}

function chip(active: boolean): string {
  return `rounded-xl px-3 py-2 text-left border transition-colors ${
    active
      ? "bg-brand/15 border-brand/60 text-white"
      : "bg-white/5 border-white/10 text-white/70 hover:border-white/25"
  }`;
}

function pill(active: boolean): string {
  return `rounded-lg px-3 py-1.5 text-xs font-medium border transition-colors ${
    active
      ? "bg-brand/15 border-brand/60 text-white"
      : "bg-white/5 border-white/10 text-white/60 hover:border-white/25"
  }`;
}
