import type { Unit } from '#/components/Quantity/Selector';
import { createStoredPreference } from './storedPreference';

/**
 * The unit the reader's recipe ingredient lists measure in, stored under the
 * `preferred_unit` key the recipe toolbar reads and writes — JSON, as that
 * `useLocalStorage` store writes it — so the two never disagree.
 */
export const preferredUnit = createStoredPreference<Unit>({
  key: 'preferred_unit',
  fallback: 'oz',
  encode: (unit) => JSON.stringify(unit),
  decode: (raw) => {
    try {
      return JSON.parse(raw) === 'ml' ? 'ml' : 'oz';
    } catch {
      return 'oz';
    }
  },
});
