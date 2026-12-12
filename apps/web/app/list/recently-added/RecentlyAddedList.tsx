'use client';

import IndexedList from '#/components/IndexedList';
import RecipeLinkListItem from '#/components/list/RecipeLinkListItem';
import { byGivenOrderListConfig } from '#/modules/lists/by-given-order';
import type { getRecipeUrl } from '#/modules/url';

/**
 * The recently-added list: day groups, newest first, with the index bar
 * drawing one dot per day. The order comes from the server (days newest
 * first), so the config's comparators keep the incoming order.
 */
export default function RecentlyAddedList({
  entries,
}: {
  entries: {
    label: string;
    href: ReturnType<typeof getRecipeUrl>;
    name: string;
    source: string;
  }[];
}) {
  const renderItem = (entry: (typeof entries)[number]): React.ReactNode => (
    <RecipeLinkListItem
      key={entry.href}
      href={entry.href}
      name={entry.name}
      source={entry.source}
    />
  );

  return (
    <IndexedList
      items={entries}
      config={byGivenOrderListConfig}
      renderItem={renderItem}
    />
  );
}
