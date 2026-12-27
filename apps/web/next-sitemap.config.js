/** @type {import('next-sitemap').IConfig} */
const config = {
  siteUrl: 'https://indexoti.ca',
  generateRobotsTxt: true,
  outDir: 'out',
  exclude: [
    // The offline fallback is an internal service-worker page, not site
    // content (also noindex in app/offline/page.tsx).
    '/offline',
    // A client-side redirect to /list/recipes — nothing to index.
    '/search',
    // The PWA manifest and the two JSON files the app fetches at runtime
    // (/data/catalog.json, /data/search-index.json) are not pages.
    '/manifest.webmanifest',
    '/data/*',
  ],
  // next-sitemap stamps every URL with a fixed changefreq and priority by
  // default; Google ignores both, so the sitemap carries only the loc and
  // the build's lastmod.
  transform: async (siteConfig, path) => ({
    loc: path,
    lastmod: siteConfig.autoLastmod ? new Date().toISOString() : undefined,
    alternateRefs: [],
    trailingSlash: siteConfig.trailingSlash,
  }),
};

export default config;
