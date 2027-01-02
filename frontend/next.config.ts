import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  typedRoutes: true,
  async rewrites() {
    const apiOrigin = process.env.API_ORIGIN || "http://127.0.0.1:5000";
    return [
      "/api/v1/auth/:path*",
      "/api/auth/send-otp",
      "/api/auth/verify-otp",
      "/api/loans",
      "/api/loans/:id/repay",
      "/api/v1/market/prices",
      "/api/v1/market/assets",
      "/api/v1/market/candles",
      "/api/v1/portfolio",
      "/api/v1/leaderboard",
      "/api/v1/wallet/:path*",
      "/api/v1/trades",
    ].map((source) => ({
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
