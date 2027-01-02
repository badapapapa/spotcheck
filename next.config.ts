import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Static export: `next build` writes plain HTML/JS/CSS to `out/`, which
  // Cloudflare Pages serves. There is no server at runtime.
  output: "export",
  // The default image loader needs a server; static export requires this.
  images: { unoptimized: true },
  turbopack: {
    // unzipper's optional Amazon S3 support: not installed, never used.
    resolveAlias: { "@aws-sdk/client-s3": "./lib/no-s3.ts" },
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
