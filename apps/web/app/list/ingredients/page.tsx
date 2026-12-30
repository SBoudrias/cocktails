import { getAllCategories } from '@cocktails/data/categories';
import { getAllIngredients } from '@cocktails/data/ingredients';
import type { Metadata } from 'next';
import JsonLd from '#/components/JsonLd';
import SearchableList from '#/components/search/SearchableList';
import SearchAllLink from '#/components/search/SearchAllLink';
import SearchHeader from '#/components/search/SearchHeader';
import { Card, CardHeader, CardTitle } from '#/components/ui/card';
import { byNameListConfig } from '#/modules/lists/by-name';
import { groupItems } from '#/modules/lists/groupItems';
import { toIngredientListItems } from '#/modules/lists/ingredientListItem';
import {
  getCollectionPageJsonLd,
  getListBreadcrumbJsonLd,
} from '#/modules/structuredData/list';
import { getIngredientListUrl } from '#/modules/url';

const DESCRIPTION =
  'Every mixer, juice, syrup, spice and fruit in the Indexotica catalog, each with the cocktail recipes that use it.';

export const metadata: Metadata = {
  title: 'Ingredients',
  description: DESCRIPTION,
};

export default async function IngredientListPage() {
  const [allIngredients, allCategories] = await Promise.all([
    getAllIngredients(),
    getAllCategories(),
  ]);
  const ingredients = allIngredients.filter(
    (ingredient) =>
      ingredient.type !== 'liqueur' &&
      ingredient.type !== 'spirit' &&
      ingredient.type !== 'non-alcoholic',
  );
  const rows = toIngredientListItems([...ingredients, ...allCategories]);

  return (
    <>
      <JsonLd
        data={getCollectionPageJsonLd({
          name: 'All Ingredients',
          description: DESCRIPTION,
          path: getIngredientListUrl(),
          // The rows as the list lays them out: one letter group per initial.
          items: groupItems(rows, byNameListConfig).flatMap((group) => group.items),
        })}
      />
      <JsonLd
        data={getListBreadcrumbJsonLd({
          name: 'All Ingredients',
          path: getIngredientListUrl(),
        })}
      />
      {/* The page heading rides the reading column; the list below takes
          the shell's full width so its own grid can center the rows with
          the index rail beside them. */}
      <div className="md:mx-auto md:w-full md:max-w-(--reading-max-w)">
        <SearchHeader title="All Ingredients" />
      </div>
      <SearchableList
        rows={rows}
        // Ingredient names ship lowercase in the data ("lime", "green
        // apple"), so the rows title-case them like the recipe ingredient
        // list does.
        capitalizeNames
        emptyState={
          <>
            <Card className="m-4">
              <CardHeader>
                <CardTitle>No results found</CardTitle>
              </CardHeader>
            </Card>
            <SearchAllLink />
          </>
        }
      />
    </>
  );
}
