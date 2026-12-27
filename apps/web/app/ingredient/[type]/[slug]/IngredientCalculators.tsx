'use client';

import type { RootIngredient } from '@cocktails/data';
import { parseAsNativeArrayOf, parseAsString, useQueryState } from 'nuqs';
import AcidAdjustingCalculator from '#/components/calculators/AcidAdjustingCalculator';
import JuiceClarificationCalculator from '#/components/calculators/JuiceClarificationCalculator';
import { ACID_ADJUSTMENT_CONTEXT, JUICE_CLARIFICATION_CONTEXTS } from '#/modules/url';

export default function IngredientCalculators({
  ingredient,
}: {
  ingredient: RootIngredient;
}) {
  const [techniques] = useQueryState('technique', parseAsNativeArrayOf(parseAsString));
  if (ingredient.type !== 'juice') {
    return null;
  }

  return (
    <>
      {techniques.includes(ACID_ADJUSTMENT_CONTEXT) &&
        'acidity' in ingredient &&
        ingredient.acidity != null && (
          <AcidAdjustingCalculator defaultAcidity={ingredient.acidity} compact />
        )}
      {techniques.some((technique) =>
        JUICE_CLARIFICATION_CONTEXTS.includes(technique),
      ) && <JuiceClarificationCalculator />}
    </>
  );
}
