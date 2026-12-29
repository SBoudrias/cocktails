import { getAllRecipes } from '@cocktails/data/recipes';
import type { Metadata } from 'next';
import JsonLd from '#/components/JsonLd';
import SearchableList from '#/components/search/SearchableList';
import SearchHeader from '#/components/search/SearchHeader';
import { Card, CardHeader, CardTitle } from '#/components/ui/card';
import { byNameListConfig } from '#/modules/lists/by-name';
import { groupItems } from '#/modules/lists/groupItems';
import { getAuthorSearchText } from '#/modules/search/searchText';
import {
  getCollectionPageJsonLd,
  getListBreadcrumbJsonLd,
} from '#/modules/structuredData/list';
import { getAuthorListUrl, getAuthorRecipesUrl } from '#/modules/url';

const DESCRIPTION =
  'Every author, bartender and channel behind the cocktail recipes on Indexotica, each with the recipes they created or adapted.';

export const metadata: Metadata = {
  title: 'Authors',
  description: DESCRIPTION,
};

export default async function AuthorListPage() {
  const allRecipes = await getAllRecipes();

  // Extract unique authors from recipe attributions
  const authorsMap = new Map<string, { name: string; recipeCount: number }>();

  for (const recipe of allRecipes) {
    for (const attribution of recipe.attributions) {
      if (
        attribution.relation === 'recipe author' ||
        attribution.relation === 'adapted by'
      ) {
        const authorName = attribution.source;
        const author = authorsMap.get(authorName) ?? {
          name: authorName,
          recipeCount: 0,
        };

        author.recipeCount += 1;
        authorsMap.set(authorName, author);
      }
    }
  }

  const rows = Array.from(authorsMap.values()).map((author) => ({
    name: author.name,
    href: getAuthorRecipesUrl(author.name),
    count: author.recipeCount,
    searchText: getAuthorSearchText(author),
  }));

  return (
    <>
      <JsonLd
        data={getCollectionPageJsonLd({
          name: 'All Authors',
          description: DESCRIPTION,
          path: getAuthorListUrl(),
          // The rows as the list lays them out: one letter group per initial.
          items: groupItems(rows, byNameListConfig).flatMap((group) => group.items),
        })}
      />
      <JsonLd
        data={getListBreadcrumbJsonLd({
          name: 'All Authors',
          path: getAuthorListUrl(),
        })}
      />
      <SearchHeader title="All Authors" />
      <SearchableList
        rows={rows}
        emptyState={
          <Card m={2}>
            <CardHeader>
              <CardTitle>No results found</CardTitle>
            </CardHeader>
          </Card>
        }
      />
    </>
  );
}
