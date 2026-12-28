import type { ListConfig } from '#/modules/lists/type';

/**
 * The items grouped and ordered as the lists render them: one entry per
 * group, headers sorted by the config's comparator, items sorted inside each
 * group. Shared by the flat grouped list and the virtualized one, so both
 * lay the same rows out in the same order.
 */
export function groupItems<T>(
  items: T[],
  config: ListConfig<T>,
): { label: string; items: T[] }[] {
  const grouped = Object.groupBy(items, config.groupBy);

  return Object.entries(grouped)
    .map(([label, groupItems]): [string, T[]] => [
      label,
      (groupItems ?? []).toSorted(config.sortItemBy),
    ])
    .toSorted(([a], [b]) => config.sortHeaderBy(a, b))
    .map(([label, groupItems]) => ({ label, items: groupItems }));
}
