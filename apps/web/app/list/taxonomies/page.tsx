import { getCoveredCategories } from '@cocktails/data/categories';
import { getIngredientsForTaxonomy } from '@cocktails/data/ingredients';
import { getTaxonomies } from '@cocktails/data/taxonomies';
import type { Metadata } from 'next';
import AppHeader from '#/components/AppHeader';
import JsonLd from '#/components/JsonLd';
import PageColumn from '#/components/layout/PageColumn';
import { LinkList, LinkListItem } from '#/components/list/LinkList';
import PreferredTaxonomyChip from '#/components/PreferredTaxonomyChip';
import PreferredTaxonomyLink from '#/components/PreferredTaxonomyLink';
import {
  getCollectionPageJsonLd,
  getListBreadcrumbJsonLd,
} from '#/modules/structuredData/list';
import { getCategoryUrl, getTaxonomyListUrl } from '#/modules/url';

const DESCRIPTION =
  "Browse the catalog's taxonomies: each one's categories and the bottles they classify.";

export const metadata: Metadata = {
  title: 'Taxonomies',
  description: DESCRIPTION,
};

/** A count with its noun, singular or plural ("1 category", "8 categories"). */
const countOf = (count: number, [one, many]: [one: string, many: string]) =>
  `${count} ${count === 1 ? one : many}`;

export default async function TaxonomyListPage() {
  const taxonomies = await Promise.all(
    (await getTaxonomies()).map(async (taxonomy) => ({
      taxonomy,
      // Every bottle the taxonomy's nodes classify, each counted once.
      bottleCount: (await getIngredientsForTaxonomy(taxonomy)).length,
      covers: await getCoveredCategories(taxonomy),
    })),
  );
  const rows = taxonomies
    // A taxonomy covering several spirits (Agave: Tequila and Mezcal) rows
    // under each of them.
    .flatMap(({ taxonomy, bottleCount, covers }) =>
      covers.map((cover) => ({ cover, taxonomy, bottleCount })),
    );

  return (
    <>
      <JsonLd
        data={getCollectionPageJsonLd({
          name: 'Taxonomies',
          description: DESCRIPTION,
          path: getTaxonomyListUrl(),
          // The taxonomies themselves, each named once in the order the list
          // sorts them (by name) — a taxonomy covering several spirits has a
          // row under each, but it is one list entry, pointing at the first
          // cover page, where its tree is drawn.
          items: taxonomies
            .flatMap(({ taxonomy, covers }) => {
              const [cover] = covers;
              return cover === undefined
                ? []
                : [{ name: taxonomy.name, href: getCategoryUrl(cover) }];
            })
            .toSorted((a, b) => a.name.localeCompare(b.name)),
        })}
      />
      <JsonLd
        data={getListBreadcrumbJsonLd({
          name: 'Taxonomies',
          path: getTaxonomyListUrl(),
        })}
      />
      <PageColumn>
        <AppHeader title="Taxonomies" />
        <PreferredTaxonomyLink
          taxonomies={taxonomies.map(({ taxonomy }) => ({
            slug: taxonomy.slug,
            name: taxonomy.name,
          }))}
        />
        <div className="mt-4">
          <LinkList
            items={rows}
            config={{
              groupBy: ({ cover }) => cover.name,
              sortItemBy: (a, b) => a.taxonomy.name.localeCompare(b.taxonomy.name),
              sortHeaderBy: (a, b) => a.localeCompare(b),
            }}
            renderItem={({ cover, taxonomy, bottleCount }) => (
              <LinkListItem
                key={`${cover.slug}/${taxonomy.slug}`}
                // The cover's page draws every taxonomy covering it: the row
                // opens it on its own guide.
                href={getCategoryUrl(cover, { guide: taxonomy })}
                primary={taxonomy.name}
                secondary={
                  <>
                    {countOf(taxonomy.nodes.length, ['category', 'categories'])} ·{' '}
                    {countOf(bottleCount, ['bottle', 'bottles'])}
                  </>
                }
                tertiary={<PreferredTaxonomyChip taxonomySlug={taxonomy.slug} />}
              />
            )}
          />
        </div>
      </PageColumn>
    </>
  );
}
