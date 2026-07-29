import type { Config } from "tailwindcss";

/** `bg-surface`, `text-muted/60`, … all resolve to the CSS vars in globals.css. */
const token = (name: string) => `rgb(var(--${name}) / <alpha-value>)`;

const config: Config = {
  darkMode: "class",
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        bg: token("bg"),
        surface: token("surface"),
        recess: token("recess"),
        line: token("line"),
        fg: token("fg"),
        muted: token("muted"),
        faint: token("faint"),
        brand: {
          DEFAULT: token("brand"),
          tint: token("brand-tint"),
        },
        gold: token("gold"),
        good: token("good"),
        warn: {
          DEFAULT: token("warn"),
          tint: token("warn-tint"),
        },
        bad: token("bad"),
      },
      fontFamily: {
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};

export default config;
