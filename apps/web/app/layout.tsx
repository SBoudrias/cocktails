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
import {
  SITE_SOCIAL_IMAGE,
  SITE_TITLE,
  TITLE_TEMPLATE,
  socialMetadata,
} from '#/modules/seo/seoMetadata';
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
// How many night-sky layers the shell lays down: globals.css staggers them
// into side-by-side columns from md up (the strip is 750px, so a 1440px
// window would otherwise show the same stars left and right of the column).
const SKY_LAYERS = 6;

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
  // The brand card every link preview falls back to. A recipe page carries
  // its own instead (see the recipe route's generateMetadata).
  ...socialMetadata([SITE_SOCIAL_IMAGE]),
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
  // exactly the lcp-discovery-insight failure the leaves once lost on.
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
      <body
        className={spaceGrotesk.variable}
        style={{
          // The night sky is the document's own ground, not the shell's:
          // the opaque strip (750px wide, holding the sky color, the
          // beach-style glowing stars and the amplified cloud wisps) tiles
          // across the whole viewport, so a wide screen's shell widens over
          // one unbroken sky. Below md it is still centered on a column that
          // is centered in the viewport, so it lands exactly where the
          // column's own sky layer did. Its tile seams are flat sky color at
          // the strip's edges — no visible join.
          //
          // The image is the one thing this element has to inline (the strip
          // is a hashed asset import); globals.css places the layers, since
          // it alone can change them at a breakpoint. The strip is listed
          // once per layer it needs from md up, where each one becomes its
          // own 750px column at a different phase down the strip; below md
          // every layer sits on top of the last and the sky is one tile
          // repeated both ways.
          backgroundImage: Array.from(
            { length: SKY_LAYERS },
            () => `url(${nightSkyStrip.src})`,
          ).join(', '),
        }}
      >
        <NuqsAdapter>
          {/* The app shell: the 600px mobile column, widening at md and lg
              (--shell-max-w). Its own art — the tiki leaves at the top and
              the beach scene anchored to the bottom (its sky fades in over
              ~190px via alpha baked into the webp) — rides a layer behind
              the content, centered at min(100%,750px); at lg the art's
              outer edges fade into the night sky (.shell-art) instead of
              cropping at the 750px webp's edge. */}
          <div className="relative mx-auto flex min-h-screen max-w-(--shell-max-w) flex-col lg:px-6">
            <div
              aria-hidden
              className="shell-art pointer-events-none absolute inset-0 -z-10"
              style={{
                backgroundImage: `url(${tikiLeavesTop.src}), url(${tikiBeachDivider.src})`,
                backgroundSize: 'min(100%,750px) auto, min(100%,750px) auto',
                backgroundPosition: 'center 40px, bottom center',
                backgroundRepeat: 'no-repeat, no-repeat',
              }}
            />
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
