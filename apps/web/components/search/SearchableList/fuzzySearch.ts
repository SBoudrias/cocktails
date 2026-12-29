import uFuzzy from '@leeoniya/ufuzzy';
import { normalizeSearchText } from '#/modules/search/normalizeSearchText';

const uf = new uFuzzy();

/**
 * Performs fuzzy search on a list of items, normalizing the needle with
 * `normalizeSearchText` so accents and case never gate a match.
 *
 * @param items - The array of items to search through
 * @param haystack - Pre-computed searchable strings corresponding to each item
 * @param needle - The search term (null, undefined, or empty returns empty array)
 * @param limit - Maximum number of results to return (default: 1000)
 * @returns Filtered array of matching items
 */
export function fuzzySearch<T>(
  items: T[],
  haystack: string[],
  needle: string | null | undefined,
  limit = 1000,
): T[] {
  if (needle == null || needle.trim().length === 0) return [];

  const [matchIndexes] = uf.search(haystack, normalizeSearchText(needle));

  if (Array.isArray(matchIndexes) && matchIndexes.length > 0) {
    return matchIndexes
      .slice(0, limit)
      .map((index) => items[index])
      .filter((item) => item != null);
  }

  return [];
}
