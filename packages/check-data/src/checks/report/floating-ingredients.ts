// Shelf bottles, not recipe ingredients: a bottle that sits under a class a
// bar stocks (the ouzo under Ouzo, the palo cortado under Palo cortado) has no
// recipe by nature, so the type alone tells the check it is no orphan.
const IGNORED_FLOATING_INGREDIENT_TYPES = new Set(['spirit', 'liqueur', 'wine']);

export function findFloatingIngredients(
  ingredients: ReadonlyArray<{
    name: string;
    type: string;
    slug: string;
    filepath: string;
  }>,
  referencedIngredientSlugs: ReadonlySet<string>,
) {
  return ingredients.filter(
    ({ type, slug }) =>
      !IGNORED_FLOATING_INGREDIENT_TYPES.has(type) &&
      !referencedIngredientSlugs.has(slug),
  );
}
