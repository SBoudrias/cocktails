import type { Taxonomy } from '@cocktails/data';
import { getCategory } from '@cocktails/data/categories';
import {
  getIngredientRecipeCounts,
  getIngredientsForCategory,
  getIngredientsForTaxonomy,
} from '@cocktails/data/ingredients';
import { getTaxonomyPageParams } from '@cocktails/data/params';
import { getTaxonomy } from '@cocktails/data/taxonomies';
import type { Metadata } from 'next';
import { notFound, unstable_rethrow } from 'next/navigation';
import AppHeader from '#/components/AppHeader';
import BottleMembers from '#/components/BottleMembers';
import TaxonomyTree, { type TaxonomyTreeItem } from '#/components/TaxonomyTree';
import { Card, CardContent } from '#/components/ui/card';

type Params = { slug: string };

type NodeTreeItem = {
  node: Taxonomy['nodes'][number];
  treeItem: TaxonomyTreeItem;
};

export async function generateStaticParams(): Promise<Params[]> {
  return getTaxonomyPageParams();
}

export async function generateMetadata({
  params,
}: {
  params: Promise<Params>;
}): Promise<Metadata> {
  const { slug } = await params;

  try {
    const taxonomy = await getTaxonomy(slug);

    return {
      title: `Indexotica | ${taxonomy.name}`,
      description:
        taxonomy.description ??
        `The ${taxonomy.name} classification: its categories, their hierarchy and the bottles each holds.`,
    };
  } catch (error) {
    unstable_rethrow(error);
    notFound();
  }
}

export default async function TaxonomyPage({ params }: { params: Promise<Params> }) {
  const { slug } = await params;

  const taxonomy = await getTaxonomy(slug);
  const [nodes, members, recipeCounts] = await Promise.all([
    Promise.all(
      taxonomy.nodes.map(async (node): Promise<NodeTreeItem> => {
        const category = await getCategory(node.slug);

        return {
          node,
          treeItem: {
            category,
            bottleCount: (await getIngredientsForCategory(category)).length,
            children: [],
          },
        };
      }),
    ),
    getIngredientsForTaxonomy(taxonomy),
    getIngredientRecipeCounts(),
  ]);

  // The taxonomy's own hierarchy: each node hangs under the deepest node
  // parent it names, and the nodes hanging straight off a cover are the
  // roots.
  const itemsByName = new Map<string, TaxonomyTreeItem>();
  for (const { node, treeItem } of nodes) itemsByName.set(node.name, treeItem);

  const roots: TaxonomyTreeItem[] = [];
  for (const { node, treeItem } of nodes) {
    const parents = (node.parents ?? [])
      .map((parentName) => itemsByName.get(parentName))
      .filter((parent) => parent !== undefined);

    if (parents.length === 0) roots.push(treeItem);
    for (const parent of parents) parent.children.push(treeItem);
  }

  const coverLabel = taxonomy.covers?.join(', ');

  return (
    <>
      <AppHeader title={taxonomy.name} />
      {taxonomy.description && (
        <Card m={1}>
          <CardContent>
            <p>{taxonomy.description}</p>
          </CardContent>
        </Card>
      )}
      <TaxonomyTree
        header={coverLabel ? `${coverLabel} categories` : 'Categories'}
        items={roots}
      />
      <BottleMembers
        header={`Bottles ${taxonomy.name} classifies`}
        drawerTitle={`${taxonomy.name} bottles`}
        drawerDescription={`Every bottle a ${taxonomy.name} category holds, the most-used first.`}
        members={members}
        recipeCounts={recipeCounts}
      />
    </>
  );
}
