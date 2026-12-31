import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // @ael-label static-export
  output: 'export',
  // Each route exports as `<route>/index.html` instead of `<route>.html`:
  // GitHub Pages answers /route/ with that index.html and 301s /route to
  // /route/, so both URL forms reach the page. Without it the slash form —
  // the one external links and Search Console's 404 report carry — 404s.
  // This is the canonical URL form too: Next appends the slash to
  // `alternates.canonical` and og:url, the sitemap follows it
  // (next-sitemap.config.js), and every internal Link renders it.
  trailingSlash: true,
  // Production serves the app from the domain root (indexoti.ca); PR previews
  // override this with /pr-preview/pr-N. The default is '' rather than a repo
  // segment, and the env override is `??` so an explicit '' survives.
  basePath: process.env.NEXT_PUBLIC_BASE_PATH ?? '',
  reactStrictMode: true,
  reactCompiler: true,
  typedRoutes: true,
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
