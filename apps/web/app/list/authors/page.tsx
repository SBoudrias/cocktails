import { getAuthorCredits } from '@cocktails/data/credits';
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
  const authors = await getAuthorCredits();

  const rows = authors.map((author) => ({
    name: author.name,
    href: getAuthorRecipesUrl(author.slug),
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
      {/* The page heading rides the reading column; the list below takes
          the shell's full width so its own grid can center the rows with
          the index rail beside them. */}
      <div className="md:mx-auto md:w-full md:max-w-(--reading-max-w)">
        <SearchHeader title="All Authors" />
      </div>
      <SearchableList
        rows={rows}
        emptyState={
          <Card className="m-4">
            <CardHeader>
              <CardTitle>No results found</CardTitle>
            </CardHeader>
          </Card>
        }
      />
    </>
  );
}
