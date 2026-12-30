import {
  getRecipeStyle,
  getRecipeStyles,
  getRecipesByStyle,
} from '@cocktails/data/styles';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import JsonLd from '#/components/JsonLd';
import SearchableRecipePage from '#/components/SearchableRecipePage';
import { Card, CardContent } from '#/components/ui/card';
import {
  toBakedRecipeListItems,
  toRecipeListItems,
} from '#/modules/recipe/recipeListItem';
import { styleDescription, styleTitle } from '#/modules/seo/seoMetadata';
import {
  getCollectionPageJsonLd,
  getListBreadcrumbJsonLd,
} from '#/modules/structuredData/list';
import { getStyleListUrl, getStyleRecipesUrl } from '#/modules/url';

type Params = { slug: string };

async function getStylePageData(slug: string) {
  // An unknown slug renders notFound; any other loader failure fails the
  // build loudly instead of turning into a missing page.
  if (!getRecipeStyles().some((style) => style.slug === slug)) return null;

  const style = getRecipeStyle(slug);
  const recipes = await getRecipesByStyle(slug);

  return { style, recipes };
}

export async function generateStaticParams(): Promise<Params[]> {
  const pages = await Promise.all(
    getRecipeStyles().map(async (style) => ({
      slug: style.slug,
      // A style nothing in the corpus matches renders no page.
      hasRecipes: (await getRecipesByStyle(style.slug)).length > 0,
    })),
  );

  return pages.flatMap(({ slug, hasRecipes }) => (hasRecipes ? [{ slug }] : []));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<Params>;
}): Promise<Metadata> {
  const { slug } = await params;
  const page = await getStylePageData(slug);

  if (page == null) return { title: 'Style Not Found' };

  return {
    title: styleTitle(page.style),
    description: styleDescription(page.style, page.recipes.length),
  };
}

export default async function StyleRecipesPage({ params }: { params: Promise<Params> }) {
  const { slug } = await params;
  const page = await getStylePageData(slug);

  if (page == null || page.recipes.length === 0) {
    notFound();
  }

  const { style, recipes } = page;

  return (
    <>
      <JsonLd
        data={getCollectionPageJsonLd({
          name: `${style.name} Recipes`,
          description: styleDescription(style, recipes.length),
          path: getStyleRecipesUrl(style),
          // The style's recipes as its list rows them, in the data's order.
          items: toRecipeListItems(recipes),
        })}
      />
      <JsonLd
        data={getListBreadcrumbJsonLd(
          { name: `${style.name} Recipes`, path: getStyleRecipesUrl(style) },
          [{ name: 'Cocktails by Style', path: getStyleListUrl() }],
        )}
      />
      <SearchableRecipePage
        title={`${style.name} Recipes`}
        recipes={toBakedRecipeListItems(recipes)}
        catalogKey={`list/style/${style.slug}`}
        recipeCount={recipes.length}
        listHeader="All Recipes"
      >
        <Card className="mx-(--page-inset) my-4">
          <CardContent>
            <p>{style.description}</p>
          </CardContent>
        </Card>
      </SearchableRecipePage>
    </>
  );
}
