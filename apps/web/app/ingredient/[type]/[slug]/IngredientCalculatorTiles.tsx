import type { RootIngredient } from '@cocktails/data';
import { CalculatorTileRow } from '#/components/list/CalculatorTiles';
import { ListSubheader } from '#/components/ui/list';
import { getIngredientCalculators } from '#/modules/techniques/ingredientCalculators';

/**
 * The ingredient page's calculators as a row of small square tiles: the
 * tools that apply to this ingredient (the juice tools on a juice, the sugar
 * calculator on a syrup, the saline solution on Saline), in the home page's
 * tile language at a size that fits the page's card stack. The inline
 * calculator a recipe's technique opens lands above these (see
 * `IngredientCalculators`); the tiles are the way in from the ingredient
 * itself. The section title is plain, like the page's other subheaders — the
 * tiles sit under it at their own weight, so no icon or larger type lifts it
 * above "Ingredients" and the recipe list.
 */
export default function IngredientCalculatorTiles({
  ingredient,
}: {
  ingredient: RootIngredient;
}) {
  const calculators = getIngredientCalculators(ingredient);
  if (calculators.length === 0) return null;

  return (
    <>
      <ListSubheader>Calculators</ListSubheader>
      <CalculatorTileRow calculators={calculators} />
    </>
  );
}
