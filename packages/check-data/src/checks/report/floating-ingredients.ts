// The bar shelf holds bottles no recipe pours yet (the ouzo under Ouzo, the
// palo cortado under Palo cortado, a beer nobody has built on), so every
// alcoholic type is exempt: the check watches the pantry — juice, syrup,
// spice, fruit, puree, soda, emulsifier, other, non-alcoholic — where a
// floating file is a typo or a leftover.
const IGNORED_FLOATING_INGREDIENT_TYPES = new Set([
  'beer',
  'bitter',
  'liqueur',
  'spirit',
  'tincture',
  'wine',
]);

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
