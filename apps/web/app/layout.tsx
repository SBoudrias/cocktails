// ui-sdk default styles: must load before globals.css so the app's own
// CSS can override them.
import '@ui-sdk/core/web.css';
import './globals.css';
import type { Metadata, Viewport } from 'next';
import { Space_Grotesk } from 'next/font/google';
// Not nuqs/adapters/next/app: it reads useSearchParams(), which makes every
// page that reads a query param render client-only under `output: 'export'`.
// The React adapter reads location.search after hydration and renders the
// "no params" state on the server, so pages prerender their full content.
// instrumentation-client.ts makes it follow Next router navigations.
import { NuqsAdapter } from 'nuqs/adapters/react';
import 'core-js/modules/es.object.group-by.js';
import { preload } from 'react-dom';
import AppFooter from '#/components/layout/AppFooter';
import DeferredAnalytics from '#/components/layout/DeferredAnalytics';
import FullscreenHelper from '#/components/layout/FullscreenHelper';
import AppToasts from '#/components/pwa/AppToasts';
import PullToUpdate from '#/components/pwa/PullToUpdate';
import PwaStatus from '#/components/pwa/PwaStatus';
import { SITE_TITLE, TITLE_TEMPLATE } from '#/modules/seoMetadata';
import nightSkyStrip from '../../../public/night-sky-strip.webp';
import tikiBeachDivider from '../../../public/tiki-beach-divider.webp';
import tikiLeavesTop from '../../../public/tiki-leaves-top.webp';

// Space Grotesk: the app's face, picked from the fun-refinements page.
// One latin-only variable file (300–700 covers every weight the app uses —
// 400 body plus a few font-medium; nothing bolds), so the PWA precache
// carries ~22 kb instead of Roboto's 9-subset ~204 kb.
const spaceGrotesk = Space_Grotesk({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-app',
});

const description =
  'Browse thousands of cocktail recipes from books, bars, YouTube channels and podcasts, with ingredients, substitutes and calculators.';

// Same expression as next.config.ts: the deploy root moves with the base
// path ('' in production — the app sits at the domain root — and
// /pr-preview/pr-N on PR previews). Metadata URLs must follow it, or
// previews emit links to the production site (broken icons, manifest,
// sitemap, canonicals).
const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? '';

// The origin metadata URLs resolve against: the production domain by
// default, or the Netlify preview host on PR builds (preview.yml sets it
// alongside NEXT_PUBLIC_BASE_PATH, so canonical/OG URLs point at the URL
// the preview is actually served from).
const siteOrigin = process.env.NEXT_PUBLIC_SITE_ORIGIN || 'https://indexoti.ca';

// PR preview builds are transient (deleted when their PR closes) and live on
// the preview origin; they must not be indexed. Sitemaps cannot express
// that — next-sitemap's siteUrl is the production URL in every build, so
// preview sitemaps list production URLs only, and excluding pr-preview paths
// there would be a no-op. noindex on the page level is the mechanism that
// actually stops crawlers from picking preview URLs up.
const isPreview = basePath.includes('/pr-preview/');

// The brand card every link preview falls back to (tools/generate-share-card.ts,
// committed as a PNG): 1200×630 is the size the card renderers expect — the
// summary_large_image twitter card and og:image alike. Pages do not carry art
// of their own: the export is static, so there is no endpoint to draw a card
// per recipe at request time.
const socialImage = {
  // Relative to metadataBase, which already carries the origin and the
  // basePath: a leading `/` would be joined onto that pathname again (Next
  // resolves image URLs with path.posix.join), doubling the preview's
  // /pr-preview/pr-N prefix.
  url: 'share-card.png',
  width: 1200,
  height: 630,
  alt: 'Indexotica: Tiki & Cocktails',
};

