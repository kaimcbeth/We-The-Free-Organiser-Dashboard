import type { NextConfig } from "next";

// Every page in this app shows live, per-organiser data, so pages are
// rendered fresh on each request rather than pre-built.
const nextConfig: NextConfig = {
  cacheComponents: false,
  partialPrefetching: false,
  // Members-only files (src/app/files/[name]) are read from /files at run time.
  outputFileTracingIncludes: {
    "/files/[name]": ["./files/**/*"],
  },
  // The offline movie player (opened from a laptop's files) checks this page
  // for a newer version, so it may be read from anywhere.
  // Outreach Companion's iron card (plain HTML, public): /iron
  async rewrites() {
    return [
      { source: "/iron", destination: "/outreach/iron.html" },
      { source: "/zinc", destination: "/outreach/zinc.html" },
      { source: "/iodine", destination: "/outreach/iodine.html" },
      { source: "/b6", destination: "/outreach/b6.html" },
      { source: "/vitamin-a", destination: "/outreach/vitamin-a.html" },
      { source: "/protein", destination: "/outreach/protein.html" },
      { source: "/creatine", destination: "/outreach/creatine.html" },
      { source: "/nutrients", destination: "/outreach/nutrients.html" },
      { source: "/bible", destination: "/outreach/bible.html" },
      { source: "/satiety", destination: "/outreach/satiety.html" },
      // Its menu of nutrient cards (only the live ones)
      { source: "/outreach", destination: "/outreach/index.html" },
    ];
  },
  async headers() {
    return [
      {
        source: "/resources/movie-player.html",
        headers: [
          { key: "Access-Control-Allow-Origin", value: "*" },
          { key: "Cache-Control", value: "no-cache" },
        ],
      },
      {
        source: "/outreach/:file*",
        headers: [{ key: "Cache-Control", value: "no-cache" }],
      },
      // Windows chat helper: PowerShell reads these as UTF-8 text.
      ...["install.ps1", "relay.ps1"].map((f) => ({
        source: `/beeper/${f}`,
        headers: [
          { key: "Content-Type", value: "text/plain; charset=utf-8" },
          { key: "Cache-Control", value: "no-cache" },
        ],
      })),
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
