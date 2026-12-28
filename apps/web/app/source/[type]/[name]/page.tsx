import type { Source } from '@cocktails/data';
import { getSourcePageParams } from '@cocktails/data/params';
import { getRecipesFromSource } from '@cocktails/data/recipes';
import { getSource } from '@cocktails/data/sources';
import { notFound, unstable_rethrow } from 'next/navigation';
import SourceAboutCard from '#/components/card/SourceAboutCard';
import SearchableRecipePage from '#/components/SearchableRecipePage';
import { toRecipeListItems } from '#/modules/recipeListItem';
import { sourceDescription, sourceTitle } from '#/modules/seoMetadata';
import BookSourceList from './BookSourceList';

type Params = { type: Source['type']; name: string };

export async function generateStaticParams(): Promise<Params[]> {
  return getSourcePageParams();
}

export async function generateMetadata({ params }: { params: Promise<Params> }) {
  const { type, name } = await params;

  try {
    const source = await getSource(type, name);

    return {
      title: sourceTitle(source),
      description: sourceDescription(source),
    };
  } catch (error) {
    unstable_rethrow(error);
    notFound();
  }
}

export default async function SourcePage({ params }: { params: Promise<Params> }) {
  const { type, name } = await params;

  const source = await getSource(type, name);
  const recipes = toRecipeListItems(await getRecipesFromSource(source));

  return source.type === 'book' ? (
    <BookSourceList source={source} recipes={recipes} />
  ) : (
    <SearchableRecipePage recipes={recipes} listHeader="All Recipes">
      <SourceAboutCard source={source} m={2} />
    </SearchableRecipePage>
  );
}
