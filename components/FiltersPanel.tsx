"use client";

import {
  Award,
  Coins,
  Navigation,
  Sparkles,
  Star,
  Wallet,
} from "lucide-react";
import type { Aspect, PriceLevel, RankWeights, SortMode } from "@/lib/types";
import { MILES_TO_METERS, WEIGHT_PRESETS } from "@/lib/params";
import { ASPECT_META } from "./Aspects";
import { InfoTip } from "./InfoTip";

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

const ASPECT_ORDER: Aspect[] = ["food", "service", "atmosphere", "value"];

const SORTS: {
  id: SortMode;
  label: string;
  hint: string;
  icon: typeof Award;
}[] = [
  {
    id: "best",
    label: "Best overall",
    hint: "Distance + rating + popularity",
    icon: Sparkles,
  },
  { id: "closest", label: "Nearest", hint: "Shortest trip", icon: Navigation },
  {
    id: "top_rated",
    label: "Highest rated",
    hint: "Best reviews, any distance",
    icon: Award,
  },
  {
    id: "best_value",
    label: "Best for the price",
    hint: "Great food, cheaper",
    icon: Coins,
  },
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
  { v: 1000, label: "1,000+" },
];

const PRESETS: {
  id: keyof typeof WEIGHT_PRESETS;
  label: string;
  hint: string;
}[] = [
  { id: "balanced", label: "A bit of everything", hint: "The default mix" },
  { id: "nearest", label: "Keep it close", hint: "Distance counts most" },
  { id: "quality", label: "Best food wins", hint: "Rating counts most" },
  {
    id: "hidden_gems",
    label: "Hidden gems",
    hint: "Great but not yet famous",
  },
];

const PRICE_LABELS: Record<number, string> = {
  1: "Cheap",
  2: "Mid",
  3: "Pricey",
  4: "Splurge",
};

