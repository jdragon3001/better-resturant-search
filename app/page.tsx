"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  LoaderCircle,
  Search,
  SlidersHorizontal,
  TriangleAlert,
  UtensilsCrossed,
} from "lucide-react";
import type { Aspect, Restaurant, SearchResponse } from "@/lib/types";
import { RestaurantSearch } from "@/components/RestaurantSearch";
import {
  DEFAULT_UI_FILTERS,
  FiltersPanel,
  type UiFilters,
} from "@/components/FiltersPanel";
import { ResultCard } from "@/components/ResultCard";
import { PlaceModal } from "@/components/PlaceModal";
import { ThemeToggle } from "@/components/ThemeToggle";
import { InfoTip } from "@/components/InfoTip";
import { fetchJson } from "@/lib/fetch-json";
import { Gate } from "@/components/Gate";
import { LocationBar, type Origin } from "@/components/LocationBar";

const SF_PRESETS: Origin[] = [
  { label: "Union Square", lat: 37.7879, lng: -122.4074 },
  { label: "Mission", lat: 37.7599, lng: -122.4148 },
  { label: "North Beach", lat: 37.8003, lng: -122.4104 },
  { label: "Hayes Valley", lat: 37.7765, lng: -122.4241 },
];

/** Results revealed per "Show more" click. */
const PAGE_SIZE = 20;

const QUICK: { label: string; query: string }[] = [
  { label: "Anything good", query: "" },
  { label: "Tacos", query: "tacos" },
  { label: "Sushi", query: "sushi" },
  { label: "Ramen", query: "ramen" },
  { label: "Pizza", query: "pizza" },
  { label: "Carbonara", query: "carbonara" },
  { label: "BBQ brisket", query: "bbq brisket" },
  { label: "Date night", query: "romantic" },
];

export default function Page() {
  return (
    <Gate>
      <Home />
    </Gate>
  );
}

function Home() {
  const [config, setConfig] = useState<{ live: boolean } | null>(null);
  const [origin, setOrigin] = useState<Origin>(SF_PRESETS[0]);
  const [query, setQuery] = useState("");
  const [filters, setFilters] = useState<UiFilters>(DEFAULT_UI_FILTERS);
  const [data, setData] = useState<SearchResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<{
    place: Restaurant;
    locationKnown: boolean;
    qualityBasis?: Aspect[];
  } | null>(null);
  const [geoStatus, setGeoStatus] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [placeQuery, setPlaceQuery] = useState("");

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
      const json = await fetchJson<SearchResponse>("/api/search", {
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
          sort: filters.sort,
          weights: filters.weights,
        }),
      });
      setData(json);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Search failed");
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [origin, query, filters]);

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
      setGeoStatus("This browser won't share your location.");
      return;
    }
    setLocating(true);
    setGeoStatus(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        setOrigin({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          label: "Where you are",
        });
        setGeoStatus(
          config && !config.live
            ? "Got it — but the demo data is all around San Francisco."
            : null,
        );
      },
      () => {
        setLocating(false);
        setGeoStatus("Couldn't find you — type an address instead.");
      },
      { enableHighAccuracy: true, timeout: 8000 },
    );
  };

  const results = data?.results ?? [];
  const activeFilterCount = useMemo(
    () =>
      (filters.priceLevels.length ? 1 : 0) +
      (filters.minRating > 0 ? 1 : 0) +
      (filters.minRatingCount > 0 ? 1 : 0) +
      (filters.openNow ? 1 : 0),
    [filters],
  );

  // Show a page at a time, and start over whenever the result set changes.
  const [shown, setShown] = useState(PAGE_SIZE);
  useEffect(() => setShown(PAGE_SIZE), [data]);
  const visible = results.slice(0, shown);

  return (
    <main className="min-h-screen">
      <Header live={config?.live ?? null} />

      <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-5">
        <div className="rounded-2xl bg-surface border border-line p-4 sm:p-5">
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="flex-1 relative">
              <Search
                size={17}
                strokeWidth={2}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-faint pointer-events-none"
              />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                aria-label="What do you feel like eating?"
                placeholder="What do you feel like? A dish, a cuisine, or leave it blank…"
                className="w-full rounded-xl bg-recess border border-line focus:border-brand outline-none pl-10 pr-3 py-3 text-sm text-fg placeholder:text-faint"
              />
            </div>
            <button
              onClick={() => setFiltersOpen((v) => !v)}
              aria-expanded={filtersOpen}
              className="lg:hidden inline-flex items-center justify-center gap-2 rounded-xl bg-recess hover:border-faint border border-line px-4 py-3 text-sm font-medium text-fg transition-colors"
            >
              <SlidersHorizontal size={16} strokeWidth={2} />
              Filters
              {activeFilterCount > 0 && (
                <span className="rounded-full bg-brand text-white text-[10px] font-bold px-1.5">
                  {activeFilterCount}
                </span>
              )}
            </button>
          </div>

          <div className="mt-3 flex flex-wrap gap-2">
            {QUICK.map((q) => (
              <button
                key={q.label}
                onClick={() => setQuery(q.query)}
                className={`rounded-full px-3 py-1.5 text-xs font-medium border transition-colors ${
                  query === q.query
                    ? "bg-brand-tint border-brand text-fg"
                    : "bg-recess border-line text-muted hover:border-faint"
                }`}
              >
                {q.label}
              </button>
            ))}
          </div>

          {/* Needs Google's nationwide index; the demo dataset has none. */}
          {config?.live && (
            <div className="mt-3 flex">
              <RestaurantSearch
                value={placeQuery}
                onChange={setPlaceQuery}
                enabled
                onOpen={(place) => setSelected({ place, locationKnown: false })}
              />
            </div>
          )}

          <LocationBar
            origin={origin}
            onPick={setOrigin}
            onUseMyLocation={useMyLocation}
            locating={locating}
            // The fixed SF shortcuts only make sense against the demo
            // dataset; on live data your own recent addresses do.
            presets={config?.live === false ? SF_PRESETS : undefined}
          />
          {geoStatus && (
            <p className="mt-2.5 flex items-center gap-1.5 text-xs text-warn">
              <TriangleAlert size={13} strokeWidth={2} />
              {geoStatus}
            </p>
          )}
        </div>
      </section>

      <section className="max-w-6xl mx-auto px-4 sm:px-6 py-5 grid grid-cols-1 lg:grid-cols-[290px_1fr] gap-5">
        <aside
          className={`${
            filtersOpen ? "block" : "hidden"
          } lg:block rounded-2xl bg-surface border border-line p-4 sm:p-5 h-max lg:sticky lg:top-4`}
        >
          <FiltersPanel value={filters} onChange={patchFilters} />
        </aside>

        <div>
          <ResultsHeader loading={loading} count={results.length} query={query} />

          {data?.notices?.map((n, i) => (
            <p
              key={i}
              className="mb-3 text-xs text-muted bg-surface border border-line rounded-lg px-3 py-2"
            >
              {n}
            </p>
          ))}

          {error && (
            <div className="flex items-start gap-2 rounded-xl bg-warn-tint border border-warn/30 px-4 py-3 text-sm text-warn">
              <TriangleAlert size={16} strokeWidth={2} className="shrink-0 mt-0.5" />
              {error}
            </div>
          )}

          {!error && results.length === 0 && !loading && (
            <div className="rounded-xl bg-surface border border-line px-4 py-12 text-center text-muted text-sm">
              Nothing matched. Try a bigger distance, or loosen the price and
              rating filters.
            </div>
          )}

          <div className="space-y-3">
            {visible.map((item, i) => (
              <ResultCard
                key={item.restaurant.id}
                item={item}
                rank={i + 1}
                onOpen={() =>
                  setSelected({
                    place: item.restaurant,
                    locationKnown: true,
                    qualityBasis: item.score.qualityBasis,
                  })
                }
              />
            ))}
          </div>

          {shown < results.length && (
            <button
              onClick={() => setShown((n) => n + PAGE_SIZE)}
              className="mt-3 w-full rounded-xl bg-surface border border-line hover:border-faint px-4 py-3 text-sm font-medium text-fg transition-colors"
            >
              Show {Math.min(PAGE_SIZE, results.length - shown)} more
              <span className="text-faint font-normal">
                {" "}
                · {shown} of {results.length}
              </span>
            </button>
          )}
        </div>
      </section>

      {selected && (
        <PlaceModal
          key={selected.place.id}
          initial={selected.place}
          origin={origin}
          locationKnown={selected.locationKnown}
          qualityBasis={selected.qualityBasis}
          onClose={() => setSelected(null)}
        />
      )}

      <Footer />
    </main>
  );
}

