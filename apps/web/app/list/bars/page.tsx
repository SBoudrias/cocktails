import { getAllRecipes } from '@cocktails/data/recipes';
import type { Metadata } from 'next';
import BarList from './BarList';

export const metadata: Metadata = {
  title: 'Bars',
  description:
    'Every bar whose cocktail recipes are on Indexotica, with a page for the drinks attributed to each one.',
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

  return <BarList bars={bars} />;
}
