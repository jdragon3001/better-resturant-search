"use client";

import { useEffect, useRef, useState } from "react";
import { Info } from "lucide-react";

/**
 * Small "what does this mean?" marker. Opens on hover for mice and on
 * click/focus for touch and keyboard.
 */
export function InfoTip({
  children,
  align = "right",
  size = 13,
}: {
  children: React.ReactNode;
  align?: "left" | "right";
  size?: number;
}) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <span
      ref={wrap}
      className="relative inline-flex align-middle"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        aria-label="More information"
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation();
          e.preventDefault();
          setOpen((v) => !v);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        className="text-faint hover:text-fg transition-colors"
      >
        <Info size={size} strokeWidth={2} />
      </button>

      {open && (
        <span
          role="tooltip"
          className={`absolute z-50 bottom-full mb-2 w-60 rounded-lg border border-line bg-surface px-3 py-2 text-[11px] font-normal leading-relaxed text-muted shadow-lg normal-case tracking-normal ${
            align === "right" ? "right-0" : "left-0"
          }`}
        >
          {children}
        </span>
      )}
    </span>
  );
}
