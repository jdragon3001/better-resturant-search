# 🍴 Fork — honest restaurant search

An ad-free restaurant search that does what Google Maps won't: rank real places by
**true distance**, a **trustworthy rating**, and **your price range** — and let you
**search inside the reviews**. No sponsored results, no mystery ordering.

It runs with **zero configuration** on a built-in demo dataset, and switches to
**live Google Places data** the moment you add an API key.

---

## Why this exists

I got tired of Google surfacing sponsored junk, burying a great 5-star spot 1.2 mi
away while pushing a mediocre chain that's closer, and never letting me actually
search what reviews *say*. So this app was built around the specific, well-documented
complaints people have with Google restaurant search:

| Complaint about Google | What Fork does |
| --- | --- |
| **Ads / sponsored results crowd out the best places** | No paid placement, ever. Ranking is pure merit. |
| **Ranking is opaque and arbitrary** | Every result shows *why* it ranks where it does, and you control the weights (proximity vs. quality vs. popularity). |
| **A `5.0` from 12 reviews looks like a `4.6` from 5,000** | Ratings use a **Bayesian (trust-adjusted)** average, plus a **minimum-reviews** filter. |
| **It sends you to closed / far-away places** | **Open-now** filter and a precise **distance radius**; true straight-line distance + walk time on every card. |
| **Weak price / distance filtering** | Exact price bands (`$`–`$$$$`), a mileage slider, a rating floor, and a minimum-review threshold — all composable. |
| **You can't search *within* reviews** | Full-text **review search** with concept expansion — type `carbonara`, `quiet`, or `good for groups` and see matching, highlighted snippets. |
| **One overall star hides that the food is great but service is slow** | **Rate on what you care about** — toggle Food / Service / Atmosphere / Value and the quality score uses only those, so a great kitchen isn't dragged down by slow service. |

---

## Quick start

```bash
npm install
npm run dev          # http://localhost:3000
```

That's it. With no configuration it serves a rich, reproducible **demo dataset** of
32 San-Francisco restaurants (with searchable reviews) so every feature works
immediately. A **"Demo data"** badge in the header tells you which mode you're in.

Run the tests:

```bash
npm test             # unit tests across ranking, text search, params, orchestration
```

Production build:

```bash
npm run build && npm start
```

---

## Going live with Google data

Fork uses the **Google Places API (New)** as its live data source. To enable it:

1. Create a Google Cloud project and **enable "Places API (New)"**.
2. Create an API key under **APIs & Services → Credentials**.
3. Add it to `.env.local` (copy from `.env.example`):

   ```
   GOOGLE_MAPS_API_KEY=your_key_here
   ```

4. Restart. The badge flips to **"Live · Google"** automatically.

The key is read **only on the server** (inside `/app/api/*` route handlers) and is
never shipped to the browser. You can also force a source with
`DATA_SOURCE=demo|google|auto` (default `auto`).

> **Billing note.** Google requires a billing account for the Places API — there is
> no keyless option. Requesting `rating`, `priceLevel`, or `reviews` bills at
> Google's Enterprise SKU tier, so field masks in `lib/providers/google.ts` are kept
> as tight as each call allows, and place details (with reviews) are fetched **lazily**
> only when you open a restaurant.

> **Review limit (honest disclosure).** Google's API exposes **at most 5 reviews per
> place** — there is no official way to get more. In live mode the detail view says so
> and shows the sample it can. The demo dataset is not subject to this limit.

---

## How the ranking works

The engine lives in [`lib/ranking.ts`](lib/ranking.ts) and is intentionally simple and
explainable. Each place gets three normalized 0–1 components:

- **Proximity** — linear falloff from your location to the edge of your radius.
- **Quality** — a **Bayesian-adjusted** star rating:

  ```
  adjusted = (C · PRIOR + count · rating) / (C + count)      # PRIOR = 3.9, C = 25
  ```

  A place with few reviews is pulled toward the norm; one with thousands keeps its
  average. This is why **4.6★ from 5,000 reviews beats 5.0★ from 12** (verified in the
  test suite).

- **Popularity** — a log-scaled review count (so 10→100 matters more than 4000→4100).

