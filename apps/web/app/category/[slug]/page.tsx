import {
  getCategory,
  getCategoryTaxonomy,
  getChildCategories,
  getMappedCategories,
} from '@cocktails/data/categories';
import {
  getIngredientRecipeCounts,
  getIngredientsForCategory,
} from '@cocktails/data/ingredients';
import { getCategoryPageParams } from '@cocktails/data/params';
import { getRecipeByCategory } from '@cocktails/data/recipes';
import type { Metadata } from 'next';
import { notFound, unstable_rethrow } from 'next/navigation';
import BottleMembers from '#/components/BottleMembers';
import FixBugCard from '#/components/card/FixBugCard';
import VideoListCard from '#/components/card/VideoListCard';
import CategoryChips from '#/components/CategoryChips';
import { LinkList, LinkListItem } from '#/components/list/LinkList';
import SearchableRecipePage from '#/components/SearchableRecipePage';
import TaxonomyOptionsList from '#/components/TaxonomyOptionsList';
import { Card, CardContent } from '#/components/ui/card';
import Video from '#/components/Video';
import { getCategoryUrl } from '#/modules/url';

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
  const [members, relatedRecipes, childCategories, recipeCounts, taxonomy, mappings] =
    await Promise.all([
      getIngredientsForCategory(category),
      getRecipeByCategory(category),
      getChildCategories(category),
      getIngredientRecipeCounts(),
      getCategoryTaxonomy(category),
      getMappedCategories(category),
    ]);

  const videos = category.refs.filter((ref) => ref.type === 'youtube');
  const [firstVideo, ...additionalVideos] = videos;

  return (
    <SearchableRecipePage
      title={category.name}
      catalogKey={relatedRecipes.length > 0 ? `category/${category.slug}` : undefined}
      recipeCount={relatedRecipes.length}
      listHeader={`Recipes using ${category.name}`}
      underTitle={
        <CategoryChips
          categories={category.parents}
          label="Parent categories"
          taxonomy={taxonomy}
        />
      }
      footer={
        <FixBugCard
          fixUrl={`https://github.com/SBoudrias/cocktails/edit/main/src/data/categories/${category.slug}.json`}
          m={1}
        />
      }
    >
      {firstVideo && <Video id={firstVideo.videoId} start={firstVideo.start} />}
      {category.description && (
        <Card m={1}>
          <CardContent>
            <p>{category.description}</p>
          </CardContent>
        </Card>
      )}
      {mappings.length > 0 && (
        <TaxonomyOptionsList
          groups={mappings.map(({ taxonomy: target, categories }) => ({
            taxonomy: target,
            options: categories.map((mapped) => ({
              type: 'category',
              category: mapped,
            })),
          }))}
        />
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
      <BottleMembers
        header={`Examples of ${category.name}`}
        drawerTitle={`${category.name} bottles`}
        drawerDescription={`Every bottle filed under ${category.name}, its child categories included — the most-used first.`}
        members={members}
        recipeCounts={recipeCounts}
      />
      {additionalVideos.length > 0 && (
        <VideoListCard title="Other videos" refs={additionalVideos} m={1} />
      )}
    </SearchableRecipePage>
  );
}
