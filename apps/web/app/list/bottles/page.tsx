import { getAllIngredients } from '@cocktails/data/ingredients';
import type { Metadata } from 'next';
import JsonLd from '#/components/JsonLd';
import SearchableList from '#/components/search/SearchableList';
import SearchHeader from '#/components/search/SearchHeader';
import { Card, CardHeader, CardTitle } from '#/components/ui/card';
import { byNameListConfig } from '#/modules/lists/by-name';
import { groupItems } from '#/modules/lists/groupItems';
import { toIngredientListItems } from '#/modules/lists/ingredientListItem';
import {
  getCollectionPageJsonLd,
  getListBreadcrumbJsonLd,
} from '#/modules/structuredData/list';
import { getBottleListUrl } from '#/modules/url';

const DESCRIPTION =
  'Every spirit, liqueur and non-alcoholic bottle in the Indexotica catalog, each with the cocktail recipes that use it.';

export const metadata: Metadata = {
  title: 'Bottles',
  description: DESCRIPTION,
};

export default async function BottlesPage() {
  const allIngredients = await getAllIngredients();

  const bottles = allIngredients.filter(
    (ingredient) =>
      ingredient.type === 'liqueur' ||
      ingredient.type === 'spirit' ||
      ingredient.type === 'non-alcoholic',
  );
  const rows = toIngredientListItems(bottles);

  return (
    <>
      <JsonLd
        data={getCollectionPageJsonLd({
          name: 'All Bottles',
          description: DESCRIPTION,
          path: getBottleListUrl(),
          // The rows as the list lays them out: one letter group per initial.
          items: groupItems(rows, byNameListConfig).flatMap((group) => group.items),
        })}
      />
      <JsonLd
        data={getListBreadcrumbJsonLd({
          name: 'All Bottles',
          path: getBottleListUrl(),
        })}
      />
      {/* The page heading rides the reading column; the list below takes
          the shell's full width so its own grid can center the rows with
          the index rail beside them. */}
      <div className="md:mx-auto md:w-full md:max-w-(--reading-max-w)">
        <SearchHeader title="All Bottles" />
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
