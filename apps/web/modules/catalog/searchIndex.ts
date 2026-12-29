import { createSharedJson } from '#/modules/catalog/sharedJson';
import type { SearchIndex } from '#/modules/search/buildSearchIndex';
import { normalizeSearchText } from '#/modules/search/normalizeSearchText';

export const { load: loadSearchIndex, getLoaded: getLoadedSearchIndex } =
  createSharedJson<SearchIndex>('data/search-index.json');

/**
 * Start loading without waiting for the result (search box focus, idle time).
 * Errors are swallowed here and surface on the next `loadSearchIndex` call.
 */
export function preloadSearchIndex(): void {
  void preload();
}

/** The preload itself: a failure is kept out of `preloadSearchIndex`'s callers. */
async function preload(): Promise<void> {
  try {
    await loadSearchIndex();
  } catch {
    // Swallowed on purpose: the failure surfaces on the next `loadSearchIndex`.
  }
}

/**
 * An item's search string, for the fuzzy search haystack. While the index is
 * not loaded (or lacks the href) the item's name stands in, normalized like
 * the indexed text, so typing before the fetch lands still filters by name.
 */
export function getIndexedSearchText(
  item: { href: string; name: string },
  index: SearchIndex | undefined,
): string {
  return index?.[item.href]?.searchText ?? normalizeSearchText(item.name);
}
