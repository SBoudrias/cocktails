import { getRecipeStyles, getRecipesByStyle } from '@cocktails/data/styles';
import type { Metadata } from 'next';
import AppHeader from '#/components/AppHeader';
import JsonLd from '#/components/JsonLd';
import PageColumn from '#/components/layout/PageColumn';
import { LinkList, LinkListItem } from '#/components/list/LinkList';
import {
  getCollectionPageJsonLd,
  getListBreadcrumbJsonLd,
} from '#/modules/structuredData/list';
import { getStyleListUrl, getStyleRecipesUrl } from '#/modules/url';

const DESCRIPTION =
  'Browse cocktails by style: tiki, the classic prep families and the six root families every drink varies on.';

export const metadata: Metadata = {
  title: 'Cocktail Styles',
  description: DESCRIPTION,
};

export default async function StyleListPage() {
  // A style nothing in the corpus matches links nowhere.
  const styles = (
    await Promise.all(
      getRecipeStyles().map(async (style) => ({
        style,
        recipeCount: (await getRecipesByStyle(style.slug)).length,
      })),
    )
  ).filter(({ recipeCount }) => recipeCount > 0);

  return (
    <>
      <JsonLd
        data={getCollectionPageJsonLd({
          name: 'Cocktails by Style',
          description: DESCRIPTION,
          path: getStyleListUrl(),
          // The styles the list rows through, in its own order.
          items: styles.map(({ style }) => ({
            name: style.name,
            href: getStyleRecipesUrl(style),
          })),
        })}
      />
      <JsonLd
        data={getListBreadcrumbJsonLd({
          name: 'Cocktails by Style',
          path: getStyleListUrl(),
        })}
      />
      <PageColumn>
        <AppHeader title="Cocktails by Style" />
        <LinkList
          className="mt-4"
          header="Styles"
          items={styles}
          renderItem={({ style, recipeCount }) => (
            <LinkListItem
              key={style.slug}
              href={getStyleRecipesUrl(style)}
              primary={style.name}
              secondary={style.description}
              count={recipeCount}
            />
          )}
        />
      </PageColumn>
    </>
  );
}
