import type { Source } from '@cocktails/data';
import { getSourcePageParams } from '@cocktails/data/params';
import { getRecipesFromSource } from '@cocktails/data/recipes';
import { getSource } from '@cocktails/data/sources';
import { notFound, unstable_rethrow } from 'next/navigation';
import SourceAboutCard from '#/components/card/SourceAboutCard';
import JsonLd from '#/components/JsonLd';
import SearchableRecipePage from '#/components/SearchableRecipePage';
import { toRecipeListItems } from '#/modules/recipe/recipeListItem';
import { sourceDescription, sourceTitle } from '#/modules/seo/seoMetadata';
import {
  getSourceBreadcrumbJsonLd,
  getSourceJsonLd,
} from '#/modules/structuredData/source';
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

  return (
    <>
      <JsonLd data={getSourceJsonLd(source)} />
      <JsonLd data={getSourceBreadcrumbJsonLd(source)} />
      {source.type === 'book' ? (
        <BookSourceList source={source} recipes={recipes} />
      ) : (
        <SearchableRecipePage recipes={recipes} listHeader="All Recipes">
          {/* The about card's title is the page's heading: these pages set no
              title of their own above the list. */}
          <SourceAboutCard
            source={source}
            pageHeading
            className="mx-(--page-inset) my-4"
          />
        </SearchableRecipePage>
      )}
    </>
  );
}
