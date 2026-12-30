import { getMilkClarifiedRecipes } from '@cocktails/data/recipes';
import type { Metadata } from 'next';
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
      <AppHeader title="Milk Clarification" />
      <MilkClarificationCalculator />
      <TechniqueRecipes
        title="Milk-clarified recipes"
        description="Every recipe whose data marks milk clarification, alphabetically."
        recipes={recipes}
      />
    </>
  );
}
