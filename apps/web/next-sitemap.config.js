import { loadSitemapLastmod } from './tools/sitemap-lastmod.ts';

/**
 * Each URL's own last change — the git date of the data file behind the page
 * (tools/sitemap-lastmod.ts), not the build's clock. next-sitemap's
 * `autoLastmod` would stamp every URL with `new Date()`, which moves on every
 * deploy and so tells Google nothing about what actually changed.
 */
const lastmodFor = loadSitemapLastmod();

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
  // the page's own lastmod.
  transform: async (siteConfig, path) => ({
    loc: path,
    lastmod: lastmodFor?.(path),
    alternateRefs: [],
    trailingSlash: siteConfig.trailingSlash,
  }),
};

export default config;
