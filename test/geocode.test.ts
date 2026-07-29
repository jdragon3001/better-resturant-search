import { afterEach, describe, expect, it, vi } from "vitest";
import { geocodeAddress, GeocodeError } from "../lib/providers/geocode";

const KEY = "test-key";

function place(over: Record<string, unknown> = {}) {
  return {
    id: "abc",
    displayName: { text: "Nori" },
    formattedAddress: "286 Main St, Old Saybrook, CT 06475, USA",
    location: { latitude: 41.2907, longitude: -72.3757 },
    ...over,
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

/** The JSON body the mock was called with, for asserting request shape. */
function sentBody(spy: ReturnType<typeof mockGoogle>): Record<string, any> {
  return JSON.parse(String(spy.mock.calls[0]![1].body));
}

afterEach(() => vi.unstubAllGlobals());

describe("geocodeAddress", () => {
  it("maps a place to coordinates plus a label and full address", async () => {
    mockGoogle({ places: [place()] });
    const [hit] = await geocodeAddress(KEY, "Nori Old Saybrook");
    expect(hit).toEqual({
      lat: 41.2907,
      lng: -72.3757,
      label: "Nori",
      address: "286 Main St, Old Saybrook, CT 06475, USA",
    });
  });

  it("doesn't repeat itself when Google echoes the address as the name", async () => {
    mockGoogle({
      places: [
        place({
          displayName: { text: "286 Main St" },
          formattedAddress: "286 Main St, Old Saybrook, CT 06475, USA",
        }),
      ],
    });
    const [hit] = await geocodeAddress(KEY, "286 Main St");
    expect(hit.label).toBe("286 Main St");
    expect(hit.address).toBe("286 Main St, Old Saybrook, CT 06475, USA");
  });

  it("skips results with no usable coordinates", async () => {
    mockGoogle({ places: [place({ location: undefined }), place()] });
    expect(await geocodeAddress(KEY, "x")).toHaveLength(1);
  });

  it("returns nothing for a blank query without calling Google", async () => {
    const spy = mockGoogle({ places: [place()] });
    expect(await geocodeAddress(KEY, "   ")).toEqual([]);
    expect(spy).not.toHaveBeenCalled();
  });

  it("biases toward the current origin only when one is given", async () => {
    const spy = mockGoogle({ places: [] });
    await geocodeAddress(KEY, "union square", { lat: 37.78, lng: -122.4 });
    expect(sentBody(spy).locationBias).toBeDefined();

    const plain = mockGoogle({ places: [] });
    await geocodeAddress(KEY, "union square");
    expect(sentBody(plain).locationBias).toBeUndefined();
  });

  it("explains a rejected API key rather than leaking Google's raw error", async () => {
    mockGoogle(
      { error: { message: "API key not authorized for this API." } },
      { ok: false, status: 403 },
    );
    await expect(geocodeAddress(KEY, "x")).rejects.toBeInstanceOf(GeocodeError);
    await expect(geocodeAddress(KEY, "x")).rejects.toThrow(/rejected the API key/i);
  });

  it("calls out rate limiting separately, since retrying later fixes it", async () => {
    mockGoogle({ error: { message: "quota" } }, { ok: false, status: 429 });
    await expect(geocodeAddress(KEY, "x")).rejects.toThrow(/rate-limited/i);
  });

  it("surfaces a network failure as a GeocodeError, not a raw fetch throw", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("ECONNREFUSED"); }));
    await expect(geocodeAddress(KEY, "x")).rejects.toThrow(/Couldn't reach Google/i);
  });
});
