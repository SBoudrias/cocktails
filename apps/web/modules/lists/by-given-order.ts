import type { ListConfig } from './type';

/**
 * List config grouping by the group label as given (the caller passes items
 * already ordered — e.g. the recently-added days, newest first — so both
 * comparators keep the incoming order).
 */
export const byGivenOrderListConfig = {
  groupBy: (item: { label: string }) => item.label,
  sortItemBy: () => 0,
  sortHeaderBy: () => 0,
} satisfies ListConfig<{ label: string }>;
