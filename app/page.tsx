"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { RankedRestaurant, SearchResponse } from "@/lib/types";
import {
  DEFAULT_UI_FILTERS,
  FiltersPanel,
  type UiFilters,
} from "@/components/FiltersPanel";
import { ResultCard } from "@/components/ResultCard";
import { PlaceModal } from "@/components/PlaceModal";

interface Origin {
  lat: number;
  lng: number;
  label: string;
}

const SF_PRESETS: Origin[] = [
  { label: "Union Square", lat: 37.7879, lng: -122.4074 },
  { label: "Mission", lat: 37.7599, lng: -122.4148 },
  { label: "North Beach", lat: 37.8003, lng: -122.4104 },
  { label: "Hayes Valley", lat: 37.7765, lng: -122.4241 },
];

const QUICK: { label: string; query: string }[] = [
  { label: "Best near me", query: "" },
  { label: "Tacos", query: "tacos" },
  { label: "Sushi", query: "sushi" },
  { label: "Ramen", query: "ramen" },
  { label: "Pizza", query: "pizza" },
  { label: "Carbonara", query: "carbonara" },
  { label: "BBQ brisket", query: "bbq brisket" },
  { label: "Date night", query: "romantic" },
];

export default function Home() {
  const [config, setConfig] = useState<{ live: boolean } | null>(null);
  const [origin, setOrigin] = useState<Origin>(SF_PRESETS[0]);
  const [query, setQuery] = useState("");
  const [filters, setFilters] = useState<UiFilters>(DEFAULT_UI_FILTERS);
  const [data, setData] = useState<SearchResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<RankedRestaurant | null>(null);
  const [geoStatus, setGeoStatus] = useState<string | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);

  // load config once
  useEffect(() => {
    fetch("/api/config")
      .then((r) => r.json())
      .then((c) => setConfig({ live: !!c.live }))
      .catch(() => setConfig({ live: false }));
  }, []);

  const patchFilters = useCallback(
    (patch: Partial<UiFilters>) => setFilters((f) => ({ ...f, ...patch })),
    [],
  );

  const runSearch = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lat: origin.lat,
          lng: origin.lng,
          query,
          radiusMeters: filters.radiusMeters,
          priceLevels: filters.priceLevels,
          minRating: filters.minRating,
          minRatingCount: filters.minRatingCount,
          openNow: filters.openNow,
          aspects: filters.aspects,
          sort: filters.sort,
          weights: filters.weights,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Search failed");
      setData(json);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Search failed");
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [origin, query, filters]);

  // Debounced auto-search on any change.
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(runSearch, 300);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [runSearch]);

  const useMyLocation = () => {
    if (!("geolocation" in navigator)) {
      setGeoStatus("Geolocation isn't available in this browser.");
      return;
    }
    setGeoStatus("Locating…");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setOrigin({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          label: "My location",
        });
        setGeoStatus(
          config && !config.live
            ? "Using your location — note: demo data is around San Francisco."
            : null,
        );
      },
      () => setGeoStatus("Couldn't get your location — pick a spot below."),
      { enableHighAccuracy: true, timeout: 8000 },
    );
  };

  const results = data?.results ?? [];

  return (
    <main className="min-h-screen">
      <Header live={config?.live ?? null} />

      {/* search hero */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-5">
        <div className="rounded-2xl bg-ink-soft border border-white/10 p-4 sm:p-5">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="flex-1 relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-white/30">
                🔎
              </span>
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Best food near me, or a dish / cuisine — tacos, ramen, carbonara…"
                className="w-full rounded-xl bg-black/30 border border-white/10 focus:border-brand/60 outline-none pl-10 pr-3 py-3 text-sm placeholder:text-white/30"
              />
            </div>
            <button
              onClick={useMyLocation}
              className="rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 px-4 py-3 text-sm font-medium whitespace-nowrap"
            >
              📍 Use my location
            </button>
            <button
              onClick={() => setFiltersOpen((v) => !v)}
              className="lg:hidden rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 px-4 py-3 text-sm font-medium"
            >
              Filters
            </button>
          </div>

          {/* quick chips */}
          <div className="mt-3 flex flex-wrap gap-2">
            {QUICK.map((q) => (
              <button
                key={q.label}
                onClick={() => setQuery(q.query)}
                className={`rounded-full px-3 py-1.5 text-xs font-medium border transition-colors ${
                  query === q.query
                    ? "bg-brand/15 border-brand/60 text-white"
                    : "bg-white/5 border-white/10 text-white/60 hover:border-white/25"
                }`}
              >
                {q.label}
              </button>
            ))}
          </div>

          {/* location row */}
          <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
            <span className="text-white/40">From:</span>
            <span className="text-white/80 font-medium">{origin.label}</span>
            <span className="text-white/20">·</span>
            {SF_PRESETS.map((p) => (
              <button
                key={p.label}
                onClick={() => setOrigin(p)}
                className={`rounded-md px-2 py-1 border ${
                  origin.label === p.label
                    ? "border-brand/60 text-white bg-brand/10"
                    : "border-white/10 text-white/50 hover:border-white/25"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
          {geoStatus && (
            <p className="mt-2 text-xs text-amber-300/80">{geoStatus}</p>
          )}
        </div>
      </section>

      {/* body */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 py-5 grid grid-cols-1 lg:grid-cols-[290px_1fr] gap-5">
        {/* filters */}
        <aside
          className={`${
            filtersOpen ? "block" : "hidden"
          } lg:block rounded-2xl bg-ink-soft border border-white/10 p-4 sm:p-5 h-max lg:sticky lg:top-4`}
        >
          <FiltersPanel value={filters} onChange={patchFilters} />
        </aside>

        {/* results */}
        <div>
          <ResultsHeader
            loading={loading}
            count={results.length}
            source={data?.source ?? null}
            query={query}
          />

          {data?.notices?.map((n, i) => (
            <p
              key={i}
              className="mb-3 text-xs text-white/50 bg-white/5 rounded-lg px-3 py-2"
            >
              {n}
            </p>
          ))}

          {error && (
            <div className="rounded-xl bg-red-500/10 border border-red-500/30 px-4 py-3 text-sm text-red-300">
              {error}
            </div>
          )}

          {!error && results.length === 0 && !loading && (
            <div className="rounded-xl bg-ink-soft border border-white/10 px-4 py-10 text-center text-white/50">
              No matches. Widen the distance, price, or rating range.
            </div>
          )}

          <div className="space-y-3">
            {results.map((item, i) => (
              <ResultCard
                key={item.restaurant.id}
                item={item}
                rank={i + 1}
                onOpen={() => setSelected(item)}
              />
            ))}
          </div>
        </div>
      </section>

      {selected && (
        <PlaceModal item={selected} onClose={() => setSelected(null)} />
      )}

      <Footer />
    </main>
  );
}

function Header({ live }: { live: boolean | null }) {
  return (
    <header className="border-b border-white/10 bg-ink-soft/50 backdrop-blur sticky top-0 z-20">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3.5 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-brand grid place-items-center text-lg">
            🍴
          </div>
          <div>
            <h1 className="font-bold leading-tight">Fork</h1>
            <p className="text-[11px] text-white/45 leading-tight">
              honest restaurant search
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <span className="hidden sm:inline text-xs text-white/40">
            No ads. No sponsored results. Just the best places.
          </span>
          {live !== null && (
            <span
              className={`text-[10px] font-semibold uppercase tracking-wide rounded-full px-2.5 py-1 ${
                live
                  ? "bg-emerald-400/15 text-emerald-300"
                  : "bg-sky-400/15 text-sky-300"
              }`}
            >
              {live ? "Live · Google" : "Demo data"}
            </span>
          )}
        </div>
      </div>
    </header>
  );
}

function ResultsHeader({
  loading,
  count,
  source,
  query,
}: {
  loading: boolean;
  count: number;
  source: string | null;
  query: string;
}) {
  return (
    <div className="flex items-center justify-between mb-3">
      <h2 className="text-sm text-white/60">
        {loading ? (
          <span className="inline-flex items-center gap-2">
            <span className="w-3 h-3 rounded-full border-2 border-white/20 border-t-brand animate-spin" />
            Searching…
          </span>
        ) : (
          <>
            <span className="font-semibold text-white">{count}</span>{" "}
            {query ? (
              <>
                places matching <span className="text-white">“{query}”</span>
              </>
            ) : (
              "places, ranked honestly"
            )}
          </>
        )}
      </h2>
    </div>
  );
}

function Footer() {
  return (
    <footer className="max-w-6xl mx-auto px-4 sm:px-6 py-8 text-xs text-white/30">
      <p>
        Fork ranks every place by a transparent, tunable blend of true distance,
        trust-adjusted rating, and popularity — never by who paid. Ratings use a
        Bayesian average so a 5.0 from a handful of reviews can&apos;t leapfrog a
        proven favorite.
      </p>
    </footer>
  );
}
