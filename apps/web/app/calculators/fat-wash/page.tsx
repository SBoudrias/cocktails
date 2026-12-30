import { getAllIngredients } from '@cocktails/data/ingredients';
import { getFatWashedRecipes } from '@cocktails/data/recipes';
import slugify from '@sindresorhus/slugify';
import type { Metadata, Route } from 'next';
import { Suspense } from 'react';
import AppHeader from '#/components/AppHeader';
import FatWashCalculator from '#/components/calculators/FatWashCalculator';
import TechniqueRecipes from '#/components/calculators/TechniqueRecipes';
import { toRecipeListItems } from '#/modules/recipe/recipeListItem';
import { FAT_TYPES, getFatWashIngredients } from '#/modules/techniques/fatWash';

export const metadata: Metadata = {
  title: 'Fat Wash Calculator',
  description:
    'Scale butter, bacon fat, or oil to fat-wash a spirit, with room-temperature and sous-vide steps and the fat-washed recipes on Indexotica.',
};

export default async function FatWashCalculatorPage() {
  const [fatWashedRecipes, allIngredients] = await Promise.all([
    getFatWashedRecipes(),
    getAllIngredients(),
  ]);

  const fatSlugs = new Set<string>(
    FAT_TYPES.filter((fat) => fat !== 'Other fat').map((fat) => slugify(fat)),
  );
  for (const recipe of fatWashedRecipes) {
    for (const { fatWash } of getFatWashIngredients(recipe.ingredients)) {
      fatSlugs.add(slugify(fatWash.fat));
    }
  }

  const fatUrls: Record<string, Route<`/ingredient/${string}/${string}`>> = {};
  for (const ingredient of allIngredients) {
    if (fatSlugs.has(ingredient.slug)) {
      fatUrls[ingredient.slug] = `/ingredient/${ingredient.type}/${ingredient.slug}`;
    }
  }

  const recipes = toRecipeListItems(fatWashedRecipes);

  return (
    <>
      <AppHeader
        title="Fat Wash"
        underTitle={
          <p className="px-4 text-sm text-muted-foreground">
            Infuse a spirit with butter, bacon fat, coconut oil, or sesame oil, then
            freeze and strain the fat back out. Enter your spirit volume and fat to get a
            starting ratio and room-temperature or sous-vide steps.
          </p>
        }
      />
      <Suspense>
        <FatWashCalculator fatUrls={fatUrls} />
      </Suspense>
      <TechniqueRecipes
        title="Fat-washed recipes"
        description="Every recipe with a fat-washed ingredient, alphabetically."
        recipes={recipes}
      />
    </>
  );
}
