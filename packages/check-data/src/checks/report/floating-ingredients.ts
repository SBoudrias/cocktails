import { logger } from '../../cli-util.ts';
import { ctx } from '../../context/data-context.ts';
import { reporterFor } from '../../infra/report.ts';

const report = reporterFor('floating-ingredients');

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

/**
 * Fails on every ingredient file no recipe pours.
 */
export function reportFloatingIngredients(): void {
  logger.header('🛟 Checking for floating ingredients...');
  for (const ingredient of findFloatingIngredients(
    ctx.ingredients,
    ctx.referencedIngredientSlugs,
  )) {
    report.fail(
      `Floating ingredient "${ingredient.name}" in ${ingredient.filepath} is not referenced by any recipe`,
      ingredient.filepath,
    );
  }
  logger.footer('Done!');
}
