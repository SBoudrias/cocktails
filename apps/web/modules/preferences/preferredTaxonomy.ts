/** The reader's preferred taxonomy, remembered in the browser: a slug stored
 * in localStorage (the site is a static export, so nothing server-side can
 * carry it per reader). Nothing stored means the catalog's own ordering, the
 * order every page falls back to. */

const STORAGE_KEY = 'preferred-taxonomy';

const listeners = new Set<() => void>();

// A browser can refuse storage (a private window, site data blocked): the
// choice then lives in memory for the tab, so the page still follows it.
let inMemory: string | null = null;

/** The reader's stored taxonomy slug, or null when they have no preference. */
export function readPreferredTaxonomy(): string | null {
  if (typeof window === 'undefined') return null;

  try {
    return window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return inMemory;
  }
}

/** Store the reader's preferred taxonomy slug; null clears the preference. */
export function setPreferredTaxonomy(slug: string | null): void {
  inMemory = slug;
  try {
    if (slug === null) {
      window.localStorage.removeItem(STORAGE_KEY);
    } else {
      window.localStorage.setItem(STORAGE_KEY, slug);
    }
  } catch {
    // Storage refused the write: the in-memory choice stands for this tab.
  }

  for (const listener of listeners) listener();
}

/** Listen for preference changes: made here, or in another tab of the site. */
export function subscribeToPreferredTaxonomy(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === STORAGE_KEY) listener();
  };
  window.addEventListener('storage', onStorage);

  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}

/**
 * The items in page order with those the preferred taxonomy belongs to moved
 * to the front: a stable partition, so nothing but the preference's own items
 * changes place. No preference passes the page order through untouched.
 */
export function leadPreferredTaxonomy<Item extends { taxonomySlugs: readonly string[] }>(
  items: readonly Item[],
  preferred: string | null,
): Item[] {
  if (preferred === null) return [...items];

  const leads = (item: Item) => item.taxonomySlugs.includes(preferred);
  return [...items.filter(leads), ...items.filter((item) => !leads(item))];
}
