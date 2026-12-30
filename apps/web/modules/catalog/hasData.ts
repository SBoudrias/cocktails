import type { Category, RecipeIngredient, RootIngredient } from '@cocktails/data';

/** Whether the ingredient links to categories or parents, which its page lists. */
function hasRelatedCategories(ingredient: RootIngredient | RecipeIngredient) {
  const related: Category[] = [
    ...('categories' in ingredient ? ingredient.categories : []),
    ...('parents' in ingredient ? ingredient.parents : []),
  ];
  return related.length > 0;
}

/**
 * Whether the ingredient is acid-adjusted: it states an acidity and carries the
 * acid-adjustment technique spec, which the calculators read.
 */
function isAcidAdjusted(ingredient: RootIngredient | RecipeIngredient) {
  if (!('acidity' in ingredient) || !('technique' in ingredient)) return false;
  const { technique } = ingredient;
  return Array.isArray(technique)
    ? technique.some((spec) => spec.technique === 'acid-adjustment')
    : technique?.technique === 'acid-adjustment';
}

export function ingredientHasData(ingredient: RootIngredient | RecipeIngredient) {
  return (
    ingredient.description ||
    ingredient.refs.length > 0 ||
    ('ingredients' in ingredient && ingredient.ingredients.length > 0) ||
    ingredient.type === 'category' ||
    hasRelatedCategories(ingredient) ||
    isAcidAdjusted(ingredient)
  );
}
