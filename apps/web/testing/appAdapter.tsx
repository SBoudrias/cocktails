import { MemoryRouterProvider } from 'next-router-mock/MemoryRouterProvider';
import { NuqsAdapter } from 'nuqs/adapters/react';
import type { ReactNode } from 'react';
import { renderToString } from 'react-dom/server';
import { afterEach } from 'vitest';
// The app's client setup: enables nuqs history sync, as in the browser.
import '#/instrumentation-client';
import { withVirtuosoViewport } from '#/vitest.setup';

/**
 * Mount a page under the app's own URL adapter (not nuqs's testing
 * adapter): nuqs writes go through the patched History API, so the URL is
 * observable as window.location — the testing adapter keeps its query in
 * an internal ref that neither location nor the mock router sees.
 *
 * Importing the module also resets window.history after every test in the
 * file: the adapter writes the real location, and a query one test typed
 * must not leak into the next.
 */
afterEach(() => {
  window.history.replaceState(null, '', '/');
});

export function withAppAdapter(ui: ReactNode) {
  return (
    <MemoryRouterProvider>
      <NuqsAdapter>{withVirtuosoViewport(ui)}</NuqsAdapter>
    </MemoryRouterProvider>
  );
}

/** A page's HTML as the server prerenders it: what the first paint ships. */
export function pageHtml(ui: ReactNode): string {
  return renderToString(withAppAdapter(ui));
}