export function FiltersPanel({
  value,
  onChange,
}: {
  value: UiFilters;
  onChange: (patch: Partial<UiFilters>) => void;
}) {
  const miles = value.radiusMeters / MILES_TO_METERS;
  const presetApplies = value.sort === "best";

  const togglePrice = (p: PriceLevel) => {
    const has = value.priceLevels.includes(p);
    onChange({
      priceLevels: (has
        ? value.priceLevels.filter((x) => x !== p)
        : [...value.priceLevels, p].sort()) as PriceLevel[],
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
    <div className="space-y-6 text-sm">
      <Section
        title="Order results by"
        tip="Changes which restaurant lands at the top. It never hides anything — use the filters below for that."
      >
        <div className="grid grid-cols-2 gap-2">
          {SORTS.map((s) => {
            const on = value.sort === s.id;
            const Icon = s.icon;
            return (
              <button
                key={s.id}
                onClick={() => onChange({ sort: s.id })}
                aria-pressed={on}
                className={`rounded-xl px-3 py-2.5 text-left border transition-colors ${
                  on
                    ? "bg-brand-tint border-brand text-fg"
                    : "bg-recess border-line text-muted hover:border-faint"
                }`}
              >
                <span className="flex items-center gap-1.5 font-medium text-[13px]">
                  <Icon size={13} strokeWidth={2} />
                  {s.label}
                </span>
                <span className="block mt-0.5 text-[10px] text-faint leading-tight">
                  {s.hint}
                </span>
              </button>
            );
          })}
        </div>
      </Section>

      <Section
        title="Judge places by"
        badge={value.aspects.length === 0 ? "Everything" : undefined}
        tip="Pick what you actually care about. Choose Food only and a noisy room or slow service won't drag down a great kitchen."
      >
        <div className="grid grid-cols-2 gap-2">
          {ASPECT_ORDER.map((id) => {
            const { label, icon: Icon } = ASPECT_META[id];
            const on = value.aspects.includes(id);
            return (
              <button
                key={id}
                onClick={() => toggleAspect(id)}
                aria-pressed={on}
                className={`flex items-center gap-1.5 ${pill(on)}`}
              >
                <Icon size={13} strokeWidth={1.75} />
                {label}
              </button>
            );
          })}
        </div>
        <p className="mt-2 text-[11px] text-faint leading-relaxed">
          {value.aspects.length === 0
            ? "Using each place's overall star rating."
            : `Scoring on ${value.aspects
                .map((a) => ASPECT_META[a].label.toLowerCase())
                .join(" and ")} only.`}
        </p>
      </Section>

      <Section
        title="What matters most"
        badge={presetApplies ? undefined : "Best overall only"}
        tip="Sets the recipe behind the Best overall order — how much weight distance, rating, and popularity each get."
        dim={!presetApplies}
      >
        <div className="grid grid-cols-2 gap-2">
          {PRESETS.map((p) => {
            const on = value.preset === p.id;
            return (
              <button
                key={p.id}
                onClick={() =>
                  onChange({ preset: p.id, weights: WEIGHT_PRESETS[p.id] })
                }
                aria-pressed={on}
                className={`rounded-lg px-2.5 py-2 text-left border text-[12px] transition-colors ${
                  on
                    ? "bg-brand-tint border-brand text-fg"
                    : "bg-recess border-line text-muted hover:border-faint"
                }`}
              >
                <span className="block font-medium leading-tight">
                  {p.label}
                </span>
                <span className="block mt-0.5 text-[10px] text-faint leading-tight">
                  {p.hint}
                </span>
              </button>
            );
          })}
        </div>
        <WeightBars weights={value.weights} />
      </Section>

      <Section title="How far you'll go" badge={`${miles.toFixed(1)} miles`}>
        <input
          type="range"
          min={0.5}
          max={15}
          step={0.5}
          value={miles}
          aria-label="Maximum distance in miles"
          onChange={(e) =>
            onChange({
              radiusMeters: Math.round(
                Number(e.target.value) * MILES_TO_METERS,
              ),
            })
          }
          className="w-full accent-brand"
        />
        <div className="flex justify-between text-[10px] text-faint mt-1">
          <span>Half a mile</span>
          <span>15 miles</span>
        </div>
      </Section>

      <Section
        title="Price"
        badge={value.priceLevels.length ? undefined : "Any"}
        tip="Google's own price bracket for the restaurant. Pick more than one if you're flexible."
      >
        <div className="grid grid-cols-4 gap-2">
          {([1, 2, 3, 4] as PriceLevel[]).map((p) => {
            const on = value.priceLevels.includes(p);
            return (
              <button
                key={p}
                onClick={() => togglePrice(p)}
                aria-pressed={on}
                className={`${pill(on)} flex flex-col items-center gap-0.5 py-1.5`}
              >
                <span className="font-semibold">{"$".repeat(p)}</span>
                <span className="text-[9px] text-faint">{PRICE_LABELS[p]}</span>
              </button>
            );
          })}
        </div>
      </Section>

      <Section
        title="Hide anything rated under"
        tip="A straight cut-off on the star rating Google shows."
      >
        <div className="flex flex-wrap gap-2">
          {RATINGS.map((r) => (
            <button
              key={r.v}
              onClick={() => onChange({ minRating: r.v })}
              aria-pressed={value.minRating === r.v}
              className={`${pill(value.minRating === r.v)} inline-flex items-center gap-1`}
            >
              {r.v > 0 && <Star size={11} strokeWidth={2} />}
              {r.label}
            </button>
          ))}
        </div>
      </Section>

      <Section
        title="Hide places with fewer than"
        tip="A 5.0 from three reviews proves nothing. Requiring more reviews leaves only places enough people have actually judged."
      >
        <div className="flex flex-wrap gap-2">
          {REVIEW_MINS.map((r) => (
            <button
              key={r.v}
              onClick={() => onChange({ minRatingCount: r.v })}
              aria-pressed={value.minRatingCount === r.v}
              className={pill(value.minRatingCount === r.v)}
            >
              {r.v === 0 ? "Any" : `${r.label} reviews`}
            </button>
          ))}
        </div>
      </Section>

      <label className="flex items-center justify-between gap-3 cursor-pointer pt-1">
        <span>
          <span className="font-medium text-fg">Open right now</span>
          <span className="block text-[11px] text-faint">
            Don&apos;t send me to a closed door
          </span>
        </span>
        <button
          role="switch"
          aria-checked={value.openNow}
          aria-label="Only show places open right now"
          onClick={() => onChange({ openNow: !value.openNow })}
          className={`relative shrink-0 w-11 h-6 rounded-full transition-colors ${
            value.openNow ? "bg-brand" : "bg-line"
          }`}
        >
          <span
            className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform ${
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
    { label: "How close", v: weights.distance / total, color: "bg-sky-500" },
    { label: "How good", v: weights.quality / total, color: "bg-emerald-500" },
    {
      label: "How well known",
      v: weights.popularity / total,
      color: "bg-violet-500",
    },
  ];
  return (
    <div className="mt-3 space-y-1.5">
      {rows.map((r) => (
        <div key={r.label} className="flex items-center gap-2">
          <span className="w-24 text-[10px] text-faint shrink-0">{r.label}</span>
          <div className="flex-1 h-1.5 bg-line rounded-full overflow-hidden">
            <div
              className={`h-full ${r.color}`}
              style={{ width: `${r.v * 100}%` }}
            />
          </div>
          <span className="w-8 text-right text-[10px] text-faint">
            {Math.round(r.v * 100)}%
          </span>
        </div>
      ))}
    </div>
  );
}

function Section({
  title,
  badge,
  tip,
  dim = false,
  children,
}: {
  title: string;
  badge?: string;
  tip?: string;
  dim?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className={dim ? "opacity-55" : undefined}>
      <div className="flex items-center gap-1.5 mb-2">
        <h4 className="text-[11px] font-semibold uppercase tracking-wide text-muted">
          {title}
        </h4>
        {tip && <InfoTip align="left">{tip}</InfoTip>}
        {badge && (
          <span className="ml-auto text-[10px] font-medium text-brand">
            {badge}
          </span>
        )}
      </div>
      {children}
    </div>
  );
}

function pill(active: boolean): string {
  return `rounded-lg px-3 py-1.5 text-xs font-medium border transition-colors ${
    active
      ? "bg-brand-tint border-brand text-fg"
      : "bg-recess border-line text-muted hover:border-faint"
  }`;
}
