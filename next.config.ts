import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: process.env.NEXT_STANDALONE === "true" ? "standalone" : undefined,
  outputFileTracingRoot: path.join(__dirname),
  outputFileTracingIncludes: { "/docs/[[...slug]]": ["./docs/{ar,en}/*.md"] },
  poweredByHeader: false,
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
