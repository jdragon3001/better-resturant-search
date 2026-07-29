"use client";

import { Award, Navigation, Star } from "lucide-react";
import type { PriceLevel, RankWeights, SortMode } from "@/lib/types";
import { MILES_TO_METERS, WEIGHT_PRESETS } from "@/lib/params";
import { InfoTip } from "./InfoTip";

export interface UiFilters {
  radiusMeters: number;
  priceLevels: PriceLevel[];
  minRating: number;
  minRatingCount: number;
  openNow: boolean;
  sort: SortMode;
  weights: RankWeights;
}

export const DEFAULT_UI_FILTERS: UiFilters = {
  radiusMeters: Math.round(3 * MILES_TO_METERS),
  priceLevels: [],
  minRating: 0,
  minRatingCount: 0,
  openNow: false,
  sort: "top_rated",
  weights: WEIGHT_PRESETS.balanced,
};

const SORTS: {
  id: SortMode;
  label: string;
  hint: string;
  icon: typeof Award;
}[] = [
  {
    id: "top_rated",
    label: "Highest rated",
    hint: "Best stars first",
    icon: Award,
  },
  { id: "closest", label: "Closest", hint: "Shortest trip", icon: Navigation },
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

  const togglePrice = (p: PriceLevel) => {
    const has = value.priceLevels.includes(p);
    onChange({
      priceLevels: (has
        ? value.priceLevels.filter((x) => x !== p)
        : [...value.priceLevels, p].sort()) as PriceLevel[],
    });
  };

  return (
    <div className="space-y-6 text-sm">
      <Section title="Order results by">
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
                className={`rounded-lg px-2 py-1.5 border text-xs font-medium transition-colors flex flex-col items-center gap-0.5 ${
                  on
                    ? "bg-brand-tint border-brand text-fg"
                    : "bg-recess border-line text-muted hover:border-faint"
                }`}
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
        tip="A straight cut-off on the star rating Google shows. Leave blank for no limit."
      >
        <NumberField
          value={value.minRating}
          onChange={(n) => onChange({ minRating: n })}
          min={0}
          max={5}
          step={0.1}
          placeholder="Any"
          suffix="stars"
          icon={Star}
        />
      </Section>

      <Section
        title="Hide anything with fewer than"
        tip="A 5.0 from three reviews proves nothing. Requiring more reviews leaves only places enough people have actually judged."
      >
        <NumberField
          value={value.minRatingCount}
          onChange={(n) => onChange({ minRatingCount: n })}
          min={0}
          max={100_000}
          step={10}
          placeholder="Any"
          suffix="reviews"
        />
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

/**
 * Typed threshold. 0 means "no limit", and shows as an empty box rather
 * than a literal 0 so the placeholder can say so.
 */
function NumberField({
  value,
  onChange,
  min,
  max,
  step,
  placeholder,
  suffix,
  icon: Icon,
}: {
  value: number;
  onChange: (n: number) => void;
  min: number;
  max: number;
  step: number;
  placeholder: string;
  suffix: string;
  icon?: typeof Star;
}) {
  const clamp = (n: number) => Math.min(max, Math.max(min, n));

  return (
    <div className="flex items-center gap-2">
      <div className="relative flex-1">
        {Icon && (
          <Icon
            size={13}
            strokeWidth={2}
            className="absolute left-2.5 top-1/2 -translate-y-1/2 text-faint pointer-events-none"
          />
        )}
        <input
          type="number"
          inputMode="decimal"
          min={min}
          max={max}
          step={step}
          value={value === 0 ? "" : value}
          placeholder={placeholder}
          onChange={(e) => {
            const raw = e.target.value.trim();
            if (raw === "") return onChange(0);
            const n = Number(raw);
            if (Number.isFinite(n)) onChange(clamp(n));
          }}
          className={`w-full rounded-lg bg-recess border border-line focus:border-brand outline-none py-1.5 pr-2 text-xs text-fg placeholder:text-faint ${
            Icon ? "pl-7" : "pl-2.5"
          }`}
        />
      </div>
      <span className="text-[11px] text-faint shrink-0">{suffix}</span>
      {value > 0 && (
        <button
          onClick={() => onChange(0)}
          className="text-[11px] text-brand hover:underline shrink-0"
        >
          clear
        </button>
      )}
    </div>
  );
}

function Section({
  title,
  badge,
  tip,
  children,
}: {
  title: string;
  badge?: string;
  tip?: string;
  children: React.ReactNode;
}) {
  return (
    <div>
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
