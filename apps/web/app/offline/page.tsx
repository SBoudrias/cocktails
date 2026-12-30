import type { Metadata } from 'next';
import Link from 'next/link';
import AppHeader from '#/components/AppHeader';
import PageColumn from '#/components/layout/PageColumn';
import TikiMark from '#/components/TikiMark';
import { getRecipeListUrl } from '#/modules/url';

export const metadata: Metadata = {
  title: 'Offline',
  description:
    'Indexotica cannot reach the network right now. Pages you opened before are still here, and all recipes are one tap away once you are back online.',
  // The offline fallback is an internal SW page, not site content: keep it
  // out of search indexes and the sitemap (also excluded in
  // next-sitemap.config.js).
  robots: { index: false },
};

/**
 * The offline fallback the service worker serves for navigations that are
 * neither reachable nor cached. A server-rendered page like any other: it
 * works offline because every _next/ asset it loads is precached.
 */
export default function OfflinePage() {
  return (
    <>
      {/* The root layout carries the one <main> landmark; per-page mains
          would nest (Lighthouse landmark-one-main). */}
      <PageColumn>
        <AppHeader title="Indexotica" />
        <div className="flex flex-col items-center gap-4 px-4 pt-16 text-center">
          <TikiMark variant="detailed" size={80} opacity={0.65} />
          <h2 className="text-2xl leading-8 font-normal">You are offline</h2>
          <p className="max-w-[420px] text-base">
            This page is not available without a connection, and you have not visited it
            before. Pages you have opened recently still work offline.
          </p>
          {/* The base layer's anchors stay undecorated; this one carries the
              primary color. */}
          <Link href={getRecipeListUrl()} className="text-base text-primary">
            Go to all recipes
          </Link>
        </div>
      </PageColumn>
    </>
  );
}
