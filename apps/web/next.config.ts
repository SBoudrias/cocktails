import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // @ael-label static-export
  output: 'export',
  // Production serves the app from the domain root (indexoti.ca); PR previews
  // override this with /pr-preview/pr-N. The default is '' rather than a repo
  // segment, and the env override is `??` so an explicit '' survives.
  basePath: process.env.NEXT_PUBLIC_BASE_PATH ?? '',
  reactStrictMode: true,
  reactCompiler: true,
  typedRoutes: true,
  turbopack: { root: '/Users/simon.boudrias' },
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
