import type { RootIngredient } from '@cocktails/data';
import { Calculator } from 'lucide-react';
import Link from 'next/link';
import CalculatorIcon from '#/components/list/CalculatorTiles/CalculatorIcon';
import { ListSubheader } from '#/components/ui/list';
import { getIngredientCalculators } from '#/modules/ingredientCalculators';
import styles from './style.module.css';

/**
 * The ingredient page's calculators as small square tiles: the tools that
 * apply to this ingredient (the juice tools on a juice, the sugar calculator
 * on a syrup, the saline solution on Saline), in the home page's tile
 * language at a size that fits the page's card stack — a plain row, no
 * carousel, since an ingredient rarely gets more than three. The inline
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
      <ul aria-label="Calculators" className={styles.tiles}>
        {calculators.map((calculator) => (
          <li key={calculator.href}>
            <Link href={calculator.href} className={styles.tile}>
              <CalculatorIcon calculator={calculator.icon} />
              <span className={styles.label}>{calculator.label}</span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
