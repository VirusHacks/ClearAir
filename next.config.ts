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
  // The 3D map moved from /simulation to /map; keep old links and bookmarks working.
  async redirects() {
    return [
      { source: "/simulation", destination: "/map", permanent: true },
      ...["from", "to", "fixture"].map(key => ({
        source: "/", has: [{ type: "query" as const, key }], destination: "/app", permanent: false,
      })),
    ];
  },
  partialPrefetching: true,
};

export default nextConfig;
