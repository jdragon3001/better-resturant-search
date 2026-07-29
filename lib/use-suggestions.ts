"use client";

import { useEffect, useRef, useState } from "react";
import { fetchJson } from "./fetch-json";
import type { Suggestion, SuggestKind } from "./providers/autocomplete";
import type { LatLng } from "./types";

/** Long enough that a fast typist doesn't pay for every letter. */
const DEBOUNCE_MS = 250;
export const MIN_CHARS = 2;

export type { Suggestion };

/**
 * Debounced type-ahead against /api/suggest.
 *
 * Google bills a whole typing session plus the one lookup that closes it
 * as a single unit, so long as they share a token. `session` is that
 * token — pass it to whatever resolves the pick, then call `endSession`
 * so the next search starts a fresh one.
 *
 * Errors resolve to an empty list on purpose: a dropdown that fails to
 * populate should go quiet, not shout over someone who is mid-word.
 */
export function useSuggestions(
  query: string,
  kind: SuggestKind,
  near?: LatLng,
  enabled = true,
) {
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  // Tracked so the UI can hold off on "no matches" until a reply is in,
  // rather than flashing it between every keystroke.
  const [loading, setLoading] = useState(false);
  const session = useRef<string>("");

  if (!session.current) session.current = newToken();

  useEffect(() => {
    const q = query.trim();
    if (!enabled || q.length < MIN_CHARS) {
      setSuggestions([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    const ac = new AbortController();
    const timer = setTimeout(() => {
      const params = new URLSearchParams({
        q,
        kind,
        session: session.current,
      });
      if (near) {
        params.set("lat", String(near.lat));
        params.set("lng", String(near.lng));
      }
      fetchJson<{ suggestions: Suggestion[] }>(`/api/suggest?${params}`, {
        signal: ac.signal,
      })
        .then((d) => !ac.signal.aborted && setSuggestions(d.suggestions ?? []))
        .catch(() => !ac.signal.aborted && setSuggestions([]))
        .finally(() => !ac.signal.aborted && setLoading(false));
    }, DEBOUNCE_MS);

    return () => {
      clearTimeout(timer);
      ac.abort();
    };
    // `near` is compared by value so a new object each render doesn't refetch.
  }, [query, kind, enabled, near?.lat, near?.lng]);

  return {
    suggestions,
    loading,
    session: session.current,
    endSession: () => {
      session.current = newToken();
      setSuggestions([]);
    },
  };
}

function newToken(): string {
  return globalThis.crypto?.randomUUID?.() ?? String(Math.random()).slice(2);
}
