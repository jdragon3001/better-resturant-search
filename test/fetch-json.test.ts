import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchJson } from "../lib/fetch-json";

function mockFetch(body: string, init: { ok?: boolean; status?: number } = {}) {
  const { ok = true, status = 200 } = init;
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({ ok, status, text: async () => body })),
  );
}

afterEach(() => vi.unstubAllGlobals());

describe("fetchJson", () => {
  it("returns parsed JSON on success", async () => {
    mockFetch('{"count":2}');
    await expect(fetchJson<{ count: number }>("/x")).resolves.toEqual({
      count: 2,
    });
  });

  // The bug: a dev server serving its HTML error page made the UI show
  // "Unexpected token '<'" instead of anything a human could act on.
  it("explains an HTML response instead of leaking a JSON parse error", async () => {
    mockFetch("<!DOCTYPE html><html><body>Internal Server Error</body></html>");
    await expect(fetchJson("/api/search")).rejects.toThrow(
      /returned a page instead of data/i,
    );
  });

  it("mentions the status when a non-JSON body comes back with an error code", async () => {
    mockFetch("<!DOCTYPE html>", { ok: false, status: 500 });
    await expect(fetchJson("/api/search")).rejects.toThrow(/500/);
  });

  it("surfaces the API's own error message", async () => {
    mockFetch('{"error":"Search failed: quota exceeded"}', {
      ok: false,
      status: 502,
    });
    await expect(fetchJson("/api/search")).rejects.toThrow(
      "Search failed: quota exceeded",
    );
  });

  it("treats a 200 carrying an error field as a failure", async () => {
    mockFetch('{"error":"Place not found."}');
    await expect(fetchJson("/api/place/x")).rejects.toThrow("Place not found.");
  });
});
