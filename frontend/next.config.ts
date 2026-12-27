import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  async rewrites() {
    const apiOrigin = process.env.API_ORIGIN || "http://127.0.0.1:5000";
    return ["/api/v1/auth/:path*", "/api/v1/market/prices", "/api/v1/portfolio"].map((source) => ({
      source,
      destination: apiOrigin + source,
    }));
  },
  cacheComponents: true,
  partialPrefetching: true,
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
