import { getCategory, getChildCategories } from '@cocktails/data/categories';
import {
  getIngredientRecipeCounts,
  getIngredientsForCategory,
} from '@cocktails/data/ingredients';
import { getCategoryPageParams } from '@cocktails/data/params';
import { getRecipeByCategory } from '@cocktails/data/recipes';
import { getTaxonomyNodes } from '@cocktails/data/taxonomies';
import type { Metadata } from 'next';
import { notFound, unstable_rethrow } from 'next/navigation';
import FixBugCard from '#/components/card/FixBugCard';
import VideoListCard from '#/components/card/VideoListCard';
import CategoryChips from '#/components/CategoryChips';
import CategoryMembers from '#/components/CategoryMembers';
import { LinkList, LinkListItem } from '#/components/list/LinkList';
import SearchableRecipePage from '#/components/SearchableRecipePage';
import { Card, CardContent } from '#/components/ui/card';
import Video from '#/components/Video';
import { getCategoryEditUrl, getCategoryUrl } from '#/modules/url';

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

    return {
      title: `Indexotica | Learn about ${category.name}`,
      description:
        category.description ??
        `Learn about ${category.name}, its bottles and the cocktail recipes that use it.`,
    };
  } catch (error) {
    unstable_rethrow(error);
    notFound();
  }
}

export default async function CategoryPage({ params }: { params: Promise<Params> }) {
  const { slug } = await params;

  const category = await getCategory(slug);
  const [members, relatedRecipes, childCategories, recipeCounts, taxonomyNodes] =
    await Promise.all([
      getIngredientsForCategory(category),
      getRecipeByCategory(category),
      getChildCategories(category),
      getIngredientRecipeCounts(),
      getTaxonomyNodes(),
    ]);
  // A category a taxonomy node defines has no file of its own: its definition
  // lives in that taxonomy's file, where the fix-it card has to point.
  const taxonomyNode = taxonomyNodes.get(category.slug);
  const taxonomy = taxonomyNode ? { slug: taxonomyNode.taxonomySlug } : undefined;

  const videos = category.refs.filter((ref) => ref.type === 'youtube');
  const [firstVideo, ...additionalVideos] = videos;

  return (
    <SearchableRecipePage
      title={category.name}
      catalogKey={relatedRecipes.length > 0 ? `category/${category.slug}` : undefined}
      recipeCount={relatedRecipes.length}
      listHeader={`Recipes using ${category.name}`}
      underTitle={
        <CategoryChips categories={category.parents} label="Parent categories" />
      }
      footer={<FixBugCard fixUrl={getCategoryEditUrl(category, taxonomy)} m={1} />}
    >
      {firstVideo && <Video id={firstVideo.videoId} start={firstVideo.start} />}
      {category.description && (
        <Card m={1}>
          <CardContent>
            <p>{category.description}</p>
          </CardContent>
        </Card>
      )}
      {childCategories.length > 0 && (
        <LinkList
          header={`Subcategories of ${category.name}`}
          items={childCategories}
          renderItem={(childCategory) => (
            <LinkListItem
              key={childCategory.slug}
              href={getCategoryUrl(childCategory)}
              primary={childCategory.name}
            />
          )}
        />
      )}
      <CategoryMembers
        category={category}
        members={members}
        recipeCounts={recipeCounts}
      />
      {additionalVideos.length > 0 && (
        <VideoListCard title="Other videos" refs={additionalVideos} m={1} />
      )}
    </SearchableRecipePage>
  );
}
