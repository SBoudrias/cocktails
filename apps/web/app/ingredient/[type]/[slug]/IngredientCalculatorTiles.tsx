import type { RootIngredient } from '@cocktails/data';
import { Calculator } from 'lucide-react';
import { CalculatorTileRow } from '#/components/list/CalculatorTiles';
import { ListSubheader } from '#/components/ui/list';
import { getIngredientCalculators } from '#/modules/ingredientCalculators';

/**
 * The ingredient page's calculators as a row of small square tiles: the
 * tools that apply to this ingredient (the juice tools on a juice, the sugar
 * calculator on a syrup, the saline solution on Saline), in the home page's
 * tile language at a size that fits the page's card stack. The inline
 * calculator a recipe's technique opens lands above these (see
 * `IngredientCalculators`); the tiles are the way in from the ingredient
 * itself.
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
      <ListSubheader>
        <span className="flex items-center gap-2">
          <Calculator className="size-6" />
          Calculators
        </span>
      </ListSubheader>
      <CalculatorTileRow calculators={calculators} />
    </>
  );
}
