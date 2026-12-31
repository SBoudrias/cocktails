'use client';

import { useSyncExternalStore } from 'react';
import type { Unit } from '#/components/Quantity/Selector';
import { preferredUnit } from '#/modules/preferences/preferredUnit';

/**
 * The unit the reader's recipe ingredient lists measure in: 'oz' until they
 * pick 'ml', read from the same `preferred_unit` key the recipe toolbar
 * writes. The server render and the hydrating render both see 'oz' — a static
 * export hands every reader the same HTML — and the stored choice takes over
 * once the page is mounted.
 */
export default function usePreferredUnit(): Unit {
  return useSyncExternalStore(preferredUnit.subscribe, preferredUnit.read, () => 'oz');
}
