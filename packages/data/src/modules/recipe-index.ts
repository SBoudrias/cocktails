import slugify from '@sindresorhus/slugify';
import { match } from 'ts-pattern';
import type { Recipe } from '../types/Recipe.ts';
import { toRecipeCredits } from './credits';
import { techniquesOf } from './ingredients';
import memo from './memo';
import { getAllRecipes } from './recipes';

/**
 * Group items under every key each one cites. Lists keep the items' own order,
 * and an item citing a key twice is listed once.
 */
function indexBy<T, V>(
  items: T[],
  keysOf: (item: T) => Iterable<string>,
  valueOf: (item: T) => V,
): Map<string, V[]> {
  const index = new Map<string, V[]>();

  for (const item of items) {
    for (const key of new Set(keysOf(item))) {
      const list = index.get(key);
      if (list) list.push(valueOf(item));
      else index.set(key, [valueOf(item)]);
    }
  }

  return index;
}

/**
 * The page slugs one recipe is filed under: the categories its lines list
 * directly and the categories its bottles belong to, the ingredients it
 * references (its own lines, the fat of a fat-wash, the milk of a milk
 * clarification), and the authors and bars its attributions credit.
 */
function toCitations(recipe: Recipe) {
  const directCategories = new Set<string>();
  const bottleCategories = new Set<string>();
  const ingredientSlugs = new Set<string>();

  for (const ingredient of recipe.ingredients) {
    ingredientSlugs.add(ingredient.slug);

    if (ingredient.type === 'category') {
      directCategories.add(ingredient.slug);
    } else {
      for (const category of ingredient.categories) {
        bottleCategories.add(category.slug);
      }
    }

    for (const technique of techniquesOf(ingredient)) {
      if (technique.technique === 'fat-wash') {
        ingredientSlugs.add(slugify(technique.fat));
      }
    }
  }

  for (const technique of recipe.techniques ?? []) {
    match(technique)
      .with({ technique: 'clarification', method: 'milk' }, ({ milk_type: milkType }) =>
        ingredientSlugs.add(slugify(milkType)),
      )
      .exhaustive();
  }

  const credited = toRecipeCredits(recipe.attributions);

  return {
    directCategories,
    bottleCategories,
    ingredientSlugs,
    authorSlugs: credited.authors.keys(),
    barSlugs: credited.bars.keys(),
  };
}

/**
 * Every recipe indexed by what the list pages look recipes up by — category,
 * ingredient, author and bar — from one walk over the catalog. Each list is
 * alphabetical by recipe name, the order the pages list them in.
 */
export const getRecipeIndex = memo(async () => {
  const recipes = await getAllRecipes();
  const citations = recipes.map((recipe, index) => ({
    recipe,
    index,
    ...toCitations(recipe),
  }));

  /** The recipe lists of the citations citing each of the keys `keysOf` reads. */
  const recipesBy = (
    keysOf: (citation: (typeof citations)[number]) => Iterable<string>,
  ) =>
    new Map(
      [...indexBy(citations, keysOf, (citation) => citation.recipe)].map(
        ([slug, list]) => [slug, list.toSorted((a, b) => a.name.localeCompare(b.name))],
      ),
    );

  return {
    recipes,
    /** The categories a recipe's own lines list, as indexes into `recipes`. */
    directByCategory: indexBy(
      citations,
      (citation) => citation.directCategories,
      (citation) => citation.index,
    ),
    /** The categories a recipe's bottles belong to, as indexes into `recipes`. */
    bottleByCategory: indexBy(
      citations,
      (citation) => citation.bottleCategories,
      (citation) => citation.index,
    ),
    byIngredient: recipesBy((citation) => citation.ingredientSlugs),
    byAuthor: recipesBy((citation) => citation.authorSlugs),
    byBar: recipesBy((citation) => citation.barSlugs),
  };
});
