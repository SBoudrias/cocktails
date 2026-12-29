import { getAllRecipes } from '@cocktails/data/recipes';
import type { Metadata } from 'next';
import JsonLd from '#/components/JsonLd';
import { groupByName } from '#/modules/lists/groupByName';
import { getRecipeSource } from '#/modules/recipe/getRecipeSource';
import {
  getCollectionPageJsonLd,
  getListBreadcrumbJsonLd,
} from '#/modules/structuredData/list';
import { getRecipeListUrl, getRecipeUrl } from '#/modules/url';
import AllRecipesList from './AllRecipesList';

/** The page's own line: the metadata description and the structured data's
 * description say the same thing, the count included. */
function describeList(recipeCount: number): string {
  return `Every cocktail recipe on Indexotica: ${recipeCount} drinks from books, bars, YouTube channels and podcasts.`;
}

export async function generateMetadata(): Promise<Metadata> {
  const recipes = await getAllRecipes();

  return {
    title: 'All Recipes',
    description: describeList(recipes.length),
  };
}

// The static HTML holds whole letters, up to at least this many rows: enough
// to paint the first screens and for crawlers to reach the first recipes.
// The rest of the list comes from the shared search index.
const PRERENDERED_ROWS = 300;

export default async function RecipesPage() {
  const recipes = await getAllRecipes();
  const groups = groupByName(
    recipes.map((recipe) => ({
      href: getRecipeUrl(recipe),
      name: recipe.name,
      source: getRecipeSource(recipe),
    })),
  );

  const prerenderedGroups = groups.filter(
    (_, index) =>
      groups.slice(0, index).reduce((rows, group) => rows + group.items.length, 0) <
      PRERENDERED_ROWS,
  );

  return (
    <>
      <JsonLd
        data={getCollectionPageJsonLd({
          name: 'All Recipes',
          description: describeList(recipes.length),
          path: getRecipeListUrl(),
          // The rows as the list orders them (letter groups A→Z), the same
          // order the static HTML carries them in.
          items: groups.flatMap((group) => group.items),
        })}
      />
      <JsonLd
        data={getListBreadcrumbJsonLd({
          name: 'All Recipes',
          path: getRecipeListUrl(),
        })}
      />
      <AllRecipesList
        groups={groups.map((group) => ({
          label: group.label,
          count: group.items.length,
        }))}
        initialRecipes={prerenderedGroups.flatMap((group) => group.items)}
      />
    </>
  );
}
