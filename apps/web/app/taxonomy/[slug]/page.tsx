import type { Taxonomy } from '@cocktails/data';
import { getCategory, getCoveredCategories } from '@cocktails/data/categories';
import { getTaxonomyNodeCounts } from '@cocktails/data/ingredients';
import { getTaxonomyPageParams } from '@cocktails/data/params';
import { getMappedTaxonomies, getTaxonomy } from '@cocktails/data/taxonomies';
import type { Metadata } from 'next';
import { notFound, unstable_rethrow } from 'next/navigation';
import AppHeader from '#/components/AppHeader';
import VideoListCard from '#/components/card/VideoListCard';
import CategoryChips from '#/components/CategoryChips';
import TaxonomyTree, { type TaxonomyTreeItem } from '#/components/TaxonomyTree';
import { Card, CardContent } from '#/components/ui/card';
import Video from '#/components/Video';
import TaxonomyDescription from './TaxonomyDescription';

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
  const [nodeCategories, nodeCounts, coveredCategories, mappedTaxonomies] =
    await Promise.all([
      Promise.all(
        taxonomy.nodes.map(async (node) => ({
          node,
          category: await getCategory(node.slug),
        })),
      ),
      getTaxonomyNodeCounts(taxonomy),
      getCoveredCategories(taxonomy),
      getMappedTaxonomies(taxonomy),
    ]);

  const nodes: NodeTreeItem[] = nodeCategories.map(({ node, category }) => ({
    node,
    treeItem: {
      category,
      bottleCount: nodeCounts.get(node.slug) ?? 0,
      children: [],
    },
  }));

  // The taxonomy's own hierarchy: each node hangs under every taxonomy node
  // its parents name (a node naming two nodes appears under both), and the
  // nodes whose parents name no node of the taxonomy — a cover — are the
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

  // The taxonomy's categories are its leaf nodes: the meta-categories above
  // them only group them (Smuggler's Cove's 21 categories under its 2
  // meta-categories).
  const metaNames = new Set(taxonomy.nodes.flatMap((node) => node.parents ?? []));
  const categoryCount = taxonomy.nodes.filter((node) => !metaNames.has(node.name)).length;
  const coverLabel = taxonomy.covers?.join(', ');
  const videos = (taxonomy.refs ?? []).filter((ref) => ref.type === 'youtube');
  const [firstVideo, ...additionalVideos] = videos;

  return (
    <>
      <AppHeader
        title={taxonomy.name}
        underTitle={
          <CategoryChips
            categories={coveredCategories}
            label="Covered categories"
            countLabel={`${categoryCount} ${categoryCount === 1 ? 'category' : 'categories'}`}
            mappedTaxonomies={mappedTaxonomies}
          />
        }
      />
      {firstVideo && <Video id={firstVideo.videoId} start={firstVideo.start} />}
      {taxonomy.description && (
        <Card m={1}>
          <CardContent>
            <TaxonomyDescription text={taxonomy.description} />
          </CardContent>
        </Card>
      )}
      <TaxonomyTree
        header={coverLabel ? `${coverLabel} categories` : 'Categories'}
        items={roots}
      />
      {additionalVideos.length > 0 && (
        <VideoListCard title="Other videos" refs={additionalVideos} m={1} />
      )}
    </>
  );
}
