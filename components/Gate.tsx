"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { LoaderCircle, Flame } from "lucide-react";
import { readGateToken, writeGateToken } from "@/lib/fetch-json";
import {
  ROUND_COUNT,
  ROUND_TIMEOUT_MS,
  needleAt,
  roundSpec,
  type RoundSpec,
} from "@/lib/gate-dial";

const IN_BAND_COLOR = "#22c55e";

/**
 * Children do not mount until the dial is beaten, so nothing inside can
 * fire a search on mount. The server re-checks the token on every
 * request — this component is the front door, not the lock.
 */
export function Gate({ children }: { children: React.ReactNode }) {
  const [ok, setOk] = useState<boolean | null>(null);
  const [seed, setSeed] = useState<number | null>(null);
  const [challenge, setChallenge] = useState("");
  const [round, setRound] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const taps = useRef<number[]>([]);
  const startedAt = useRef(0);
  const frame = useRef<number | null>(null);
  const armed = useRef(false);
  const needle = useRef<SVGLineElement | null>(null);

  /**
   * The time of the frame currently on screen.
   *
   * A tap is judged against this, NOT against a fresh `performance.now()`.
   * The player is aiming at pixels, so the pixels are what we score —
   * otherwise the needle has already moved on by the time the click is
   * handled, and a tap that visibly landed in the green is scored a miss.
   */
  const shownAt = useRef(0);

  const loadChallenge = useCallback(async () => {
    setError(null);
    setRound(0);
    taps.current = [];
    try {
      const r = await fetch("/api/captcha", { cache: "no-store" });
      const j = await r.json();
      setSeed(j.seed);
      setChallenge(j.challenge);
    } catch {
      setError("Couldn't reach the server. Reload the page.");
    }
  }, []);

  useEffect(() => {
    if (readGateToken()) {
      setOk(true);
      return;
    }
    setOk(false);
    void loadChallenge();
  }, [loadChallenge]);

  const spec: RoundSpec | null =
    seed === null ? null : roundSpec(seed, Math.min(round, ROUND_COUNT - 1));

  // Drive the needle by mutating the SVG directly. Going through React
  // state here would re-render the whole card 60 times a second and put
  // the drawn needle several frames behind the real one.
  useEffect(() => {
    if (ok !== false || !spec || busy || round >= ROUND_COUNT) return;

    startedAt.current = performance.now();
    shownAt.current = 0;
    armed.current = true;

    const tick = () => {
      const t = performance.now() - startedAt.current;
      if (t > ROUND_TIMEOUT_MS) {
        armed.current = false;
        setError("Ran out of time — starting over.");
        void loadChallenge();
        return;
      }

      const p = needleAt(spec.period, t);
      const el = needle.current;
      if (el) {
        const [x, y] = polar(p, R - 6);
        el.setAttribute("x2", String(x));
        el.setAttribute("y2", String(y));
        // Inline style, not a class — a Tailwind stroke-* rule would win
        // over a `stroke` attribute set here and the colour would never
        // change. Empty string hands control back to the class.
        el.style.stroke =
          Math.abs(p - spec.center) <= spec.halfWidth ? IN_BAND_COLOR : "";
      }
      shownAt.current = t;
      frame.current = requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);

    return () => {
      if (frame.current !== null) cancelAnimationFrame(frame.current);
    };
  }, [ok, round, seed, busy, spec?.period, spec?.center, spec?.halfWidth, loadChallenge]);

  const submit = useCallback(
    async (all: number[]) => {
      setBusy(true);
      setError(null);
      try {
        const r = await fetch("/api/captcha", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ challenge, taps: all }),
        });
        const j = await r.json();
        if (!r.ok || !j.token) {
          setError(j.error ?? "Not quite — give it another go.");
          await loadChallenge();
          return;
        }
        writeGateToken(j.token);
        setOk(true);
      } catch {
        setError("Couldn't reach the server. Try again.");
        await loadChallenge();
      } finally {
        setBusy(false);
      }
    },
    [challenge, loadChallenge],
  );

  const tap = useCallback(() => {
    if (!spec || !armed.current || busy || round >= ROUND_COUNT) return;
    const t = shownAt.current;
    if (t <= 0) return; // nothing drawn yet
    armed.current = false;

    if (Math.abs(needleAt(spec.period, t) - spec.center) > spec.halfWidth) {
      setError("Missed the green — starting over.");
      void loadChallenge();
      return;
    }

    const all = [...taps.current, t];
    taps.current = all;
    if (all.length >= ROUND_COUNT) void submit(all);
    else setRound(all.length);
  }, [spec, busy, round, submit, loadChallenge]);

  // Space and Enter play too, so it isn't mouse-only.
  useEffect(() => {
    if (ok !== false) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === "Space" || e.code === "Enter") {
        e.preventDefault();
        tap();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [ok, tap]);

  if (ok === null) return null;
  if (ok) return <>{children}</>;

  return (
    <main className="min-h-screen grid place-items-center px-4">
      <div className="w-full max-w-sm rounded-2xl bg-surface border border-line p-6 text-center">
        <Flame size={26} strokeWidth={2} className="mx-auto text-brand" />
        <h1 className="mt-3 text-lg font-semibold text-fg">Cook it perfectly</h1>
        <p className="mt-1.5 text-sm text-faint">
          Tap when the needle is in the green. Three in a row and
          you&apos;re in.
        </p>

        <button
          type="button"
          onClick={tap}
          disabled={busy || !spec}
          aria-label="Tap when the needle is in the green band"
          className="mt-4 w-full select-none touch-manipulation rounded-xl bg-recess border border-line p-4 disabled:opacity-50 focus:border-brand outline-none"
        >
          {spec && <Dial spec={spec} needleRef={needle} />}
          <span className="mt-2 block text-xs font-medium text-faint">
            {busy
              ? "Checking…"
              : `Round ${Math.min(round + 1, ROUND_COUNT)} of ${ROUND_COUNT}`}
          </span>
        </button>

        <div className="mt-3 flex justify-center gap-1.5">
          {Array.from({ length: ROUND_COUNT }, (_, i) => (
            <span
              key={i}
              className={`h-1.5 w-8 rounded-full transition-colors ${
                i < round ? "bg-brand" : "bg-line"
              }`}
            />
          ))}
        </div>

        {busy && (
          <LoaderCircle
            size={16}
            className="mx-auto mt-3 animate-spin text-faint"
          />
        )}
        {error && (
          <p role="alert" className="mt-3 text-sm text-red-500">
            {error}
          </p>
        )}
      </div>
    </main>
  );
}

