import type { RootIngredient } from '@cocktails/data';
import type { Route } from 'next';
import { match } from 'ts-pattern';

/** One calculator the ingredient page links: its page, and the row's label. */
export type IngredientCalculator = {
  href: Route<
    | '/calculators/acid-adjusting'
    | '/calculators/brix'
    | '/calculators/juice-clarification'
    | '/calculators/saline'
    | '/calculators/super-juice'
  >;
  label: string;
};

const ACID_ADJUSTING: IngredientCalculator = {
  href: '/calculators/acid-adjusting',
  label: 'Acid adjusting calculator',
};

const JUICE_CLARIFICATION: IngredientCalculator = {
  href: '/calculators/juice-clarification',
  label: 'Juice clarification calculator',
};

const SUPER_JUICE: IngredientCalculator = {
  href: '/calculators/super-juice',
  label: 'Super juice calculator',
};

const SUGAR_ADJUSTING: IngredientCalculator = {
  href: '/calculators/brix',
  label: 'Sugar adjusting calculator',
};

const SALINE: IngredientCalculator = {
  href: '/calculators/saline',
  label: 'Saline solution calculator',
};

/**
 * The citrus whose peel the super juice calculator measures, as the juice
 * ingredient each one is filed under. Only the fruits the calculator knows:
 * a blood orange juice is an orange, but its slug names its own bottle, so it
 * keeps its page calculator-free rather than guessing.
 */
const CITRUS_JUICE_SLUGS = new Set([
  'grapefruit-juice',
  'lemon-juice',
  'lime-juice',
  'orange-juice',
]);

/**
 * The calculators that apply to an ingredient, for its page's "Calculators"
 * rows: the juice tools for any juice (acid adjusting, agar clarification,
 * and super juice for the citrus whose peel it is made of), the sugar
 * adjusting calculator on a syrup — the other thing a Brix target is set on —
 * and the saline solution calculator on Saline itself, the ingredient that
 * *is* the 20% solution the calculator measures out.
 */
export function getIngredientCalculators(
  ingredient: RootIngredient,
): IngredientCalculator[] {
  return match(ingredient)
    .with({ type: 'juice' }, (juice) => [
      ACID_ADJUSTING,
      JUICE_CLARIFICATION,
      ...(CITRUS_JUICE_SLUGS.has(juice.slug) ? [SUPER_JUICE] : []),
    ])
    .with({ type: 'syrup' }, () => [SUGAR_ADJUSTING])
    .with({ slug: 'saline' }, () => [SALINE])
    .otherwise(() => []);
}
