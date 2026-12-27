import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // @ael-label static-export
  output: 'export',
  basePath: process.env.NEXT_PUBLIC_BASE_PATH || '/cocktails',
  reactStrictMode: true,
  reactCompiler: true,
  typedRoutes: true,
  // Next's own type check runs TypeScript without `--runExternalCode`, which
  // the tsconfig's content mapper (the data package's `.podcast` files)
  // requires and the TypeScript API gives Next no way to pass. The `build`
  // script runs `tsc --noEmit --runExternalCode` in its place.
  typescript: { ignoreBuildErrors: true },
  experimental: {
    cpus: 8,
    staticGenerationMaxConcurrency: 4,
    turbopackRustReactCompiler: true,
    // A warm cache only speeds up compilation (~2s of a ~19s build). Static
    // export regenerates all 4409 pages every time, and that dominates. Warm
    // builds measured no faster than cold ones, and the cache is 75MB (58MB
    // compressed) to carry between CI runs, so it is not worth restoring.
    turbopackFileSystemCacheForBuild: false,
  },
};

export default nextConfig;
