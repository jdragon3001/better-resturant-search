"use client";

import { ConciergeBell, Flame, UtensilsCrossed, Wallet } from "lucide-react";
import type { Aspect, AspectRatings } from "@/lib/types";

export const ASPECT_META: Record<
  Aspect,
  { label: string; icon: typeof Flame; blurb: string }
> = {
  food: {
    label: "Food",
    icon: UtensilsCrossed,
    blurb: "How reviewers talk about the cooking itself.",
  },
  service: {
    label: "Service",
    icon: ConciergeBell,
    blurb: "Staff, speed, and how people were treated.",
  },
  atmosphere: {
    label: "Atmosphere",
    icon: Flame,
    blurb: "Noise, decor, and how the room feels.",
  },
  value: {
    label: "Value",
    icon: Wallet,
    blurb: "Whether people felt the price was fair.",
  },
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

  const pad = size === "md" ? "px-2.5 py-1 text-xs" : "px-2 py-1 text-[11px]";
  const iconSize = size === "md" ? 13 : 12;

  return (
    <div className="flex flex-wrap gap-1.5">
      {entries.map((a) => {
        const score = aspects[a]!;
        const on = highlight.includes(a);
        const { label, icon: Icon } = ASPECT_META[a];
        return (
          <span
            key={a}
            className={`inline-flex items-center gap-1.5 rounded-md ${pad} border ${
              on
                ? "bg-brand-tint border-brand/50 text-fg"
                : "bg-recess border-line text-muted"
            }`}
            title={`${label}: ${score.rating.toFixed(1)} out of 5`}
          >
            <Icon size={iconSize} strokeWidth={1.75} />
            <span className={size === "md" ? "" : "hidden sm:inline"}>
              {label}
            </span>
            <span className="font-semibold text-fg">
              {score.rating.toFixed(1)}
            </span>
          </span>
        );
      })}
    </div>
  );
}
