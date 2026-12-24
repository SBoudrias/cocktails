import type { Taxonomy } from '@cocktails/data';
import { getCategory } from '@cocktails/data/categories';
import { getIngredientsForCategory } from '@cocktails/data/ingredients';
import { getTaxonomies } from '@cocktails/data/taxonomies';
import type { Metadata } from 'next';
import AppHeader from '#/components/AppHeader';
import { LinkList, LinkListItem } from '#/components/list/LinkList';
import { List } from '#/components/ui/list';
import { getTaxonomyUrl } from '#/modules/url';

export const metadata: Metadata = {
  title: 'Indexotica | Taxonomies',
  description:
    'Browse the ways the catalog files rum: each taxonomy, the categories it defines and the bottles they hold.',
};

/**
 * How many bottles a taxonomy classifies: its nodes' members, each bottle
 * once (a node's children bring their bottles along, like the taxonomy page's
 * own bottle list).
 */
async function countBottles(taxonomy: Taxonomy): Promise<number> {
  const bottleSlugs = new Set<string>();

  for (const node of taxonomy.nodes) {
    const category = await getCategory(node.slug);
    for (const bottle of await getIngredientsForCategory(category)) {
      bottleSlugs.add(bottle.slug);
    }
  }

  return bottleSlugs.size;
}

/** A count with its noun, singular or plural ("1 category", "8 categories"). */
const countOf = (count: number, [one, many]: [one: string, many: string]) =>
  `${count} ${count === 1 ? one : many}`;

export default async function TaxonomyListPage() {
  const taxonomies = await Promise.all(
    (await getTaxonomies()).map(async (taxonomy) => ({
      taxonomy,
      bottleCount: await countBottles(taxonomy),
    })),
  );

  return (
    <>
      <AppHeader title="Cocktail Taxonomies" />
      <List className="mt-4">
        <LinkList
          header="Taxonomies"
          items={taxonomies}
          renderItem={({ taxonomy, bottleCount }) => (
            <LinkListItem
              key={taxonomy.slug}
              href={getTaxonomyUrl(taxonomy)}
              primary={taxonomy.name}
              secondary={taxonomy.description}
              tertiary={
                <span className="text-xs text-muted-foreground">
                  {countOf(taxonomy.nodes.length, ['category', 'categories'])} ·{' '}
                  {countOf(bottleCount, ['bottle', 'bottles'])}
                </span>
              }
            />
          )}
        />
      </List>
    </>
  );
}
