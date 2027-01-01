import type { Source, WebsiteRef, YoutubeRef } from '@cocktails/data';
import { getRecipePageParams } from '@cocktails/data/params';
import { getRecipe } from '@cocktails/data/recipes';
import { notFound, unstable_rethrow } from 'next/navigation';
import { match, P } from 'ts-pattern';
import AppHeader from '#/components/AppHeader';
import FixBugCard from '#/components/card/FixBugCard';
import SourceAboutCard from '#/components/card/SourceAboutCard';
import VideoListCard from '#/components/card/VideoListCard';
import WebsiteListCard from '#/components/card/WebsiteListCard';
import FatWashInstructions from '#/components/FatWashInstructions';
import InstructionList from '#/components/InstructionList';
import JsonLd from '#/components/JsonLd';
import PageColumn from '#/components/layout/PageColumn';
import { recipeCardContent, recipeCardImage } from '#/modules/seo/recipeCard';
import {
  recipeDescription,
  recipeTitle,
  socialMetadata,
} from '#/modules/seo/seoMetadata';
import {
  getRecipeBreadcrumbJsonLd,
  getRecipeJsonLd,
} from '#/modules/structuredData/recipe';
import { getRecipeEditUrl, getSourceUrl } from '#/modules/url';
import { getFatWashIngredientFiles } from './fatWashIngredients';
import RecipeAttributionList from './RecipeAttributionList';
import RecipeBadges from './RecipeBadges';
import RecipePreparation from './RecipePreparation';

type Params = { type: Source['type']; source: string; recipe: string };

export async function generateStaticParams(): Promise<Params[]> {
  return getRecipePageParams();
}

export async function generateMetadata({ params }: { params: Promise<Params> }) {
  const { type, source, recipe: recipeSlug } = await params;

  try {
    const recipe = await getRecipe({ type, slug: source }, recipeSlug);

    return {
      title: recipeTitle(recipe),
      description: recipeDescription(recipe),
      // The recipe's own build-time card, in place of the layout's brand card
      // (tools/generate-recipe-cards.ts draws one per recipe and the build
      // refuses to emit the page without it). The Recipe JSON-LD carries the
      // same card as its `image`: the catalog holds no photo of the drink, so
      // the drawing stands in for one.
      ...socialMetadata([recipeCardImage(recipeCardContent(recipe))]),
    };
  } catch (error) {
    unstable_rethrow(error);
    notFound();
  }
}

export default async function RecipePage({ params }: { params: Promise<Params> }) {
  const { type, source, recipe: recipeSlug } = await params;
  const recipe = await getRecipe({ type, slug: source }, recipeSlug);
  const fatIngredients = await getFatWashIngredientFiles(recipe.ingredients);

  // Every ref type is handled explicitly: adding one to the Ref union in
  // @cocktails/data becomes a compile error here instead of a silently
  // unrendered ref. Book and podcast refs render in the source card — the book
  // ref names this recipe's chapter, podcast refs the episode — so neither
  // gets a dedicated section on the recipe page.
  const { videos, websites } = recipe.refs.reduce<{
    videos: YoutubeRef[];
    websites: WebsiteRef[];
  }>(
    (acc, ref) => {
      match(ref)
        .with({ type: 'youtube' }, (youtubeRef) => {
          acc.videos.push(youtubeRef);
        })
        .with({ type: 'website' }, (websiteRef) => {
          acc.websites.push(websiteRef);
        })
        .with(P.union({ type: 'book' }, { type: 'podcast' }), () => {})
        .exhaustive();
      return acc;
    },
    { videos: [], websites: [] },
  );
  if (recipe.source.type === 'youtube-channel') {
    // For youtube channels, the first video is always in the source card.
    videos.shift();
  }

  return (
    <>
      <JsonLd data={getRecipeJsonLd(recipe)} />
      <JsonLd data={getRecipeBreadcrumbJsonLd(recipe)} />
      {/* The root layout carries the one <main> landmark; per-page mains
          would nest (Lighthouse landmark-one-main). */}
      <PageColumn width="wide">
        <AppHeader title={recipe.name} />
        {/* The badges ride the ingredients column's 5fr track above the split,
            so from lg the preparation column starts level with the ingredient
            list instead of beside the badges. Below lg the row is a plain
            block: the badges sit right above the ingredients, as before. */}
        <div className="lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:gap-6">
          <RecipeBadges recipe={recipe} />
        </div>
        <RecipePreparation
          ingredients={recipe.ingredients}
          techniques={recipe.techniques}
          defaultServings={recipe.servings}
          afterPreparation={
            <>
              <RecipeAttributionList recipe={recipe} />
              <SourceAboutCard
                source={recipe.source}
                chapterName={recipe.chapter?.name}
                refs={recipe.refs}
                sourceUrl={getSourceUrl(recipe.source)}
                className="mx-(--page-inset-tight) my-2"
              />
              <VideoListCard refs={videos} className="mx-(--page-inset-tight) my-2" />
              <WebsiteListCard refs={websites} className="mx-(--page-inset-tight) my-2" />
              <FixBugCard
                fixUrl={getRecipeEditUrl(recipe)}
                className="mx-(--page-inset-tight) my-2"
              />
            </>
          }
        >
          <FatWashInstructions
            ingredients={recipe.ingredients}
            fatIngredients={fatIngredients}
          />
          <InstructionList title="The build" instructions={recipe.instructions} />
        </RecipePreparation>
      </PageColumn>
    </>
  );
}
