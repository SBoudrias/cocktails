import { getIngredientsForTaxonomy } from '@cocktails/data/ingredients';
import { getTaxonomies } from '@cocktails/data/taxonomies';
import type { Metadata } from 'next';
import AppHeader from '#/components/AppHeader';
import { LinkList, LinkListItem } from '#/components/list/LinkList';
import { getTaxonomyUrl } from '#/modules/url';

export const metadata: Metadata = {
  title: 'Indexotica | Taxonomies',
  description:
    "Browse the catalog's taxonomies: each one's categories and the bottles they classify.",
};

/** A count with its noun, singular or plural ("1 category", "8 categories"). */
const countOf = (count: number, [one, many]: [one: string, many: string]) =>
  `${count} ${count === 1 ? one : many}`;

export default async function TaxonomyListPage() {
  const taxonomies = await Promise.all(
    (await getTaxonomies()).map(async (taxonomy) => ({
      taxonomy,
      // The bottle list the taxonomy's own page leads with, so this count is
      // the number of bottles that page holds.
      bottleCount: (await getIngredientsForTaxonomy(taxonomy)).length,
    })),
  );

  return (
    <>
      <AppHeader title="Taxonomies" />
      <div className="mt-4">
        <LinkList
          items={taxonomies}
          renderItem={({ taxonomy, bottleCount }) => (
            <LinkListItem
              key={taxonomy.slug}
              href={getTaxonomyUrl(taxonomy)}
              primary={taxonomy.name}
              secondary={
                <>
                  <span className="block">
                    {countOf(taxonomy.nodes.length, ['category', 'categories'])} ·{' '}
                    {countOf(bottleCount, ['bottle', 'bottles'])}
                  </span>
                  {taxonomy.description}
                </>
              }
            />
          )}
        />
      </div>
    </>
  );
}
