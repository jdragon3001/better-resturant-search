"use client";

import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";

const KEY = "fork-theme";

export function ThemeToggle() {
  // `null` until mounted so server and client markup agree; the real
  // theme is already on <html> from the bootstrap script in layout.tsx.
  const [dark, setDark] = useState<boolean | null>(null);

  useEffect(() => {
    setDark(document.documentElement.classList.contains("dark"));
  }, []);

  const toggle = () => {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle("dark", next);
    try {
      localStorage.setItem(KEY, next ? "dark" : "light");
    } catch {
      // private browsing — theme just won't persist
    }
  };

  const Icon = dark ? Sun : Moon;
  return (
    <button
      onClick={toggle}
      aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
      title={dark ? "Switch to light mode" : "Switch to dark mode"}
      className="grid place-items-center w-9 h-9 rounded-lg border border-line bg-surface text-muted hover:text-fg hover:bg-recess transition-colors"
    >
      {dark === null ? (
        <span className="w-[18px] h-[18px]" />
      ) : (
        <Icon size={18} strokeWidth={1.75} />
      )}
    </button>
  );
}
