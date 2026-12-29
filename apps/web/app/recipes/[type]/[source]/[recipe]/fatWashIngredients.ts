import type { RecipeIngredient, RootIngredient } from '@cocktails/data';
import { getTechniqueIngredient } from '@cocktails/data/ingredients';
import { getFatWashIngredients } from '#/modules/techniques/fatWash';

/**
 * The ingredient file behind each fat a recipe's fat washes name, keyed by the
 * fat as the recipe writes it ("bacon fat"). The fat is a canonical ingredient
 * reference — check-data keeps every one resolving to a file — so the recipe
 * page can link it, and that ingredient's page lists the recipes washed with
 * it (`getRecipesForIngredient`). Empty for a recipe with no fat wash.
 */
export async function getFatWashIngredientFiles(
  ingredients: readonly RecipeIngredient[],
): Promise<Map<string, RootIngredient>> {
  const names = new Set(
    getFatWashIngredients(ingredients).map(({ fatWash }) => fatWash.fat),
  );

  const resolved = await Promise.all(
    [...names].map(async (name) => [name, await getTechniqueIngredient(name)] as const),
  );

  const files = new Map<string, RootIngredient>();
  for (const [name, ingredient] of resolved) {
    if (ingredient) files.set(name, ingredient);
  }

  return files;
}
