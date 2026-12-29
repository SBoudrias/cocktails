import {
  getIngredient,
  getIngredientRecipeCounts,
  getRecipesForIngredient,
  getSubstitutesForIngredient,
  getTaxonomySubstitutes,
} from '@cocktails/data/ingredients';
import { getIngredientPageParams } from '@cocktails/data/params';
import uniqBy from 'lodash/uniqBy';
import type { Metadata } from 'next';
import { notFound, unstable_rethrow } from 'next/navigation';
import CategoryCards from '#/components/card/CategoryCards';
import FixBugCard from '#/components/card/FixBugCard';
import VideoListCard from '#/components/card/VideoListCard';
import WebsiteListCard from '#/components/card/WebsiteListCard';
import CategoryChips from '#/components/CategoryChips';
import IngredientList from '#/components/IngredientList';
import InstructionList from '#/components/InstructionList';
import JsonLd from '#/components/JsonLd';
import SearchableRecipePage from '#/components/SearchableRecipePage';
import SubstitutionSection from '#/components/SubstitutionSection';
import { Card, CardContent } from '#/components/ui/card';
import Video from '#/components/Video';
import {
  getIngredientQuantityPicker,
  toBakedRecipeListItems,
} from '#/modules/recipe/recipeListItem';
import { ingredientDescription, ingredientTitle } from '#/modules/seo/seoMetadata';
import {
  getIngredientBreadcrumbJsonLd,
  getIngredientJsonLd,
  getIngredientPreparationJsonLd,
} from '#/modules/structuredData/ingredient';
import { getIngredientEditUrl } from '#/modules/url';
import IngredientCalculators from './IngredientCalculators';
import IngredientCalculatorTiles from './IngredientCalculatorTiles';

type Params = { type: string; slug: string };

export async function generateStaticParams(): Promise<Params[]> {
  return getIngredientPageParams();
}

export async function generateMetadata({
  params,
}: {
  params: Promise<Params>;
}): Promise<Metadata> {
  const { type, slug } = await params;

  try {
    const ingredient = await getIngredient(type, slug);
    const [recipes, substitution] = await Promise.all([
      getRecipesForIngredient(ingredient),
      getSubstitutesForIngredient(ingredient),
    ]);

    return {
      title: ingredientTitle(ingredient),
      description: ingredientDescription(ingredient, {
        recipeCount: recipes.length,
        exampleRecipe: recipes[0],
        substituteCount: substitution?.substitutes.length ?? 0,
      }),
    };
  } catch (error) {
    unstable_rethrow(error);
    notFound();
  }
}

// oxlint-disable-next-line complexity -- the ingredient page assembles itself from four parallel loaders, splits the refs into videos and websites, and emits three JSON-LD blocks; its branches are the null guards of one page render, and the JSX half is a component split, not a logic one
export default async function IngredientPage({ params }: { params: Promise<Params> }) {
  const { type, slug } = await params;

  const ingredient = await getIngredient(type, slug);
  const [substitution, taxonomyOptions, relatedRecipes, recipeCounts] = await Promise.all(
    [
      getSubstitutesForIngredient(ingredient),
      getTaxonomySubstitutes(ingredient),
      getRecipesForIngredient(ingredient),
      getIngredientRecipeCounts(),
    ],
  );
  const hasSubstitutes = substitution !== undefined || taxonomyOptions.length > 0;

  const allRefs = [
    ...ingredient.refs,
    ...ingredient.categories.flatMap((c) => c.refs ?? []),
  ];
  const [firstVideo, ...additionalVideos] = uniqBy(
    allRefs.filter((ref) => ref.type === 'youtube'),
    'videoId',
  );
  const websites = uniqBy(
    allRefs.filter((ref) => ref.type === 'website'),
    'url',
  );

  const preparation = getIngredientPreparationJsonLd(ingredient);

  return (
    <>
      <JsonLd data={getIngredientJsonLd(ingredient, relatedRecipes)} />
      {preparation && <JsonLd data={preparation} />}
      <JsonLd data={getIngredientBreadcrumbJsonLd(ingredient)} />
      <SearchableRecipePage
        title={ingredient.name}
        recipes={toBakedRecipeListItems(relatedRecipes, {
          pickQuantity: getIngredientQuantityPicker(ingredient),
        })}
        catalogKey={
          relatedRecipes.length > 0
            ? `ingredient/${ingredient.type}/${ingredient.slug}`
            : undefined
        }
        recipeCount={relatedRecipes.length}
        listHeader={`Recipes using ${ingredient.name}`}
        underTitle={
          <>
            <CategoryChips categories={ingredient.categories} />
            {hasSubstitutes && (
              <SubstitutionSection
                ingredientName={ingredient.name}
                substitutes={substitution?.substitutes ?? []}
                relatedCategories={substitution?.relatedCategories ?? []}
                taxonomyOptions={taxonomyOptions}
                recipeCounts={recipeCounts}
              />
            )}
          </>
        }
        footer={<FixBugCard fixUrl={getIngredientEditUrl(ingredient)} m={1} />}
      >
        {firstVideo && <Video id={firstVideo.videoId} start={firstVideo.start} />}
        {ingredient.description && (
          <Card m={1}>
            <CardContent>
              <p>{ingredient.description}</p>
            </CardContent>
          </Card>
        )}
        <CategoryCards categories={ingredient.categories} />
        {ingredient.ingredients.length > 0 && (
          <IngredientList ingredients={ingredient.ingredients} />
        )}
        {Array.isArray(ingredient.instructions) && ingredient.instructions.length > 0 && (
          <InstructionList instructions={ingredient.instructions} />
        )}
        <IngredientCalculators ingredient={ingredient} />
        <IngredientCalculatorTiles ingredient={ingredient} />
        {additionalVideos.length > 0 && (
          <VideoListCard title="Other videos" refs={additionalVideos} m={1} />
        )}
        {websites.length > 0 && <WebsiteListCard refs={websites} m={1} />}
      </SearchableRecipePage>
    </>
  );
}
