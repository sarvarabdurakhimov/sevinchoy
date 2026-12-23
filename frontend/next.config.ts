import type { NextConfig } from "next";

// Backend manzili (server tomonida). Brauzer /api ga so'raydi, Next.js uni backendga uzatadi —
// shunda sayt va Mini App bitta manzildan ishlaydi.
const BACKEND = process.env.BACKEND_URL || "http://127.0.0.1:8000";

const nextConfig: NextConfig = {
  // Railway (Docker) uchun mustaqil build (Dockerfile'da STANDALONE=true)
  ...(process.env.STANDALONE === "true" ? { output: "standalone" as const } : {}),
  cacheComponents: true,
  partialPrefetching: true,
  // Django manzillari "/" bilan tugaydi — olib tashlanmasin
  skipTrailingSlashRedirect: true,
  async rewrites() {
    return [
      { source: "/api/:path*", destination: `${BACKEND}/api/:path*/` },
      { source: "/media/:path*", destination: `${BACKEND}/media/:path*` },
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
