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
    'Work out how much acid to add to a juice to reach lime or lemon acidity, and browse the acid-adjusted recipes on Indexotica.',
};

export default async function CalculatorsPage() {
  const recipes = toRecipeListItems(await getAcidAdjustedRecipes());

  return (
    <div className="mx-auto w-full max-w-(--reading-max-w)">
      <AppHeader title="Acid Adjusting" />
      <Suspense>
        <AcidAdjustingCalculator defaultAcidity={1} />
      </Suspense>
      <Card className="m-2">
        <CardContent>
          <Video video={{ videoId: 'dcw6IJSice4' }} />
        </CardContent>
      </Card>
      <TechniqueRecipes
        title="Acid-adjusted recipes"
        description="Every recipe that acid-adjusts one of its juices, alphabetically."
        recipes={recipes}
      />
    </div>
  );
}
