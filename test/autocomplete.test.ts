import { afterEach, describe, expect, it, vi } from "vitest";
import { suggestPlaces, resolvePlace } from "../lib/providers/autocomplete";
import { GeocodeError } from "../lib/providers/geocode";

const KEY = "test-key";
const NEAR = { lat: 37.7879, lng: -122.4074 };

function prediction(over: Record<string, unknown> = {}) {
  return {
    placePrediction: {
      placeId: "ChIJ123",
      text: { text: "Nori, 286 Main St, Old Saybrook, CT" },
      structuredFormat: {
        mainText: { text: "Nori" },
        secondaryText: { text: "286 Main St, Old Saybrook, CT" },
      },
      ...over,
    },
  };
}

function mockGoogle(body: unknown, init: { ok?: boolean; status?: number } = {}) {
  const { ok = true, status = 200 } = init;
  const spy = vi.fn(async (_url: string, _init: RequestInit) => ({
    ok,
    status,
    json: async () => body,
    text: async () => JSON.stringify(body),
  }));
  vi.stubGlobal("fetch", spy);
  return spy;
}

function sentBody(spy: ReturnType<typeof mockGoogle>): Record<string, any> {
  return JSON.parse(String(spy.mock.calls[0]![1].body));
}

function sentUrl(spy: ReturnType<typeof mockGoogle>): string {
  return String(spy.mock.calls[0]![0]);
}

afterEach(() => vi.unstubAllGlobals());

describe("suggestPlaces", () => {
  it("splits a prediction into the name line and the town line", async () => {
    mockGoogle({ suggestions: [prediction()] });
    const [s] = await suggestPlaces(KEY, "nori", "restaurant");
    expect(s).toEqual({
      placeId: "ChIJ123",
      primary: "Nori",
      secondary: "286 Main St, Old Saybrook, CT",
    });
  });

  it("does not bias restaurant lookups toward the current origin", async () => {
    // The whole point is finding a place in another town, so a bias
    // circle here would bury the match the user actually meant.
    const spy = mockGoogle({ suggestions: [prediction()] });
    await suggestPlaces(KEY, "nori", "restaurant", NEAR);
    expect(sentBody(spy).locationBias).toBeUndefined();
  });

  it("asks for every kind of eatery, not just sit-down restaurants", async () => {
    // "restaurant" alone drops cafes, bakeries and coffee shops.
    const spy = mockGoogle({ suggestions: [prediction()] });
    await suggestPlaces(KEY, "blue bottle", "restaurant");
    expect(sentBody(spy).includedPrimaryTypes).toEqual(["food"]);
  });

  it("keeps businesses out of the address box entirely", async () => {
    // Hair salons and dentists are noise here, and picking one would
    // move the search there rather than open it.
    const spy = mockGoogle({ suggestions: [prediction()] });
    await suggestPlaces(KEY, "286 main", "address", NEAR);
    const body = sentBody(spy);
    expect(body.includedPrimaryTypes).toEqual(["geocode"]);
    expect(body.locationBias.circle.center).toEqual({
      latitude: NEAR.lat,
      longitude: NEAR.lng,
    });
  });

  it("passes the session token so a typing session bills as one unit", async () => {
    const spy = mockGoogle({ suggestions: [prediction()] });
    await suggestPlaces(KEY, "nori", "address", undefined, "tok-1");
    expect(sentBody(spy).sessionToken).toBe("tok-1");
  });

  it("skips predictions with no place id rather than emitting a dead row", async () => {
    mockGoogle({
      suggestions: [prediction({ placeId: undefined }), prediction()],
    });
    expect(await suggestPlaces(KEY, "nori", "restaurant")).toHaveLength(1);
  });

  it("falls back to the full text when there is no structured format", async () => {
    mockGoogle({ suggestions: [prediction({ structuredFormat: undefined })] });
    const [s] = await suggestPlaces(KEY, "nori", "restaurant");
    expect(s.primary).toBe("Nori, 286 Main St, Old Saybrook, CT");
    expect(s.secondary).toBe("");
  });

  it("never calls Google for a blank query", async () => {
    const spy = mockGoogle({ suggestions: [] });
    expect(await suggestPlaces(KEY, "   ", "address")).toEqual([]);
    expect(spy).not.toHaveBeenCalled();
  });

  it("reports a rejected key in words the user can act on", async () => {
    mockGoogle({ error: { message: "denied" } }, { ok: false, status: 403 });
    await expect(suggestPlaces(KEY, "nori", "address")).rejects.toThrow(
      GeocodeError,
    );
  });
});

describe("resolvePlace", () => {
  const details = {
    id: "ChIJ123",
    displayName: { text: "Nori" },
    formattedAddress: "286 Main St, Old Saybrook, CT 06475, USA",
    location: { latitude: 41.2907, longitude: -72.3757 },
  };

  it("turns a picked id into coordinates plus a label", async () => {
    mockGoogle(details);
    expect(await resolvePlace(KEY, "ChIJ123")).toEqual({
      lat: 41.2907,
      lng: -72.3757,
      label: "Nori",
      address: "286 Main St, Old Saybrook, CT 06475, USA",
    });
  });

  it("does not print the address twice when Google echoes it as the name", async () => {
    mockGoogle({
      ...details,
      displayName: { text: "286 Main St" },
      formattedAddress: "286 Main St, Old Saybrook, CT 06475, USA",
    });
    const hit = await resolvePlace(KEY, "ChIJ123");
    expect(hit!.label).toBe("286 Main St");
    expect(hit!.address).toBe("286 Main St, Old Saybrook, CT 06475, USA");
  });

  it("closes the autocomplete session it was given", async () => {
    const spy = mockGoogle(details);
    await resolvePlace(KEY, "ChIJ123", "tok-1");
    expect(sentUrl(spy)).toContain("sessionToken=tok-1");
  });

  it("asks only for the cheap fields", async () => {
    const spy = mockGoogle(details);
    await resolvePlace(KEY, "ChIJ123");
    const headers = spy.mock.calls[0]![1].headers as Record<string, string>;
    expect(headers["X-Goog-FieldMask"]).toBe(
      "id,displayName,formattedAddress,location",
    );
  });

  it("returns null when the place has no coordinates to pin", async () => {
    mockGoogle({ ...details, location: undefined });
    expect(await resolvePlace(KEY, "ChIJ123")).toBeNull();
  });
});
