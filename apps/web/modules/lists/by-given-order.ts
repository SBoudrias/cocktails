import type { ListConfig } from './type';

/**
 * List config grouping by the group label as given (the caller passes items
 * already ordered — e.g. the recently-added days, newest first — so both
 * comparators keep the incoming order). Days don't read as index labels, so
 * the index bar draws position markers (dots) instead — one per day.
 */
export const byGivenOrderListConfig = {
  groupBy: (item: { label: string }) => item.label,
  sortItemBy: () => 0,
  sortHeaderBy: () => 0,
  indexVariant: 'dots',
} satisfies ListConfig<{ label: string }>;
