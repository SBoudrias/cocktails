import type { RootIngredient, WebsiteRef, YoutubeRef } from '@cocktails/data';
import { getCategoryTaxonomies } from '@cocktails/data/categories';
import {
  getIngredient,
  getIngredientRecipeCounts,
  getIngredientRefs,
  getRecipesForIngredient,
  getSubstitutesForIngredient,
  getTaxonomySubstitutes,
} from '@cocktails/data/ingredients';
import { getIngredientPageParams } from '@cocktails/data/params';
import type { Metadata } from 'next';
import { notFound, unstable_rethrow } from 'next/navigation';
import CategoryCards from '#/components/card/CategoryCards';
import DescriptionCard from '#/components/card/DescriptionCard';
import FixBugCard from '#/components/card/FixBugCard';
import VideoListCard from '#/components/card/VideoListCard';
import WebsiteListCard from '#/components/card/WebsiteListCard';
import CategoryChips from '#/components/CategoryChips';
import IngredientList from '#/components/IngredientList';
import InstructionList from '#/components/InstructionList';
import JsonLd from '#/components/JsonLd';
import SearchableRecipePage from '#/components/SearchableRecipePage';
import SubstitutionSection from '#/components/SubstitutionSection';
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
import { getIngredientCalculators } from '#/modules/techniques/ingredientCalculators';
import { getIngredientEditUrl } from '#/modules/url';
import IngredientCalculators from './IngredientCalculators';
import IngredientCalculatorTiles from './IngredientCalculatorTiles';

type Params = { type: string; slug: string };

/**
 * Whether the reference column beside the recipe list will show anything:
 * every block the page renders there owns its empty state, so a bare bottle —
 * no video, no description, no substitutes, no described category, no
 * composition of its own, no calculator, no refs — would leave the column
 * empty and the page reads better as the one centered column it was.
 */
function hasReferenceContent({
  ingredient,
  firstVideo,
  hasSubstitutes,
  additionalVideos,
  websites,
}: {
  ingredient: RootIngredient;
  firstVideo: YoutubeRef | undefined;
  hasSubstitutes: boolean;
  additionalVideos: YoutubeRef[];
  websites: WebsiteRef[];
}) {
  return (
    firstVideo !== undefined ||
    Boolean(ingredient.description) ||
    hasSubstitutes ||
    ingredient.categories.some((category) => category.description) ||
    ingredient.ingredients.length > 0 ||
    (ingredient.instructions?.length ?? 0) > 0 ||
    getIngredientCalculators(ingredient).length > 0 ||
    additionalVideos.length > 0 ||
    websites.length > 0
  );
}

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

  // The chips carry the taxonomies classifying each category, so the page
  // leads with the reader's preferred one once it is read in the browser.
  const chips = await Promise.all(
    ingredient.categories.map(async (category) => ({
      slug: category.slug,
      name: category.name,
      taxonomySlugs: (await getCategoryTaxonomies(category)).map(({ slug }) => slug),
    })),
  );

  const { videos, websites } = getIngredientRefs(ingredient);
  const [firstVideo, ...additionalVideos] = videos;

  const referenceContent = hasReferenceContent({
    ingredient,
    firstVideo,
    hasSubstitutes,
    additionalVideos,
    websites,
  });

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
        underTitle={<CategoryChips categories={chips} />}
        hasReferenceContent={referenceContent}
        footer={
          <FixBugCard
            fixUrl={getIngredientEditUrl(ingredient)}
            className="mx-(--page-inset-tight) my-2"
          />
        }
      >
        <Video video={firstVideo} />
        <DescriptionCard text={ingredient.description} />
        {hasSubstitutes && (
          <SubstitutionSection
            ingredientName={ingredient.name}
            substitutes={substitution?.substitutes ?? []}
            relatedCategories={substitution?.relatedCategories ?? []}
            taxonomyOptions={taxonomyOptions}
            recipeCounts={recipeCounts}
          />
        )}
        <CategoryCards categories={ingredient.categories} />
        <IngredientList ingredients={ingredient.ingredients} />
        <InstructionList instructions={ingredient.instructions} />
        <IngredientCalculators ingredient={ingredient} />
        <IngredientCalculatorTiles ingredient={ingredient} />
        <VideoListCard
          title="Other videos"
          refs={additionalVideos}
          className="mx-(--page-inset-tight) my-2"
        />
        <WebsiteListCard refs={websites} className="mx-(--page-inset-tight) my-2" />
      </SearchableRecipePage>
    </>
  );
}
