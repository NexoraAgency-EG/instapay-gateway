// Not TypeScript: `next start` would load the compiler, which starts one thread per processor.
/** @type {import("next").NextConfig} */
const nextConfig = {
  output: process.env.NEXT_STANDALONE === "true" ? "standalone" : undefined,
  outputFileTracingRoot: import.meta.dirname,
  outputFileTracingIncludes: { "/docs/[[...slug]]": ["./docs/{ar,en}/*.md"] },
  poweredByHeader: false,
  experimental: process.env.NEXT_BUILD_CPUS
    ? { cpus: Number(process.env.NEXT_BUILD_CPUS) }
    : undefined,
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
