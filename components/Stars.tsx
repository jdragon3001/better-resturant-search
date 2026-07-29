"use client";

import { Star } from "lucide-react";

/** Five outlined stars with a gold layer clipped to the rating. */
export function Stars({
  value,
  size = 14,
}: {
  value: number;
  size?: number;
}) {
  const pct = Math.max(0, Math.min(100, (value / 5) * 100));
  // `fill` has to be a prop, not a class: lucide puts fill="none" on the
  // <svg> itself, and an element's own presentation attribute beats an
  // inherited CSS fill from the wrapper.
  const row = (className: string, fill: string) => (
    <span className={`flex ${className}`} style={{ gap: size * 0.12 }}>
      {[0, 1, 2, 3, 4].map((i) => (
        <Star key={i} size={size} strokeWidth={1.5} fill={fill} />
      ))}
    </span>
  );

  return (
    <span
      className="relative inline-flex leading-none align-middle shrink-0"
      role="img"
      aria-label={`${value.toFixed(1)} out of 5 stars`}
    >
      {row("text-faint/40", "none")}
      <span
        className="absolute left-0 top-0 overflow-hidden"
        style={{ width: `${pct}%` }}
        aria-hidden="true"
      >
        {row("text-gold", "currentColor")}
      </span>
    </span>
  );
}
