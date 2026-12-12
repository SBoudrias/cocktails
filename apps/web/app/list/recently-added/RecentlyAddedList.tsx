'use client';

import IndexedList from '#/components/IndexedList';
import RecipeLinkListItem from '#/components/list/RecipeLinkListItem';
import type { ListConfig } from '#/modules/lists/type';
import type { getRecipeUrl } from '#/modules/url';

type RecentlyAddedEntry = {
  label: string;
  href: ReturnType<typeof getRecipeUrl>;
  name: string;
  source: string;
};

// The server delivers entries already ordered by day (newest first), so both
// comparators preserve the incoming order.
const byDayListConfig = {
  groupBy: (entry: RecentlyAddedEntry) => entry.label,
  sortItemBy: () => 0,
  sortHeaderBy: () => 0,
} satisfies ListConfig<RecentlyAddedEntry>;

function renderEntry(entry: RecentlyAddedEntry) {
  return (
    <RecipeLinkListItem
      key={entry.href}
      href={entry.href}
      name={entry.name}
      source={entry.source}
    />
  );
}

/**
 * The recently-added list: day groups, newest first, with the index bar
 * drawing one dot per day.
 */
export default function RecentlyAddedList({
  entries,
}: {
  entries: RecentlyAddedEntry[];
}) {
  return (
    <IndexedList items={entries} config={byDayListConfig} renderItem={renderEntry} />
  );
}
