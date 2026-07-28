// Client-safe formatting helpers (no server imports).

import { metersToMiles } from "./ranking";
import type { PriceLevel } from "./types";

export function formatDistance(meters: number): string {
  const mi = metersToMiles(meters);
  if (mi < 0.1) return "steps away";
  if (mi < 10) return `${mi.toFixed(1)} mi`;
  return `${Math.round(mi)} mi`;
}

export function formatWalk(meters: number): string {
  // ~1.35 m/s average walking speed.
  const mins = Math.round(meters / 1.35 / 60);
  if (mins < 1) return "<1 min walk";
  if (mins <= 40) return `${mins} min walk`;
  const driveMins = Math.round(meters / 8.9 / 60); // ~20 mph city
  return `${driveMins} min drive`;
}

export function priceString(level: PriceLevel): string {
  if (level <= 0) return "—";
  return "$".repeat(level);
}

export function priceLabel(level: PriceLevel): string {
  return (
    ["Unknown", "Inexpensive", "Moderate", "Pricey", "Splurge"][level] ??
    "Unknown"
  );
}

export function formatCount(n: number): string {
  if (n >= 1000) return `${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}k`;
  return String(n);
}

export function titleCase(s: string): string {
  return s.replace(/\b\w/g, (c) => c.toUpperCase());
}

/** Convert «word» markers from highlightSnippet into <mark> HTML. */
export function markupSnippet(snippet: string): { __html: string } {
  const escaped = snippet
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
  const html = escaped
    .replace(/«/g, "<mark>")
    .replace(/»/g, "</mark>");
  return { __html: html };
}
