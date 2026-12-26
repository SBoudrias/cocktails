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
  const rows = (
    await Promise.all(
      (await getTaxonomies()).map(async (taxonomy) => ({
        taxonomy,
        // Every bottle the taxonomy's nodes classify, each counted once.
        bottleCount: (await getIngredientsForTaxonomy(taxonomy)).length,
      })),
    )
  )
    // A taxonomy covering several spirits (Agave: Tequila and Mezcal) rows
    // under each of them.
    .flatMap(({ taxonomy, bottleCount }) =>
      (taxonomy.covers ?? []).map((cover) => ({ cover, taxonomy, bottleCount })),
    );

  return (
    <>
      <AppHeader title="Taxonomies" />
      <div className="mt-4">
        <LinkList
          items={rows}
          config={{
            groupBy: ({ cover }) => cover,
            sortItemBy: (a, b) => a.taxonomy.name.localeCompare(b.taxonomy.name),
            sortHeaderBy: (a, b) => a.localeCompare(b),
          }}
          renderItem={({ cover, taxonomy, bottleCount }) => (
            <LinkListItem
              key={`${cover}/${taxonomy.slug}`}
              href={getTaxonomyUrl(taxonomy)}
              primary={taxonomy.name}
              secondary={
                <>
                  {countOf(taxonomy.nodes.length, ['category', 'categories'])} ·{' '}
                  {countOf(bottleCount, ['bottle', 'bottles'])}
                </>
              }
            />
          )}
        />
      </div>
    </>
  );
}
