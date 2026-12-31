import { loadSitemapLastmod } from './tools/sitemap-lastmod.ts';

/**
 * Each URL's own last change — the git date of the data file behind the page
 * (tools/sitemap-lastmod.ts), not the build's clock. next-sitemap's
 * `autoLastmod` would stamp every URL with `new Date()`, which moves on every
 * deploy and so tells Google nothing about what actually changed.
 *
 * The load is one promise for the whole run, awaited by the (async) transform:
 * next-sitemap requires this file, and a module it requires cannot hold a
 * top-level await.
 */
const lastmod = loadSitemapLastmod();

/** @type {import('next-sitemap').IConfig} */
const config = {
  siteUrl: 'https://indexoti.ca',
  // The export is served with trailing slashes (next.config.ts), and
  // next-sitemap reads the option from this file only when the app exports
  // (`output: 'export'` skips its export-marker probe), so the sitemap would
  // otherwise list the no-slash form that 301s.
  trailingSlash: true,
  generateRobotsTxt: true,
  outDir: 'out',
  exclude: [
    // The offline fallback is an internal service-worker page, not site
    // content (also noindex in app/offline/page.tsx).
    '/offline',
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
    lastmod: (await lastmod)?.(path),
    alternateRefs: [],
    trailingSlash: siteConfig.trailingSlash,
  }),
};

export default config;
