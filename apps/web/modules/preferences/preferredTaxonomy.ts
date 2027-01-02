import { createStoredPreference } from './storedPreference';

/**
 * The reader's preferred taxonomy: the slug of one of the taxonomies the
 * catalog classifies a spirit with (Smuggler's Cove or Minimalist Tiki for
 * rum). Nothing stored means the catalog's own ordering, the order every page
 * falls back to.
 */
export const preferredTaxonomy = createStoredPreference<string | null>({
  key: 'preferred-taxonomy',
  fallback: null,
  encode: (slug) => slug ?? undefined,
  decode: (raw) => raw,
});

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
