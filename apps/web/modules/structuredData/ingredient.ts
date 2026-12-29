import type { Recipe, RootIngredient } from '@cocktails/data';
import { formatIngredientLine } from '#/modules/structuredData/recipe';
import {
  getAbsoluteUrl,
  getOrganizationNode,
  SITE_NAME,
} from '#/modules/structuredData/shared';
import { getCategoryUrl, getIngredientUrl, getRecipeUrl } from '#/modules/url';

/**
 * How many of the recipes using a bottle its ItemList names. The common
 * bottles are cited by hundreds of recipes (lime juice by 1,023 of them), and
 * every one of them in the markup would be a document the size of the page
 * itself — which already links them all. So the graph names the rows the page
 * leads with, and says so: `numberOfItems` counts the items it names.
 */
const INGREDIENT_RECIPE_ITEMS = 50;

/**
 * A bottle page as the collection of recipes that use it: the bottle's own
 * node, its mainEntity the ordered ItemList of those recipes, each pointing at
 * the recipe's own page — the "Recipes using …" list the page is built around.
 *
 * No Product node is claimed for the bottle: the catalog holds no brand, price,
 * rating or review for one, which is what a Product's consumers read it for.
 */
export function getIngredientJsonLd(
  ingredient: RootIngredient,
  recipesUsing: readonly Recipe[],
) {
  const listed = recipesUsing.slice(0, INGREDIENT_RECIPE_ITEMS);

  return {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: ingredient.name,
    url: getAbsoluteUrl(getIngredientUrl(ingredient)),
    ...(ingredient.description == null ? {} : { description: ingredient.description }),
    isPartOf: {
      '@type': 'WebSite',
      '@id': getAbsoluteUrl('/#website'),
      name: SITE_NAME,
      url: getAbsoluteUrl('/'),
    },
    ...(listed.length === 0
      ? {}
      : {
          mainEntity: {
            '@type': 'ItemList',
            numberOfItems: listed.length,
            itemListElement: listed.map((recipe, index) => ({
              '@type': 'ListItem',
              position: index + 1,
              name: recipe.name,
              url: getAbsoluteUrl(getRecipeUrl(recipe)),
            })),
          },
        }),
  };
}

/**
 * The bottle page's place in the site: the home page, the category the page
 * leads with (its first chip — a bottle may declare two shelves, and the trail
 * is a single path), then the bottle. A bottle declaring no category sits
 * straight under the home page.
 */
export function getIngredientBreadcrumbJsonLd(ingredient: RootIngredient) {
  const [leadingCategory] = ingredient.categories;
  const trail = [
    { name: SITE_NAME, path: '/' },
    ...(leadingCategory === undefined
      ? []
      : [{ name: leadingCategory.name, path: getCategoryUrl(leadingCategory) }]),
    { name: ingredient.name, path: getIngredientUrl(ingredient) },
  ];

  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: trail.map((crumb, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: crumb.name,
      item: getAbsoluteUrl(crumb.path),
    })),
  };
}

/**
 * The bottle's own preparation, for the house blends and clarified juices
 * whose data file lists what makes them and the steps that do it: the page
 * renders those as an ingredient list and an instruction list, which is a
 * Recipe. The ingredient lines are the recipe pages' own (one formatter, both
 * pages). Undefined for the bottles carrying no steps — an ingredient list
 * alone is not a preparation.
 */
export function getIngredientPreparationJsonLd(ingredient: RootIngredient) {
  const steps = (ingredient.instructions ?? [])
    .map((step) => step.trim())
    .filter((text) => text.length > 0);
  if (steps.length === 0) return undefined;

  return {
    '@context': 'https://schema.org',
    '@type': 'Recipe',
    name: ingredient.name,
    url: getAbsoluteUrl(getIngredientUrl(ingredient)),
    ...(ingredient.ingredients.length === 0
      ? {}
      : { recipeIngredient: ingredient.ingredients.map(formatIngredientLine) }),
    recipeInstructions: steps.map((text) => ({ '@type': 'HowToStep', text })),
    publisher: getOrganizationNode(),
  };
}
