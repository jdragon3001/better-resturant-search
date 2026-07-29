/**
 * `res.json()` on a non-JSON response throws `Unexpected token '<'`, which
 * tells the user nothing. The dev server serves an HTML error page whenever
 * a route fails to compile — most often when two `next dev` instances share
 * one `.next` directory — so treat a non-JSON body as its own failure mode.
 */
export async function fetchJson<T>(
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<T> {
  const res = await fetch(input, init);
  const text = await res.text();

  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error(
      res.ok
        ? "The server returned a page instead of data. If a second copy of `npm run dev` is running from this folder, stop it and reload."
        : `Server error ${res.status}. Check the terminal running \`npm run dev\`.`,
    );
  }

  const err = (data as { error?: unknown } | null)?.error;
  if (!res.ok || typeof err === "string") {
    throw new Error(typeof err === "string" ? err : `Request failed (${res.status}).`);
  }
  return data as T;
}
