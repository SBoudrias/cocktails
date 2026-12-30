import { getAcidAdjustedRecipes } from '@cocktails/data/recipes';
import type { Metadata } from 'next';
import { Suspense } from 'react';
import AppHeader from '#/components/AppHeader';
import AcidAdjustingCalculator from '#/components/calculators/AcidAdjustingCalculator';
import TechniqueRecipes from '#/components/calculators/TechniqueRecipes';
import { Card, CardContent } from '#/components/ui/card';
import Video from '#/components/Video';
import { toRecipeListItems } from '#/modules/recipe/recipeListItem';

export const metadata: Metadata = {
  title: 'Acid Adjusting Calculator',
  description:
    'Raise orange, grapefruit, or pineapple juice to lime or lemon acidity (6%) with a 1% acid solution or acid powders, plus acid-adjusted recipes.',
};

export default async function CalculatorsPage() {
  const recipes = toRecipeListItems(await getAcidAdjustedRecipes());

  return (
    <>
      <AppHeader title="Acid Adjusting" />
      <Suspense>
        <AcidAdjustingCalculator defaultAcidity={1} />
      </Suspense>
      <Card className="mx-(--page-inset-tight) my-2">
        <CardContent>
          <Video video={{ videoId: 'dcw6IJSice4' }} />
        </CardContent>
      </Card>
      <TechniqueRecipes
        title="Acid-adjusted recipes"
        description="Every recipe that acid-adjusts one of its juices, alphabetically."
        recipes={recipes}
      />
    </>
  );
}
