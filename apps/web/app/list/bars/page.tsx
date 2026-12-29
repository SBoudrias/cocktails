import { getAllRecipes } from '@cocktails/data/recipes';
import type { Metadata } from 'next';
import JsonLd from '#/components/JsonLd';
import { byNameListConfig } from '#/modules/lists/by-name';
import { groupItems } from '#/modules/lists/groupItems';
import {
  getCollectionPageJsonLd,
  getListBreadcrumbJsonLd,
} from '#/modules/structuredData/list';
import { getBarListUrl, getBarRecipesUrl } from '#/modules/url';
import BarList from './BarList';

const DESCRIPTION =
  'Every bar whose cocktail recipes are on Indexotica, with a page for the drinks attributed to each one.';

export const metadata: Metadata = {
  title: 'Bars',
  description: DESCRIPTION,
};

export default async function BarListPage() {
  const allRecipes = await getAllRecipes();

  // Extract unique bars from recipe attributions
  const barsMap = new Map<
    string,
    { name: string; location?: string; recipeCount: number }
  >();

  for (const recipe of allRecipes) {
    for (const attribution of recipe.attributions) {
      if (attribution.relation === 'bar') {
        const mapKey = `${attribution.source}${attribution.location ?? ''}`;
        const bar = barsMap.get(mapKey) ?? {
          name: attribution.source,
          location: attribution.location,
          recipeCount: 0,
        };
        bar.recipeCount += 1;
        barsMap.set(mapKey, bar);
      }
    }
  }

  // Convert to array and sort
  const bars = Array.from(barsMap.values()).toSorted((a, b) =>
    a.name.localeCompare(b.name),
  );

  const rows = bars.map((bar) => ({ name: bar.name, href: getBarRecipesUrl(bar) }));

  return (
    <>
      <JsonLd
        data={getCollectionPageJsonLd({
          name: 'All Bars',
          description: DESCRIPTION,
          path: getBarListUrl(),
          // The rows as the list lays them out by default: one letter group
          // per initial (its By City grouping is a reader's toggle, not the
          // page's own order).
          items: groupItems(rows, byNameListConfig).flatMap((group) => group.items),
        })}
      />
      <JsonLd
        data={getListBreadcrumbJsonLd({ name: 'All Bars', path: getBarListUrl() })}
      />
      <BarList bars={bars} />
    </>
  );
}
