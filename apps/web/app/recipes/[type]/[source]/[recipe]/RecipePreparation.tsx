'use client';

import type { Recipe } from '@cocktails/data';
import { type ReactNode, useState } from 'react';
import IngredientList from '#/components/IngredientList';
import SplitColumns from '#/components/layout/SplitColumns';
import MilkClarificationInstructions from '#/components/MilkClarificationInstructions';
import type { Unit } from '#/components/Quantity/Selector';
import useLocalStorage from '#/hooks/useLocalStorage';
import { calculateScaleFactor } from '#/modules/recipe/scaling';

/**
 * Coordinates the preferred unit and serving scale between the recipe's
 * ingredient list and its milk clarification instructions, while keeping the
 * server-rendered badges, prep and cocktail instructions, origins and cards
 * passed as slots and `children` out of the client bundle.
 *
 * The workbench is a SplitColumns: the badges and the scaled ingredient list
 * with its unit and servings toolbar pin on the left, the build and everything
 * after it scroll on the right.
 */
export default function RecipePreparation({
  badges,
  ingredients,
  techniques,
  defaultServings = 1,
  children,
  afterPreparation,
}: {
  /** The recipe's badges, above the ingredient list in the left column. */
  badges?: ReactNode;
  ingredients: Recipe['ingredients'];
  techniques?: Recipe['techniques'];
  defaultServings?: number;
  /** The prep instructions and the build — the top of the right column. */
  children?: ReactNode;
  /** Origins and the source, video, website and fix cards, below the build. */
  afterPreparation?: ReactNode;
}) {
  const [preferredUnit, setPreferredUnit] = useLocalStorage<Unit>('preferred_unit', 'oz');
  const [servings, setServings] = useState(defaultServings);
  const scaleFactor = calculateScaleFactor(defaultServings, servings);

  return (
    <SplitColumns
      ratio="aside"
      stickyFirst
      first={
        <>
          {badges}
          <IngredientList
            ingredients={ingredients}
            defaultServings={defaultServings}
            preferredUnit={preferredUnit}
            onUnitChange={setPreferredUnit}
            servings={servings}
            onServingsChange={setServings}
          />
        </>
      }
      second={
        <>
          {children}
          <MilkClarificationInstructions
            techniques={techniques}
            ingredients={ingredients}
            preferredUnit={preferredUnit}
            scaleFactor={scaleFactor}
          />
          {afterPreparation}
        </>
      }
    />
  );
}
