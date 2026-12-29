'use client';

import type { Recipe } from '@cocktails/data';
import { type ReactNode, useState } from 'react';
import IngredientList from '#/components/IngredientList';
import MilkClarificationInstructions from '#/components/MilkClarificationInstructions';
import type { Unit } from '#/components/Quantity/Selector';
import useLocalStorage from '#/hooks/useLocalStorage';
import { calculateScaleFactor } from '#/modules/recipe/scaling';

/**
 * Coordinates the preferred unit and serving scale between the recipe's
 * ingredient list (above) and its milk clarification instructions (below the
 * cocktail instructions), while keeping the server-rendered prep and cocktail
 * instruction blocks passed as `children` out of the client bundle.
 */
export default function RecipePreparation({
  ingredients,
  techniques,
  defaultServings = 1,
  children,
}: {
  ingredients: Recipe['ingredients'];
  techniques?: Recipe['techniques'];
  defaultServings?: number;
  children?: ReactNode;
}) {
  const [preferredUnit, setPreferredUnit] = useLocalStorage<Unit>('preferred_unit', 'oz');
  const [servings, setServings] = useState(defaultServings);
  const scaleFactor = calculateScaleFactor(defaultServings, servings);

  return (
    <>
      <IngredientList
        ingredients={ingredients}
        defaultServings={defaultServings}
        preferredUnit={preferredUnit}
        onUnitChange={setPreferredUnit}
        servings={servings}
        onServingsChange={setServings}
      />
      {children}
      <MilkClarificationInstructions
        techniques={techniques}
        ingredients={ingredients}
        preferredUnit={preferredUnit}
        scaleFactor={scaleFactor}
      />
    </>
  );
}
