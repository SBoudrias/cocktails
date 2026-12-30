import { getRecentlyAddedRecipeEntries } from '@cocktails/data/recipes';
import type { Metadata } from 'next';
import AppHeader from '#/components/AppHeader';
import JsonLd from '#/components/JsonLd';
import PageColumn from '#/components/layout/PageColumn';
import { getRecipeSource } from '#/modules/recipe/getRecipeSource';
import {
  getCollectionPageJsonLd,
  getListBreadcrumbJsonLd,
} from '#/modules/structuredData/list';
import { getRecentlyAddedUrl, getRecipeUrl } from '#/modules/url';
import { groupByAddedDay } from './groupByAddedDay';
import RecentlyAddedList from './RecentlyAddedList';

const DESCRIPTION =
  'The newest cocktail recipes added to Indexotica, grouped by the day they were added.';

export const metadata: Metadata = {
  title: 'Recently Added',
  description: DESCRIPTION,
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
      <JsonLd
        data={getCollectionPageJsonLd({
          name: 'Recently Added',
          description: DESCRIPTION,
          path: getRecentlyAddedUrl(),
          // The rows as the list orders them: the newest day's first.
          items: rows,
        })}
      />
      <JsonLd
        data={getListBreadcrumbJsonLd({
          name: 'Recently Added',
          path: getRecentlyAddedUrl(),
        })}
      />
      <PageColumn>
        <AppHeader title="Recently Added" />
        <RecentlyAddedList entries={rows} />
      </PageColumn>
    </>
  );
}
