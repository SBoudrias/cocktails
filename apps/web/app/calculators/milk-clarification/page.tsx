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
    'How much milk to add to a cocktail batch for milk clarification, scaled to the batch volume, with the milk-clarified recipes on Indexotica.',
};

export default async function MilkClarificationCalculatorPage() {
  const recipes = toRecipeListItems(await getMilkClarifiedRecipes());

  return (
    <div className="mx-auto w-full max-w-(--reading-max-w)">
      <AppHeader title="Milk Clarification" />
      <Suspense>
        <MilkClarificationCalculator />
      </Suspense>
      <TechniqueRecipes
        title="Milk-clarified recipes"
        description="Every recipe whose data marks milk clarification, alphabetically."
        recipes={recipes}
      />
    </div>
  );
}