function Header({ live }: { live: boolean | null }) {
  return (
    <header className="border-b border-line bg-surface/80 backdrop-blur sticky top-0 z-20">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3.5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-brand grid place-items-center text-white">
            <UtensilsCrossed size={17} strokeWidth={2.25} />
          </div>
          <div>
            <h1 className="font-bold leading-tight text-fg">Fork</h1>
            <p className="text-[11px] text-faint leading-tight">
              No ads. No sponsored results.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2.5">
          {live !== null && (
            <span
              className={`text-[10px] font-semibold uppercase tracking-wide rounded-full px-2.5 py-1 ${
                live
                  ? "bg-good/15 text-good"
                  : "bg-brand-tint text-brand"
              }`}
            >
              {live ? "Live Google data" : "Demo data"}
            </span>
          )}
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}

function ResultsHeader({
  loading,
  count,
  query,
}: {
  loading: boolean;
  count: number;
  query: string;
}) {
  return (
    <div className="flex items-center gap-1.5 mb-3 text-sm text-muted">
      {loading ? (
        <span className="inline-flex items-center gap-2">
          <LoaderCircle size={13} className="animate-spin text-brand" />
          Searching…
        </span>
      ) : (
        <>
          <span>
            <span className="font-bold text-fg">{count}</span>{" "}
            {count === 1 ? "place" : "places"}
            {query ? (
              <>
                {" "}
                for <span className="text-fg font-medium">“{query}”</span>
              </>
            ) : (
              " nearby"
            )}
          </span>
          <InfoTip align="left">
            Ordered by whatever you picked under &ldquo;Order results
            by&rdquo;. Nothing here is paid placement — no restaurant can buy a
            higher spot.
          </InfoTip>
        </>
      )}
    </div>
  );
}

function Footer() {
  return (
    <footer className="max-w-6xl mx-auto px-4 sm:px-6 py-8 text-xs text-faint leading-relaxed">
      <p>
        Fork orders places by a mix of how close they are, how good their
        reviews are, and how many people have been — never by who paid. A 5.0
        from a handful of reviews can&apos;t leapfrog a proven favourite.
      </p>
    </footer>
  );
}
