'use client';

import { useSyncExternalStore } from 'react';
import {
  readPreferredTaxonomy,
  subscribeToPreferredTaxonomy,
} from '#/modules/preferences/preferredTaxonomy';

/**
 * The reader's preferred taxonomy slug, or null when they have none. The
 * server render and the hydrating render both see null — the catalog's own
 * ordering — and the stored choice takes over as soon as the page is mounted:
 * a static export hands every reader the same HTML.
 */
export default function usePreferredTaxonomy(): string | null {
  return useSyncExternalStore(
    subscribeToPreferredTaxonomy,
    readPreferredTaxonomy,
    () => null,
  );
}
