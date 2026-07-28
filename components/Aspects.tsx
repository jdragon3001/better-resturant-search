"use client";

import type { Aspect, AspectRatings } from "@/lib/types";

const META: Record<Aspect, { label: string; icon: string }> = {
  food: { label: "Food", icon: "🍽️" },
  service: { label: "Service", icon: "🛎️" },
  atmosphere: { label: "Atmosphere", icon: "🕯️" },
  value: { label: "Value", icon: "💵" },
};

const ORDER: Aspect[] = ["food", "service", "atmosphere", "value"];

export function AspectChips({
  aspects,
  highlight = [],
  size = "sm",
}: {
  aspects?: AspectRatings;
  highlight?: Aspect[];
  size?: "sm" | "md";
}) {
  if (!aspects) return null;
  const entries = ORDER.filter((a) => aspects[a]);
  if (entries.length === 0) return null;

  const pad = size === "md" ? "px-2.5 py-1 text-xs" : "px-2 py-0.5 text-[11px]";

  return (
    <div className="flex flex-wrap gap-1.5">
      {entries.map((a) => {
        const score = aspects[a]!;
        const on = highlight.includes(a);
        return (
          <span
            key={a}
            className={`inline-flex items-center gap-1 rounded-md ${pad} border ${
              on
                ? "bg-brand/15 border-brand/50 text-white"
                : "bg-white/5 border-white/10 text-white/55"
            }`}
            title={`${META[a].label}: ${score.rating.toFixed(1)}★`}
          >
            <span>{META[a].icon}</span>
            <span className={size === "md" ? "" : "hidden sm:inline"}>
              {META[a].label}
            </span>
            <span className="font-semibold text-white/80">
              {score.rating.toFixed(1)}
            </span>
          </span>
        );
      })}
    </div>
  );
}
