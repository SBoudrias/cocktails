import { getMilkClarifiedRecipes } from '@cocktails/data/recipes';
import type { Metadata } from 'next';
import { Suspense } from 'react';
import AppHeader from '#/components/AppHeader';
import MilkClarificationCalculator from '#/components/calculators/MilkClarificationCalculator';
import TechniqueRecipes from '#/components/calculators/TechniqueRecipes';
import { toRecipeListItems } from '#/modules/recipe/recipeListItem';

export const metadata: Metadata = {
  title: 'Milk Clarification Calculator',
  description:
    'Scale whole or plant milk for a clarified milk punch batch (25% default ratio), with straining steps and milk-clarified recipes.',
};

export default async function MilkClarificationCalculatorPage() {
  const recipes = toRecipeListItems(await getMilkClarifiedRecipes());

  return (
    <>
      <AppHeader
        title="Milk Clarification"
        underTitle={
          <p className="px-4 text-sm text-muted-foreground">
            Clarify a cocktail batch into a silky, crystal-clear milk punch that keeps in
            the fridge for weeks. Enter your batch volume and milk type to scale the milk
            (25% by default) and follow the straining steps.
          </p>
        }
      />
      <Suspense>
        <MilkClarificationCalculator />
      </Suspense>
      <TechniqueRecipes
        title="Milk-clarified recipes"
        description="Every recipe whose data marks milk clarification, alphabetically."
        recipes={recipes}
      />
    </>
  );
}
