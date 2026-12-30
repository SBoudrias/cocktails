import slugify from '@sindresorhus/slugify';
import { match } from 'ts-pattern';
import type { Recipe } from '../types/Recipe.ts';
import { toRecipeCredits } from './credits';
import memo from './memo';
import { getAllRecipes } from './recipes';
import { techniquesOf } from './techniques';

/** Alphabetical by name — the order the data's recipe and ingredient lists come out in. */
export function byName(a: { name: string }, b: { name: string }) {
  return a.name.localeCompare(b.name);
}

/**
 * Group items under every key each one cites, keeping the items' own order. An
 * item citing a key twice is listed once.
 */
function indexBy<T>(items: T[], keysOf: (item: T) => Iterable<string>): Map<string, T[]> {
  const index = new Map<string, T[]>();

  for (const item of items) {
    for (const key of new Set(keysOf(item))) {
      const list = index.get(key);
      if (list) list.push(item);
      else index.set(key, [item]);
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
    authorSlugs: new Set(credited.authors.keys()),
    barSlugs: new Set(credited.bars.keys()),
  };
}

type Citation = { recipe: Recipe } & ReturnType<typeof toCitations>;

/**
 * Every recipe indexed by what the list pages look recipes up by — category,
 * ingredient, author and bar — from one walk over the catalog. Each list is
 * alphabetical by recipe name, the order the pages list them in.
 */
export const getRecipeIndex = memo(async () => {
  const recipes = await getAllRecipes();
  const citations: Citation[] = recipes.map((recipe) => ({
    recipe,
    ...toCitations(recipe),
  }));

  const lists = (keysOf: (citation: Citation) => Iterable<string>) =>
    new Map(
      [...indexBy(citations, keysOf)].map(([slug, citing]) => [
        slug,
        citing.map((citation) => citation.recipe).toSorted(byName),
      ]),
    );

  return {
    /** The recipes whose own lines list the category. */
    directByCategory: lists((citation) => citation.directCategories),
    /** The recipes whose bottles belong to the category. */
    bottleByCategory: lists((citation) => citation.bottleCategories),
    byIngredient: lists((citation) => citation.ingredientSlugs),
    byAuthor: lists((citation) => citation.authorSlugs),
    byBar: lists((citation) => citation.barSlugs),
    /** Where each recipe sits in the catalog: a category page that matches a
     * recipe twice keeps the one the catalog lists first. */
    catalogOrder: new Map(recipes.map((recipe, index) => [recipe, index])),
  };
});
