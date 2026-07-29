"use client";

import { useEffect, useState } from "react";
import { LoaderCircle, LocateFixed, MapPin, X } from "lucide-react";
import { fetchJson } from "@/lib/fetch-json";
import { SuggestBox } from "./SuggestBox";

export interface Origin {
  lat: number;
  lng: number;
  label: string;
}

interface GeocodeHit extends Origin {
  address: string;
}

const RECENTS_KEY = "frs.recent-origins";
const MAX_RECENTS = 4;

export function LocationBar({
  origin,
  onPick,
  onUseMyLocation,
  locating,
  presets,
}: {
  origin: Origin;
  onPick: (o: Origin) => void;
  onUseMyLocation: () => void;
  locating: boolean;
  /** Fixed shortcuts — only worth showing against the demo dataset. */
  presets?: Origin[];
}) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [recents, setRecents] = useState<Origin[]>([]);

  useEffect(() => setRecents(readRecents()), []);

  const choose = (hit: Origin) => {
    onPick(hit);
    setText("");
    setError(null);
    setRecents(rememberRecent(hit));
  };

  /** Resolve a picked suggestion to real coordinates. */
  const pick = async (placeId: string, session: string) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const { results } = await fetchJson<{ results: GeocodeHit[] }>(
        `/api/geocode?placeId=${encodeURIComponent(placeId)}&session=${session}`,
      );
      if (results[0]) choose(results[0]);
      else setError("That place couldn't be pinned on the map.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Address lookup failed.");
    } finally {
      setBusy(false);
    }
  };

  /** "Go here" / Enter with nothing highlighted — free-text search. */
  const submit = async () => {
    const q = text.trim();
    if (!q || busy) return;
    setBusy(true);
    setError(null);
    try {
      const { results } = await fetchJson<{ results: GeocodeHit[] }>(
        `/api/geocode?q=${encodeURIComponent(q)}&lat=${origin.lat}&lng=${origin.lng}`,
      );
      if (results[0]) choose(results[0]);
      else setError(`Couldn't find "${q}". Try adding the town or postcode.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Address lookup failed.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-3">
      <div className="flex flex-col sm:flex-row gap-2.5">
        <SuggestBox
          id="address"
          kind="address"
          near={origin}
          value={text}
          onChange={setText}
          onPick={(s, session) => pick(s.placeId, session)}
          onSubmit={submit}
          ariaLabel="Search from an address"
          placeholder="Search from an address or a town…"
          inputClassName="pr-20"
          icon={<MapPin size={16} strokeWidth={2} />}
          trailing={
            <button
              onClick={submit}
              disabled={!text.trim() || busy}
              className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-lg bg-brand text-white px-3 py-1.5 text-xs font-semibold disabled:opacity-40 hover:opacity-90 transition-opacity"
            >
              {busy ? (
                <LoaderCircle size={13} className="animate-spin" />
              ) : (
                "Go here"
              )}
            </button>
          }
        />
        <button
          onClick={onUseMyLocation}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-recess hover:border-faint border border-line px-4 py-2.5 text-sm font-medium text-fg whitespace-nowrap transition-colors"
        >
          {locating ? (
            <LoaderCircle size={15} className="animate-spin" />
          ) : (
            <LocateFixed size={15} strokeWidth={2} />
          )}
          Use my location
        </button>
      </div>

      <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs">
        <span className="text-faint">Searching near</span>
        <span className="inline-flex items-center gap-1 text-fg font-semibold">
          <MapPin size={12} strokeWidth={2.25} className="text-brand" />
          {origin.label}
        </span>

        {(presets ?? recents).length > 0 && (
          <>
            <span className="text-line">|</span>
            {(presets ?? recents).map((p) => {
              const active = p.label === origin.label;
              return (
                <span key={`${p.label}-${p.lat}`} className="inline-flex">
                  <button
                    onClick={() => onPick(p)}
                    className={`rounded-md px-2 py-1 border transition-colors ${
                      active
                        ? "border-brand text-fg bg-brand-tint"
                        : "border-line text-muted hover:border-faint"
                    } ${presets ? "" : "rounded-r-none border-r-0"}`}
                  >
                    {p.label}
                  </button>
                  {!presets && (
                    <button
                      onClick={() => setRecents(forgetRecent(p))}
                      aria-label={`Forget ${p.label}`}
                      className={`grid place-items-center px-1.5 rounded-md rounded-l-none border transition-colors ${
                        active
                          ? "border-brand text-muted bg-brand-tint"
                          : "border-line text-faint hover:text-fg hover:border-faint"
                      }`}
                    >
                      <X size={11} strokeWidth={2.5} />
                    </button>
                  )}
                </span>
              );
            })}
          </>
        )}
      </div>

      {error && <p className="mt-2 text-xs text-warn">{error}</p>}
    </div>
  );
}

// ── recent origins (localStorage) ──────────────────────────

function readRecents(): Origin[] {
  try {
    const raw = window.localStorage.getItem(RECENTS_KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list.slice(0, MAX_RECENTS) : [];
  } catch {
    return [];
  }
}

function writeRecents(list: Origin[]): Origin[] {
  try {
    window.localStorage.setItem(RECENTS_KEY, JSON.stringify(list));
  } catch {
    /* private mode — recents just won't stick */
  }
  return list;
}

function rememberRecent(o: Origin): Origin[] {
  const rest = readRecents().filter(
    (r) => !(r.lat === o.lat && r.lng === o.lng),
  );
  return writeRecents([o, ...rest].slice(0, MAX_RECENTS));
}

function forgetRecent(o: Origin): Origin[] {
  return writeRecents(
    readRecents().filter((r) => !(r.lat === o.lat && r.lng === o.lng)),
  );
}
