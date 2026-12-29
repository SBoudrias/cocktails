import { tryConvertVolume } from '@cocktails/conversion';
import type { Recipe, RecipeTechnique } from '@cocktails/data';
import { P, match } from 'ts-pattern';
import type { Unit } from '#/components/Quantity/Selector';
import { strong, type Instruction } from '#/modules/recipe/instructions';
import { formatQuantity } from '#/modules/recipe/quantity';

function isAppliedToTheServing(ingredient: Recipe['ingredients'][number]) {
  return match(ingredient.technique)
    .with(undefined, () => false)
    .with(
      P.array({ technique: 'application' }),
      (applications) => applications.length > 0,
    )
    .with({ technique: 'application' }, () => true)
    .otherwise(() => false);
}

/**
 * Sums every ingredient quantity that converts to a volume, skipping
 * unit-counted items like whole fruit and finishes applied to the serving
 * (floats, tops, rinses) rather than mixed into the batch.
 */
export function getBatchVolumeMilliliters(ingredients: Recipe['ingredients']) {
  let batchMilliliters = 0;

  for (const ingredient of ingredients) {
    if (isAppliedToTheServing(ingredient)) {
      continue;
    }

    const milliliters = tryConvertVolume(ingredient.quantity, 'ml')?.amount;
    if (milliliters != null) {
      batchMilliliters += milliliters;
    }
  }

  return batchMilliliters > 0 ? batchMilliliters : undefined;
}

/**
 * Derives the recipe's own milk-to-batch ratio from its milk clarification
 * technique, when the batch volume is computable and the milk fits inside it.
 */
export function getMilkRatio(
  milkClarification: Extract<RecipeTechnique, { method: 'milk' }>,
  ingredients: Recipe['ingredients'],
) {
  const milkMilliliters = tryConvertVolume(milkClarification.quantity, 'ml')?.amount;
  const batchMilliliters = getBatchVolumeMilliliters(ingredients);

  if (
    milkMilliliters == null ||
    batchMilliliters == null ||
    milkMilliliters >= batchMilliliters
  ) {
    return undefined;
  }

  return milkMilliliters / batchMilliliters;
}

/**
 * Builds the calculator context for a recipe: its batch volume in the
 * preferred display unit (scaled by `scaleFactor`), plus the recipe's own ratio
 * when it defines one.
 */
export function getMilkClarificationContext({
  milkClarification,
  ingredients,
  preferredUnit,
  scaleFactor = 1,
}: {
  milkClarification: Extract<RecipeTechnique, { method: 'milk' }>;
  ingredients: Recipe['ingredients'];
  preferredUnit: Unit;
  scaleFactor?: number;
}) {
  const batchMilliliters = getBatchVolumeMilliliters(ingredients);
  if (batchMilliliters == null) {
    return undefined;
  }

  const scaledBatchMilliliters = batchMilliliters * scaleFactor;
  const converted = tryConvertVolume(
    { amount: scaledBatchMilliliters, unit: 'ml' },
    preferredUnit,
  );
  const rawAmount = converted == null ? scaledBatchMilliliters : converted.amount;
  const batchQuantity: { amount: number; unit: Unit } = {
    amount: Math.round(rawAmount * 100) / 100,
    unit: converted == null ? 'ml' : preferredUnit,
  };

  return {
    batchQuantity,
    ratio: getMilkRatio(milkClarification, ingredients),
  };
}

/**
 * The milk amount as the instructions phrase it: "5 oz of whole milk", or
 * "1 lemon" for a unit-counted milk.
 */
export function formatMilkAmount(
  quantity: RecipeTechnique['quantity'],
  milkType: string,
  preferredUnit: Unit,
) {
  const formattedQuantity = formatQuantity(quantity, preferredUnit);
  const milkName = milkType.trim().replaceAll(/\s+/g, ' ').toLowerCase();

  return quantity.unit === 'unit'
    ? `${formattedQuantity} ${milkName}`
    : `${formattedQuantity} of ${milkName}`;
}

/**
 * Step-by-step milk clarification instructions shared by recipe pages and the
 * milk clarification calculator. Coconut milk prepends an emulsifying step;
 * the calculator also reminds users to check batch acidity. The milk amount
 * carries emphasis so it pops at a glance.
 */
export function buildMilkClarificationSteps({
  milkType,
  milkAmount,
  includeAcidityCheck = false,
}: {
  milkType: string;
  /** Formatted milk quantity phrase (e.g. "5 oz of whole milk", "250 ml of whole milk").
   * Falls back to "the milk" when omitted. */
  milkAmount?: string;
  /** Whether to include the acidity reminder for custom calculator batches. */
  includeAcidityCheck?: boolean;
}): Instruction[] {
  const normalizedMilkType = milkType.trim().replaceAll(/\s+/g, ' ').toLowerCase();
  const putStep: Instruction = milkAmount
    ? [
        'Put ',
        strong(milkAmount),
        ' in a large container and slowly stir in one third of the cocktail.',
      ]
    : 'Put the milk in a large container and slowly stir in one third of the cocktail.';

  return [
    ...match(normalizedMilkType)
      .with('coconut milk', () => [
        [
          'Warm the ',
          strong('coconut milk'),
          ' first if needed to emulsify.',
        ] as Instruction,
      ])
      .otherwise(() => []),
    ...(includeAcidityCheck
      ? [
          'Make sure the cocktail batch has enough acidity or astringency to curdle the milk.',
        ]
      : []),
    putStep,
    'Stop stirring when curds form, then gently add the rest without stirring.',
    'Rest for at least 15 minutes, then filter gently through a coffee filter or fine strainer without disturbing the curds.',
    'Pour the first cloudy filtrate back through the same curd bed.',
  ];
}
