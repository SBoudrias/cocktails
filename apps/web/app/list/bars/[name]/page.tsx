import { getBar } from '@cocktails/data/bars';
import { getBarCredits } from '@cocktails/data/credits';
import { getRecipesByBar } from '@cocktails/data/recipes';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { BarAboutCard } from '#/components/card/EntityAboutCard';
import SearchableRecipePage from '#/components/SearchableRecipePage';
import { toBakedRecipeListItems } from '#/modules/recipe/recipeListItem';
import { barDescription, barTitle } from '#/modules/seo/seoMetadata';

type Props = {
  params: Promise<{ name: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { name } = await params;
  const bar = await getBar(name);

  if (!bar) {
    return {
      title: 'Bar Not Found',
    };
  }

  const barRecipes = await getRecipesByBar(bar);

  return {
    title: barTitle(bar),
    description: barDescription(bar, barRecipes),
  };
}

export async function generateStaticParams() {
  const bars = await getBarCredits();
  return bars.map(({ slug }) => ({ name: slug }));
}

export default async function BarRecipesPage({ params }: Props) {
  const { name } = await params;
  const bar = await getBar(name);

  // getBar falls back to the recipes' attributions when the entity file is
  // missing, so no match means no bar by that slug is credited anywhere.
  if (!bar) {
    notFound();
  }

  // Filter recipes by bar
  const barRecipes = await getRecipesByBar(bar);

  if (barRecipes.length === 0) {
    notFound();
  }

  return (
    <SearchableRecipePage
      recipes={toBakedRecipeListItems(barRecipes)}
      catalogKey={`list/bars/${bar.slug}`}
      recipeCount={barRecipes.length}
      listHeader={`Recipes from ${bar.name}`}
    >
      <BarAboutCard bar={bar} className="mx-(--page-inset) my-4" />
    </SearchableRecipePage>
  );
}
