"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { MIN_CHARS, useSuggestions, type Suggestion } from "@/lib/use-suggestions";
import type { SuggestKind } from "@/lib/providers/autocomplete";
import type { LatLng } from "@/lib/types";

/**
 * A text input with a type-ahead dropdown under it.
 *
 * Owns the fiddly parts both search boxes need identically — debounced
 * lookups, arrow-key navigation, click-outside, and the aria wiring that
 * makes a listbox announce itself — so the boxes themselves only have to
 * say what a pick means.
 */
export function SuggestBox({
  id,
  kind,
  near,
  enabled = true,
  value,
  onChange,
  onPick,
  onSubmit,
  placeholder,
  ariaLabel,
  icon,
  trailing,
  inputClassName = "",
  hint,
}: {
  /** Prefix for the generated option ids; must be unique on the page. */
  id: string;
  kind: SuggestKind;
  /** Biases results toward here. Ignored for restaurant lookups. */
  near?: LatLng;
  enabled?: boolean;
  value: string;
  onChange: (v: string) => void;
  /** `session` closes the billing session when resolving the pick. */
  onPick: (s: Suggestion, session: string) => void;
  /** Enter pressed with no suggestion highlighted. */
  onSubmit?: () => void;
  placeholder: string;
  ariaLabel: string;
  icon: ReactNode;
  /** Rendered inside the input on the right, e.g. a "Go here" button. */
  trailing?: ReactNode;
  inputClassName?: string;
  /**
   * Standing advice pinned under the list. Also keeps the dropdown open
   * when nothing matched, so a dead-end search still says why.
   */
  hint?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const box = useRef<HTMLDivElement>(null);

  const { suggestions, loading, session, endSession } = useSuggestions(
    value,
    kind,
    near,
    enabled,
  );
  const searched = enabled && value.trim().length >= MIN_CHARS && !loading;
  const noMatches = searched && suggestions.length === 0;
  const showList = open && (suggestions.length > 0 || (!!hint && noMatches));

  useEffect(() => setActive(0), [suggestions]);

  useEffect(() => {
    if (!showList) return;
    const close = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [showList]);

  const choose = (s: Suggestion) => {
    setOpen(false);
    onPick(s, session);
    endSession();
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!showList) {
      if (e.key === "Enter") onSubmit?.();
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((i) => (i + 1) % suggestions.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => (i - 1 + suggestions.length) % suggestions.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      choose(suggestions[active]);
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  };

  return (
    <div ref={box} className="flex-1 relative">
      <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-faint pointer-events-none">
        {icon}
      </span>
      <input
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
        aria-label={ariaLabel}
        placeholder={placeholder}
        role="combobox"
        aria-expanded={showList}
        aria-controls={`${id}-suggestions`}
        aria-autocomplete="list"
        aria-activedescendant={showList ? `${id}-option-${active}` : undefined}
        className={`w-full rounded-xl bg-recess border border-line focus:border-brand outline-none pl-10 py-2.5 text-sm text-fg placeholder:text-faint ${inputClassName}`}
      />
      {trailing}

      {showList && (
        <ul
          id={`${id}-suggestions`}
          role="listbox"
          aria-label={ariaLabel}
          className="absolute z-30 left-0 right-0 top-full mt-1.5 rounded-xl border border-line bg-surface overflow-hidden shadow-lg"
        >
          {suggestions.map((s, i) => (
            <li key={s.placeId} role="option" aria-selected={i === active}>
              <button
                id={`${id}-option-${i}`}
                onMouseEnter={() => setActive(i)}
                onClick={() => choose(s)}
                className={`w-full text-left px-3.5 py-2.5 transition-colors ${
                  i === active ? "bg-recess" : ""
                }`}
              >
                <span className="block text-sm text-fg font-medium">
                  {s.primary}
                </span>
                {s.secondary && (
                  <span className="block text-[11px] text-faint">
                    {s.secondary}
                  </span>
                )}
              </button>
            </li>
          ))}
          {hint && (
            <li
              className={`px-3.5 py-2 text-[11px] text-faint ${
                suggestions.length ? "border-t border-line" : ""
              }`}
            >
              {noMatches ? (
                <>
                  Nothing matched &ldquo;{value.trim()}&rdquo;. {hint}
                </>
              ) : (
                hint
              )}
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
