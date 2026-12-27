import { getAllCategories } from '@cocktails/data/categories';
import { getAllIngredients } from '@cocktails/data/ingredients';
import type { Metadata } from 'next';
import { LinkListItem } from '#/components/list/LinkList';
import SearchableList from '#/components/search/SearchableList';
import SearchAllLink from '#/components/search/SearchAllLink';
import SearchHeader from '#/components/search/SearchHeader';
import { Card, CardHeader, CardTitle } from '#/components/ui/card';
import { toIngredientListItems } from '#/modules/ingredientListItem';

export const metadata: Metadata = {
  title: 'Ingredients',
  description:
    'Every mixer, juice, syrup, spice and fruit in the Indexotica catalog, each with the cocktail recipes that use it.',
};

export default async function IngredientListPage() {
  const [allIngredients, allCategories] = await Promise.all([
    getAllIngredients(),
    getAllCategories(),
  ]);
  const ingredients = allIngredients.filter((ingredient) => {
    return (
      ingredient.type !== 'liqueur' &&
      ingredient.type !== 'spirit' &&
      ingredient.type !== 'non-alcoholic'
    );
  });

  return (
    <>
      <SearchHeader title="All Ingredients" />
      <SearchableList
        rows={toIngredientListItems([...ingredients, ...allCategories]).map(
          ({ name, href, searchText }) => ({
            name,
            // Ingredient names ship lowercase in the data ("lime", "green
            // apple"), so the rows title-case them like the recipe
            // ingredient list does.
            node: (
              <LinkListItem
                href={href}
                primary={<span className="capitalize">{name}</span>}
              />
            ),
            searchText,
          }),
        )}
        emptyState={
          <>
            <Card m={2}>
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
