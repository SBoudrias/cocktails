import type { RootIngredient } from '@cocktails/data';
import { LinkList, LinkListItem } from '#/components/list/LinkList';
import { getIngredientCalculators } from '#/modules/ingredientCalculators';

/**
 * The ingredient page's calculators as rows: the tools that apply to this
 * ingredient (the juice tools on a juice, the sugar calculator on an
 * ingredient the data gives a Brix value, the saline solution on Saline).
 * The inline calculator a recipe's technique opens lands above these (see
 * `IngredientCalculators`); the rows are the way in from the ingredient
 * itself.
 */
export default function IngredientCalculatorLinks({
  ingredient,
}: {
  ingredient: RootIngredient;
}) {
  const calculators = getIngredientCalculators(ingredient);
  if (calculators.length === 0) return null;

  return (
    <LinkList
      header="Calculators"
      items={calculators}
      renderItem={(calculator) => (
        <LinkListItem
          key={calculator.href}
          href={calculator.href}
          primary={calculator.label}
        />
      )}
    />
  );
}
