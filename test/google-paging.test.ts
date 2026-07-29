import { afterEach, describe, expect, it, vi } from "vitest";
import { GooglePlacesProvider } from "../lib/providers/google";

const ORIGIN = { lat: 41.2915, lng: -72.3762 };
const QUERY = { origin: ORIGIN, radiusMeters: 8000, query: "" };

function place(id: string) {
  return {
    id,
    displayName: { text: id },
    formattedAddress: "1 Main St",
    location: { latitude: 41.29, longitude: -72.37 },
    rating: 4.5,
    userRatingCount: 100,
    primaryType: "restaurant",
    types: ["restaurant"],
  };
}

/** Serves `pages` of 20, handing out a token until the last one. */
function mockPages(pages: string[][]) {
  const bodies: any[] = [];
  const spy = vi.fn(async (_url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body));
    bodies.push(body);
    const i = body.pageToken ? Number(body.pageToken) : 0;
    return {
      ok: true,
      status: 200,
      json: async () => ({
        places: (pages[i] ?? []).map(place),
        ...(i + 1 < pages.length && { nextPageToken: String(i + 1) }),
      }),
      text: async () => "",
    };
  });
  vi.stubGlobal("fetch", spy);
  return { spy, bodies };
}

afterEach(() => vi.unstubAllGlobals());

const ids = (n: number, offset = 0) =>
  Array.from({ length: n }, (_, i) => `p${i + offset}`);

describe("Google provider paging", () => {
  it("follows nextPageToken to gather more than one page", async () => {
    mockPages([ids(20), ids(20, 20), ids(20, 40)]);
    const { restaurants } = await new GooglePlacesProvider("k").findCandidates(QUERY);
    expect(restaurants).toHaveLength(60);
  });

  it("stops as soon as Google withholds a token", async () => {
    const { spy } = mockPages([ids(20), ids(5, 20)]);
    const { restaurants } = await new GooglePlacesProvider("k").findCandidates(QUERY);
    expect(restaurants).toHaveLength(25);
    expect(spy).toHaveBeenCalledTimes(2);
  });

  // Google stops issuing tokens after three pages; the cap keeps a
  // misbehaving token from looping and billing forever.
  it("never asks for more than three pages", async () => {
    const { spy } = mockPages([
      ids(20),
      ids(20, 20),
      ids(20, 40),
      ids(20, 60),
      ids(20, 80),
    ]);
    await new GooglePlacesProvider("k").findCandidates(QUERY);
    expect(spy).toHaveBeenCalledTimes(3);
  });

  it("drops a place repeated across pages", async () => {
    mockPages([["a", "b"], ["b", "c"]]);
    const { restaurants } = await new GooglePlacesProvider("k").findCandidates(QUERY);
    expect(restaurants.map((r) => r.id)).toEqual(["a", "b", "c"]);
  });

  it("uses Text Search with a stand-in query when the box is empty", async () => {
    const { bodies } = mockPages([ids(1)]);
    await new GooglePlacesProvider("k").findCandidates({ ...QUERY, query: "  " });
    // searchNearby has no paging at all, so a blank query must not use it.
    expect(bodies[0].textQuery).toBe("restaurant");
  });

  it("passes the user's own words through when they typed some", async () => {
    const { bodies } = mockPages([ids(1)]);
    await new GooglePlacesProvider("k").findCandidates({ ...QUERY, query: "sushi" });
    expect(bodies[0].textQuery).toBe("sushi");
  });
});
