import fs from 'node:fs/promises';
import lodashMemoize from 'lodash/memoize';
import { DATA_ROOT } from './constants';

/**
 * Drop-in replacement for `lodash/memoize` shared by all data modules.
 *
 * Data files are immutable in production and tests, so memoized results live
 * for the whole process. The Next.js dev server is the exception: JSON files
 * are edited while the server runs, and Turbopack cannot watch them (they are
 * read with `node:fs` at runtime, never imported). So in development we watch
 * the data directory ourselves and clear every registered cache when a JSON
 * file changes. The next request then re-reads the files from disk.
 */

type Cache = { clear: () => void };

declare global {
  var __cocktailsDataCaches: Cache[] | undefined;
  var __cocktailsDataWatcherActive: boolean | undefined;
}

// Shared through globalThis so every module instance registers into (and is
// invalidated through) the same registry. The dev server may load this module
// more than once, e.g. after hot updates.
const caches: Cache[] = globalThis.__cocktailsDataCaches ?? [];
globalThis.__cocktailsDataCaches = caches;

/**
 * Clear every registered cache when a data JSON file changes under the dev
 * server. `fs.watch`'s promise form is an async iterator over the same events
 * — one `for await` per watched tree, started once per process.
 */
async function watchDataFiles() {
  try {
    for await (const { filename } of fs.watch(DATA_ROOT, { recursive: true })) {
      if (typeof filename !== 'string' || !filename.endsWith('.json')) continue;

      for (const cache of caches) cache.clear();
      // console.warn because the lint rule allows only warn/error; a dev-only
      // notice still belongs in the terminal, next to the watch errors below.
      console.warn(`[cocktails/data] ${filename} changed, cache cleared`);
    }
  } catch (error) {
    // Watching is only a dev convenience; never break data loading over it.
    console.warn('[cocktails/data] dev file watching failed:', error);
  }
}

function watchDataFilesInDev() {
  if (process.env.NODE_ENV !== 'development') return;
  if (globalThis.__cocktailsDataWatcherActive) return;
  globalThis.__cocktailsDataWatcherActive = true;

  // The iterator never resolves on its own: it holds the watcher open for the
  // life of the process, so this is a detached promise, not an await.
  void watchDataFiles();
}

export default function memo<T extends (...args: never[]) => unknown>(
  fn: T,
  resolver?: (...args: Parameters<T>) => string,
): T {
  const memoized = lodashMemoize(fn, resolver);

  caches.push({
    clear: () => {
      memoized.cache.clear?.();
    },
  });
  watchDataFilesInDev();

  return memoized;
}