// ── the gauge ────────────────────────────────────────────────
const W = 260;
const H = 140;
const CX = W / 2;
const CY = H - 14;
const R = 104;

/** Fraction along the dial (0 = left) → a point on the arc. */
function polar(frac: number, r: number): [number, number] {
  const a = Math.PI * (1 - frac);
  return [CX + r * Math.cos(a), CY - r * Math.sin(a)];
}

function arc(from: number, to: number, r: number): string {
  const [x0, y0] = polar(from, r);
  const [x1, y1] = polar(to, r);
  return `M ${x0} ${y0} A ${r} ${r} 0 0 1 ${x1} ${y1}`;
}

function Dial({
  spec,
  needleRef,
}: {
  spec: RoundSpec;
  needleRef: React.MutableRefObject<SVGLineElement | null>;
}) {
  const lo = Math.max(0, spec.center - spec.halfWidth);
  const hi = Math.min(1, spec.center + spec.halfWidth);
  const [nx, ny] = polar(0, R - 6);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" aria-hidden="true">
      <path
        d={arc(0, 1, R)}
        fill="none"
        strokeWidth={14}
        strokeLinecap="round"
        className="stroke-line"
      />
      <path
        d={arc(lo, hi, R)}
        fill="none"
        strokeWidth={14}
        strokeLinecap="butt"
        stroke="#16a34a"
      />
      <line
        ref={needleRef}
        x1={CX}
        y1={CY}
        x2={nx}
        y2={ny}
        strokeWidth={3}
        strokeLinecap="round"
        className="stroke-fg"
      />
      <circle cx={CX} cy={CY} r={7} className="fill-fg" />
    </svg>
  );
}
