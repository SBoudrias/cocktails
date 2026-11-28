'use client';

import type { Recipe, RecipeTechnique } from '@cocktails/data';
import { Calculator } from 'lucide-react';
import Link from 'next/link';
import { match } from 'ts-pattern';
import InstructionList from '#/components/InstructionList';
import type { Unit } from '#/components/Quantity/Selector';
import {
  buildMilkClarificationSteps,
  getMilkClarificationContext,
} from '#/modules/milkClarification';
import { formatQuantity } from '#/modules/quantity';
import { scaleQuantity } from '#/modules/scaling';
import { formatRecipeTechniqueName } from '#/modules/technique';
import { getMilkClarificationCalculatorUrl } from '#/modules/url';

function formatMilkAmount(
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
 * Post-mixing clarification instructions for any milk-clarified recipe, placed
 * after the cocktail's own instructions. Reuses `InstructionList` with a
 * trailing Calculator link on the subheader, mirroring `FatWashInstructions`.
 */
export default function MilkClarificationInstructions({
  techniques,
  ingredients,
  preferredUnit = 'oz',
  scaleFactor = 1,
}: {
  techniques?: readonly RecipeTechnique[];
  ingredients: Recipe['ingredients'];
  preferredUnit?: Unit;
  scaleFactor?: number;
}) {
  if (!techniques || techniques.length === 0) {
    return null;
  }

  return (
    <>
      {techniques.map((recipeTechnique) =>
        match(recipeTechnique)
          .with({ technique: 'clarification', method: 'milk' }, (milkClarification) => {
            const scaledClarification =
              scaleFactor === 1
                ? milkClarification
                : {
                    ...milkClarification,
                    quantity: scaleQuantity(milkClarification.quantity, scaleFactor),
                  };

            const steps = buildMilkClarificationSteps({
              milkType: scaledClarification.milk_type,
              milkAmount: formatMilkAmount(
                scaledClarification.quantity,
                scaledClarification.milk_type,
                preferredUnit,
              ),
            });

            const calculatorUrl = getMilkClarificationCalculatorUrl({
              milkType: milkClarification.milk_type,
              ...getMilkClarificationContext({
                milkClarification,
                ingredients,
                preferredUnit,
                scaleFactor,
              }),
            });

            return (
              <InstructionList
                key={`${scaledClarification.technique}:${scaledClarification.method}:${scaledClarification.milk_type}`}
                title={formatRecipeTechniqueName(scaledClarification)}
                instructions={steps}
                action={
                  <Link
                    href={calculatorUrl}
                    className="inline-flex shrink-0 items-center gap-1.5 text-foreground no-underline"
                  >
                    <Calculator className="size-3.5 shrink-0" aria-hidden="true" />
                    Calculator
                  </Link>
                }
              />
            );
          })
          .exhaustive(),
      )}
    </>
  );
}