The final **Match score (0–100)** is your weighted blend of the three. Presets
(*Balanced, Nearest, Best food, Hidden gems*) set the weights, or a **sort mode**
overrides the blend entirely:

- **Best match** — your weighted blend
- **Closest** — pure distance
- **Top rated** — trust-adjusted rating
- **Best value** — rating relative to price

Filters (radius, price, rating floor, minimum reviews, open-now) are applied before
ranking. None of it can be bought.

---

## Rate on what you care about (per-aspect ranking)

Toggle **Food, Service, Atmosphere, or Value** in the sidebar and the *quality*
component is computed from only those aspects — so "I really only care about the food"
actually reorders the list. Turn on **Food** alone and a spot with a great kitchen but
slow service climbs, while a mediocre-food chain sinks. The active aspects are
highlighted on every card and in the detail view, and "Top rated" / "Best value"
respect them too.

Google's API exposes **no** per-aspect sub-ratings (only one overall star — verified
against the field reference), so the ratings are:

- **Curated** in the demo dataset (each place has hand-tuned Food/Service/Atmosphere/
  Value, with realistic contrasts).
- **Derived from review text** in live Google mode: a review that talks about "service"
  contributes its star rating to Service, one about "the food"/dishes to Food, and so
  on ([`deriveAspects` in `lib/text.ts`](lib/text.ts)). Sparse aspects are shrunk toward
  the mean, same as overall ratings. Because live reviews are capped at 5, the UI labels
  these "inferred from reviews".

## Review search

Type a dish, cuisine, or vibe and Fork searches restaurant names, cuisine tags, **and
the review text**. It's "semantic-lite": a tokenizer + stemmer + a hand-built concept
map ([`lib/text.ts`](lib/text.ts)) so `pasta` also finds reviews mentioning
`carbonara`, and `date night` maps to `romantic`. No external model or network call —
it works identically offline in demo mode. Inside a restaurant you can search its full
review set, with matched words highlighted.

---

## Architecture

```
app/
  page.tsx                 # the whole client experience (search, filters, results)
  api/
    search/route.ts        # POST → ranked results
    place/[id]/route.ts    # GET  → full details + reviews
    config/route.ts        # GET  → demo vs. live
components/                 # ResultCard, FiltersPanel, PlaceModal, Stars
lib/
  types.ts                 # shared domain types
  ranking.ts               # haversine, Bayesian rating, scoring, sorting  ← the core
  text.ts                  # tokenize / stem / concept-expand / highlight
  search.ts                # provider → query match → rank orchestration
  params.ts                # input validation + clamping + weight presets
  providers/
    index.ts               # picks a provider from env
    demo.ts + demo-data.ts # built-in dataset (works with zero config)
    google.ts              # Google Places API (New) client
test/                      # vitest unit tests
```

**Stack:** Next.js 14 (App Router) · React 18 · TypeScript (strict) · Tailwind CSS ·
Vitest. No database — search is stateless, and per Google's terms live data is fetched
live rather than warehoused.

### Deploying

It's a standard Next.js app. Deploy anywhere that runs Node (Vercel is one click). Set
`GOOGLE_MAPS_API_KEY` in the host's environment variables to enable live mode;
otherwise it deploys in demo mode.

---

## Known limitations

- **Google caps reviews at 5 per place.** Fork surfaces and searches what's available;
  the demo dataset shows the full experience.
- Live mode uses Google's own candidate list (up to 20 per search) and **re-ranks it**
  with the transparent engine above — Google is the finder, not the judge.
- Geocoding of typed addresses isn't wired up; use "Use my location" or the location
  presets. (In demo mode the data is around San Francisco.)
- Two `npm audit` advisories remain (a self-hosted Next.js Image-Optimizer DoS path
  this app doesn't use); they require a major Next.js upgrade and are intentionally
  deferred.

---

## License and disclaimer

MIT, see [`LICENSE`](LICENSE). This is a personal prototype. It is not affiliated with
or endorsed by Google. Live mode uses only the official Google Places API (New), under
your own API key and Google's terms; this repo contains no scraping of Google Maps.
