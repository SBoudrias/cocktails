import { getAllIngredients } from '@cocktails/data/ingredients';
import type { Metadata } from 'next';
import { LinkListItem } from '#/components/list/LinkList';
import SearchableList from '#/components/search/SearchableList';
import SearchHeader from '#/components/search/SearchHeader';
import { Card, CardHeader, CardTitle } from '#/components/ui/card';
import { toIngredientListItems } from '#/modules/ingredientListItem';

export const metadata: Metadata = {
  title: 'Bottles',
  description:
    'Every spirit, liqueur and non-alcoholic bottle in the Indexotica catalog, each with the cocktail recipes that use it.',
};

export default async function BottlesPage() {
  const allIngredients = await getAllIngredients();

  const bottles = allIngredients.filter((ingredient) => {
    return (
      ingredient.type === 'liqueur' ||
      ingredient.type === 'spirit' ||
      ingredient.type === 'non-alcoholic'
    );
  });

  return (
    <>
      <SearchHeader title="All Bottles" />
      <SearchableList
        rows={toIngredientListItems(bottles).map(({ name, href, searchText }) => ({
          name,
          node: <LinkListItem href={href} primary={name} />,
          searchText,
        }))}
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
