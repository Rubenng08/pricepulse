import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        surface: { 950: "#0a0b10", 900: "#101218", 800: "#171a22", 700: "#1f2430", 600: "#2a3040" },
        line: { DEFAULT: "#242a38", strong: "#323a4d" },
        accent: { DEFAULT: "#6366f1", bright: "#818cf8", glow: "#4f46e5" },
        ok: "#22c55e",
        warn: "#eab308",
        bad: "#ef4444",
        muted: "#8b93a7",
      },
      fontFamily: {
        sans: ["Inter", "system-ui", "-apple-system", "Segoe UI", "sans-serif"],
        mono: ["JetBrains Mono", "ui-monospace", "monospace"],
      },
    },
  },
  plugins: [],
};
export default config;
