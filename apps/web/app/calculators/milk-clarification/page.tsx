import { getMilkClarifiedRecipes } from '@cocktails/data/recipes';
import type { Metadata } from 'next';
import AppHeader from '#/components/AppHeader';
import MilkClarificationCalculator from '#/components/calculators/MilkClarificationCalculator';
import TechniqueRecipes from '#/components/calculators/TechniqueRecipes';
import PageColumn from '#/components/layout/PageColumn';
import { toRecipeListItems } from '#/modules/recipe/recipeListItem';

export const metadata: Metadata = {
  title: 'Milk Clarification Calculator',
  description:
    'Scale whole or plant milk for a clarified milk punch batch (25% default ratio), with straining steps and milk-clarified recipes.',
};

export default async function MilkClarificationCalculatorPage() {
  const recipes = toRecipeListItems(await getMilkClarifiedRecipes());

  return (
    <PageColumn width="wide">
      <AppHeader title="Milk Clarification" />
      {/* The calculator pins on the left, the steps and the recipes using the
          technique scroll on the right. */}
      <MilkClarificationCalculator
        aside={
          <TechniqueRecipes
            title="Milk-clarified recipes"
            description="Every recipe whose data marks milk clarification, alphabetically."
            recipes={recipes}
          />
        }
      />
    </PageColumn>
  );
}
