import { enableHistorySync } from 'nuqs/adapters/react';

// Next.js runs this file in the browser before the app hydrates: global
// client-side setup goes here.

// The layout's nuqs React adapter only sees URL changes made by nuqs itself.
// Next's router changes the URL through history.pushState/replaceState (a
// Link to another list, a back navigation): patch them so nuqs state follows
// those navigations too.
enableHistorySync();

// Register the service worker (public/sw.js), production only: under
// `next dev` the fetch handler would cache-first Turbopack's dev chunks
// (keyed by module path, not content), serving stale code after edits —
// painful to debug and persistent across dev sessions on localhost.
//
// Same scope as the app: in production the SW lives at /sw.js and controls
// the whole origin; under a preview base path it lives at
// /pr-preview/pr-N/sw.js and controls the preview's pages and assets only.
// Registration is the same under a preview basePath, since the base path is
// mirrored in this module too.
//
// The explicit path (not the Next.js guide's `new URL('../sw.js',
// import.meta.url)`) is required by the static export: this module ships in
// hashed chunks under /_next/static/chunks/, so import.meta.url resolves to
// a chunk URL, not the site root; and the deploy root moves with the
// basePath (the site root, or /pr-preview/pr-N on PRs).
const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? '';

/**
 * A service worker that fails to register costs offline support, not the
 * page: report the failure and let the app run without it.
 */
async function registerServiceWorker() {
  try {
    await navigator.serviceWorker.register(`${basePath}/sw.js`, {
      updateViaCache: 'none',
    });
  } catch (error) {
    console.error('service worker registration failed', error);
  }
}

if (
  process.env.NODE_ENV === 'production' &&
  typeof navigator !== 'undefined' &&
  'serviceWorker' in navigator
) {
  void registerServiceWorker();
}