export const metadata: Metadata = {
  // A plain string, not `new URL(...)`: metadataBase accepts either, and
  // building a URL object from the env-derived basePath reads as a runtime
  // URL to static analysis (react-doctor's no-unguarded-throwing-parse-call),
  // though it is evaluated at build time and cannot actually throw.
  metadataBase: `${siteOrigin}${basePath}/`,
  ...(isPreview ? { robots: { index: false } } : {}),
  manifest: `${basePath}/manifest.webmanifest`,
  title: {
    // The home page's own title, and the fallback for a page that sets none.
    default: SITE_TITLE,
    // Child pages title themselves without the brand: the template appends
    // it, so a page title's own budget is what 60 characters leave of it.
    template: TITLE_TEMPLATE,
  },
  description,
  alternates: { canonical: './' },
  openGraph: {
    siteName: 'Indexotica',
    type: 'website',
    locale: 'en_US',
    // './' resolves against the page's own route, so each page's og:url is
    // its canonical URL (`alternates.canonical` above, same value).
    url: './',
    images: [socialImage],
  },
  // The wide card, for the wide art the site now ships: a `summary` card would
  // show the 1200×630 card as a thumbnail beside the text.
  twitter: { card: 'summary_large_image', images: [socialImage] },
  icons: {
    // Setting `icons` in metadata overrides Next's automatic app/favicon.ico
    // <link> emission, so declare the basePath-scoped favicon explicitly
    // alongside the 192px PNG icon and the Apple touch icon.
    icon: [
      {
        url: `${basePath}/favicon.ico`,
        sizes: '16x16 32x32 48x48',
        type: 'image/x-icon',
      },
      {
        url: `${basePath}/icons/icon-192.png`,
        sizes: '192x192',
        type: 'image/png',
      },
    ],
    apple: [
      {
        url: `${basePath}/icons/apple-touch-icon.png`,
        sizes: '180x180',
        type: 'image/png',
      },
    ],
  },
};

// No maximum-scale/user-scalable: capping the zoom fails Lighthouse's
// meta-viewport audit (WCAG 1.4.4) — pinch zoom stays available on the
// installed app and the browser tab alike.
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  interactiveWidget: 'overlays-content',
  themeColor: '#0A1420',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // The LCP image: the tiki leaves, painted as the app shell's first
  // background layer (the shell div's inline style below, the element
  // Chrome records as the LCP). A CSS background is requested late and at
  // low priority; React's preload hint asks for it with fetchpriority=high
  // — Lighthouse's lcp-discovery-insight.
  preload(tikiLeavesTop.src, { as: 'image', fetchPriority: 'high' });
  // The same art stack's second layer: the beach scene, anchored to the
  // bottom of the shell. On the short pages (a bottle, a category with a
  // few members) it reaches well into the first screen and paints over the
  // leaves, so Chrome records it — not the leaves — as the LCP image. Left
  // to the CSS background it is discovered late and unhinted, which is
  // exactly the lcp-discovery-insight failure the leaves lost in #823.
  preload(tikiBeachDivider.src, { as: 'image', fetchPriority: 'high' });
  return (
    <html lang="en" data-prefers-color-scheme="dark" style={{ colorScheme: 'dark' }}>
      <head>
        <link
          rel="sitemap"
          type="application/xml"
          title="Sitemap"
          href={`${basePath}/sitemap.xml`}
        />
      </head>
      <body className={spaceGrotesk.variable}>
        <NuqsAdapter>
          {/* The app shell: a 600px column carrying the night sky as fixed
              background layers, painted here topmost first: the tiki leaves
              at the top, the beach scene anchored to the bottom (its sky
              fades in over ~190px via alpha baked into the webp), and one
              night-sky strip beneath both — an opaque webp holding the sky
              color, the beach-style glowing stars and the amplified cloud
              wisps, with wisps faded to nothing at the column's crop lines
              (75/675) so nothing is sliced against the flat body on
              desktop. The strip is 750px wide, wider than the column, so its
              left/right tile seams stay clipped out of view. */}
          <div
            className="mx-auto flex min-h-screen max-w-[600px] flex-col"
            style={{
              backgroundImage: `url(${tikiLeavesTop.src}), url(${tikiBeachDivider.src}), url(${nightSkyStrip.src})`,
              backgroundSize: 'min(100%,750px) auto, min(100%,750px) auto, 750px auto',
              backgroundPosition: 'center 40px, bottom center, center top',
              backgroundRepeat: 'no-repeat, no-repeat, repeat-y',
            }}
          >
            {/* The one <main> landmark for every page (Lighthouse
                landmark-one-main; from the PWA audit's unmerged fix). */}
            <main className="grow">{children}</main>
            <AppFooter />
          </div>
        </NuqsAdapter>
        <FullscreenHelper />
        {/* The PWA surfaces: the pull-to-update gesture (standalone apps
            only), the listeners that fire toasts on install availability,
            offline, and service-worker updates, and the one host that
            paints them. */}
        <PullToUpdate />
        <PwaStatus />
        <AppToasts />
        <DeferredAnalytics gaId="G-XSDN5REM9F" />
      </body>
    </html>
  );
}
