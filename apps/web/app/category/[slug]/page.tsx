import {
  getCategory,
  getCategoryTaxonomy,
  getChildCategories,
} from '@cocktails/data/categories';
import {
  getIngredientRecipeCounts,
  getIngredientsForCategory,
} from '@cocktails/data/ingredients';
import { getCategoryPageParams } from '@cocktails/data/params';
import { getRecipeByCategory } from '@cocktails/data/recipes';
import uniqBy from 'lodash/uniqBy';
import type { Metadata } from 'next';
import { notFound, unstable_rethrow } from 'next/navigation';
import DescriptionCard from '#/components/card/DescriptionCard';
import FixBugCard from '#/components/card/FixBugCard';
import VideoListCard from '#/components/card/VideoListCard';
import WebsiteListCard from '#/components/card/WebsiteListCard';
import { CategoryBottlesDrawerProvider } from '#/components/CategoryBottlesDrawer';
import CategoryHierarchy from '#/components/CategoryHierarchy';
import { getCategoryHierarchy } from '#/components/CategoryHierarchy/load';
import CategoryMembers from '#/components/CategoryMembers';
import CategoryTaxonomyGuides from '#/components/CategoryTaxonomyGuides';
import { getCategoryTaxonomyGuides } from '#/components/CategoryTaxonomyGuides/load';
import JsonLd from '#/components/JsonLd';
import SearchableRecipePage from '#/components/SearchableRecipePage';
import Video from '#/components/Video';
import {
  getCategoryQuantityPicker,
  toBakedRecipeListItems,
} from '#/modules/recipe/recipeListItem';
import { categoryDescription, categoryTitle } from '#/modules/seo/seoMetadata';
import {
  getCategoryBreadcrumbJsonLd,
  getCategoryJsonLd,
} from '#/modules/structuredData/category';
import { getCategoryEditUrl } from '#/modules/url';

type Params = { slug: string };

export async function generateStaticParams(): Promise<Params[]> {
  return getCategoryPageParams();
}

export async function generateMetadata({
  params,
}: {
  params: Promise<Params>;
}): Promise<Metadata> {
  const { slug } = await params;

  try {
    const category = await getCategory(slug);
    const [bottles, recipes] = await Promise.all([
      getIngredientsForCategory(category),
      getRecipeByCategory(category),
    ]);

    return {
      title: categoryTitle(category),
      description: categoryDescription(category, {
        bottles,
        recipeCount: recipes.length,
      }),
    };
  } catch (error) {
    unstable_rethrow(error);
    notFound();
  }
}

export default async function CategoryPage({ params }: { params: Promise<Params> }) {
  const { slug } = await params;

  const category = await getCategory(slug);
  const [members, relatedRecipes, recipeCounts, taxonomy, childCategories, guides] =
    await Promise.all([
      getIngredientsForCategory(category),
      getRecipeByCategory(category),
      getIngredientRecipeCounts(),
      getCategoryTaxonomy(category),
      getChildCategories(category),
      getCategoryTaxonomyGuides(category),
    ]);

  const videos = uniqBy(
    category.refs.filter((ref) => ref.type === 'youtube'),
    'videoId',
  );
  const [firstVideo, ...additionalVideos] = videos;
  const websites = uniqBy(
    category.refs.filter((ref) => ref.type === 'website'),
    'url',
  );
  const hierarchy = await getCategoryHierarchy(category, members.length);

  // Whether the reference column beside the recipe list will show anything:
  // every block below owns its empty state, so a bare category (no video, no
  // description, no hierarchy or guides, no members, no refs) would leave an
  // empty column, and the page reads as the one centered column it was.
  const hasReferenceContent =
    firstVideo !== undefined ||
    (guides.length === 0 && Boolean(category.description)) ||
    hierarchy !== undefined ||
    guides.length > 0 ||
    members.length > 0 ||
    additionalVideos.length > 0 ||
    websites.length > 0;

  return (
    <>
      <JsonLd data={getCategoryJsonLd(category, members, guides)} />
      <JsonLd data={getCategoryBreadcrumbJsonLd(category)} />
      <SearchableRecipePage
        title={category.name}
        recipes={toBakedRecipeListItems(relatedRecipes, {
          pickQuantity: getCategoryQuantityPicker(category, childCategories),
        })}
        catalogKey={relatedRecipes.length > 0 ? `category/${category.slug}` : undefined}
        recipeCount={relatedRecipes.length}
        listHeader={`Recipes using ${category.name}`}
        hasReferenceContent={hasReferenceContent}
        footer={
          <FixBugCard
            fixUrl={getCategoryEditUrl(category, taxonomy)}
            className="mx-(--page-inset-tight) my-2"
          />
        }
      >
        <Video video={firstVideo} />
        {/* A cover's description leads its guide card instead. */}
        {guides.length === 0 && <DescriptionCard text={category.description} />}
        <CategoryBottlesDrawerProvider>
          {hierarchy && <CategoryHierarchy data={hierarchy} />}
          <CategoryTaxonomyGuides
            category={category}
            bottleCount={members.length}
            guides={guides}
            playedVideoIds={new Set(videos.map(({ videoId }) => videoId))}
          />
          <CategoryMembers
            category={category}
            members={members}
            recipeCounts={recipeCounts}
          />
        </CategoryBottlesDrawerProvider>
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
