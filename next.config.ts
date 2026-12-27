import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Self-contained server bundle for the Lambda deployment (infra/web).
  output: "standalone",
  devIndicators: false,
  // Set by cloud/scripts/deploy.sh when the site runs without CloudFront: hashed
  // build assets are then served from S3 instead of the web Lambda.
  assetPrefix: process.env.NEXT_ASSET_PREFIX || undefined,
  experimental: {
    agentFeedback: true,
  },
  cacheComponents: true,
  // `next dev` logs every request URL; a trip's query string holds the user's
  // (rounded) coordinates, which ClearAir never logs.
  logging: {
    incomingRequests: { ignore: [/^\/(?:api\/trip|app)\/?(?:\?|$)/, /^\/\?/, /^\/api\/winter(?:\/\w+)?\/?(?:\?|$)/] },
  },
  poweredByHeader: false,
  async headers() {
    return [{
      source: "/:path*",
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        // Trips use the location; Ask ClearAir uses the microphone. Nothing else is needed.
        { key: "Permissions-Policy", value: "geolocation=(self), microphone=(self), camera=(), payment=()" },
      ],
    }];
  },
  // The older full-screen maps are gone; their links open the app's Map tab.
  async redirects() {
    return [
      ...["/simulation", "/map", "/map/mumbai"].map(source => ({ source, destination: "/app?task=map", permanent: false })),
      ...["from", "to", "fixture"].map(key => ({
        source: "/", has: [{ type: "query" as const, key }], destination: "/app", permanent: false,
      })),
    ];
  },
  partialPrefetching: true,
};

export default nextConfig;
