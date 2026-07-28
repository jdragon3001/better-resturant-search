"use client";

export function Stars({
  value,
  size = 14,
}: {
  value: number;
  size?: number;
}) {
  const pct = Math.max(0, Math.min(100, (value / 5) * 100));
  return (
    <span
      className="relative inline-block leading-none align-middle"
      style={{ fontSize: size }}
      aria-label={`${value.toFixed(1)} out of 5 stars`}
      role="img"
    >
      <span className="text-white/15 select-none">★★★★★</span>
      <span
        className="absolute left-0 top-0 overflow-hidden text-gold select-none whitespace-nowrap"
        style={{ width: `${pct}%` }}
      >
        ★★★★★
      </span>
    </span>
  );
}
