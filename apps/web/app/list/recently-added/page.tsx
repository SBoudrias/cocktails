import { getRecentlyAddedRecipeEntries } from '@cocktails/data/recipes';
import type { Metadata } from 'next';
import AppHeader from '#/components/AppHeader';
import { getRecipeSource } from '#/modules/getRecipeSource';
import { groupByAddedDay } from '#/modules/groupByAddedDay';
import { getRecipeUrl } from '#/modules/url';
import RecentlyAddedList from './RecentlyAddedList';

export const metadata: Metadata = {
  title: 'Recently Added',
  description:
    'The newest cocktail recipes added to Indexotica, grouped by the day they were added.',
};

export default async function RecentlyAddedPage() {
  const entries = await getRecentlyAddedRecipeEntries();
  const groups = groupByAddedDay(
    entries.map(({ recipe, day }) => ({ day, item: recipe })),
  );

  // Flattened in group order (days newest first), each row carrying its
  // day's label: the client list groups by it and draws one index-bar dot
  // per day
  const rows = groups.flatMap(({ label, items }) =>
    items.map((recipe) => ({
      label,
      href: getRecipeUrl(recipe),
      name: recipe.name,
      source: getRecipeSource(recipe),
    })),
  );

  return (
    <>
      <AppHeader title="Recently Added" />
      <RecentlyAddedList entries={rows} />
    </>
  );
}
