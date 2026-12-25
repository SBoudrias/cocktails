import type { Category, Taxonomy } from '@cocktails/data';
import { getCategory, getCoveredCategories } from '@cocktails/data/categories';
import {
  getCategoryBottleCounts,
  getIngredientPerCategories,
  getTaxonomyNodeCounts,
} from '@cocktails/data/ingredients';
import { getTaxonomyPageParams } from '@cocktails/data/params';
import { getMappedTaxonomies, getTaxonomy } from '@cocktails/data/taxonomies';
import type { Metadata } from 'next';
import { notFound, unstable_rethrow } from 'next/navigation';
import AppHeader from '#/components/AppHeader';
import VideoListCard from '#/components/card/VideoListCard';
import CategoryChips from '#/components/CategoryChips';
import TaxonomyTree, {
  type TaxonomyTreeItem,
  type TaxonomyTreeSection,
} from '#/components/TaxonomyTree';
import { Card, CardContent } from '#/components/ui/card';
import Video from '#/components/Video';
import TaxonomyDescription from './TaxonomyDescription';

type Params = { slug: string };

type NodeTreeItem = {
  node: Taxonomy['nodes'][number];
  treeItem: TaxonomyTreeItem;
  /** Bottles filed directly under this node (not its descendants). */
  directBottleCount: number;
};

/**
 * Group a taxonomy's root nodes into rendered sections:
 *
 * - A multi-cover taxonomy (e.g. Agave covering Tequila and Mezcal) sections
 *   by cover, keeping bottle-holding parents (like Tequila blanco with its
 *   sub-classes) as normal rows with their children stepped in underneath.
 * - A single-cover taxonomy promotes pure 0-direct-bottle meta-categories
 *   (Smuggler's Cove's Fresh cane juice / Molasses headings) to section
 *   headers, while keeping bottle-holding parents and leaves as normal rows.
 */
function buildSections({
  rootNodes,
  coveredCategories,
  coverCounts,
  fallbackHeader,
}: {
  rootNodes: NodeTreeItem[];
  coveredCategories: Category[];
  coverCounts: Map<string, number>;
  fallbackHeader: string;
}): { sections: TaxonomyTreeSection[]; promotedMetaRootCount: number } {
  if (coveredCategories.length > 1) {
    const sections: TaxonomyTreeSection[] = [];
    const matchedSlugs = new Set<string>();

    for (const cover of coveredCategories) {
      const items = rootNodes
        .filter(({ node }) => node.parents?.includes(cover.name))
        .map(({ treeItem }) => {
          matchedSlugs.add(treeItem.category.slug);
          return treeItem;
        });

      if (items.length > 0) {
        sections.push({
          title: cover.name,
          category: cover,
          bottleCount: coverCounts.get(cover.slug) ?? 0,
          items,
        });
      }
    }

    const unmatched = rootNodes
      .filter(({ treeItem }) => !matchedSlugs.has(treeItem.category.slug))
      .map(({ treeItem }) => treeItem);
    if (unmatched.length > 0) {
      sections.push({ title: 'Categories', items: unmatched });
    }

    return { sections, promotedMetaRootCount: 0 };
  }

  const isPureMetaRoot = ({ treeItem, directBottleCount }: NodeTreeItem) =>
    treeItem.children.length > 0 && directBottleCount === 0;

  const metaRoots = rootNodes.filter(isPureMetaRoot);
  const otherRoots = rootNodes
    .filter((entry) => !isPureMetaRoot(entry))
    .map(({ treeItem }) => treeItem);

  if (metaRoots.length > 0) {
    return {
      sections: [
        ...metaRoots.map(({ treeItem }) => ({
          title: treeItem.category.name,
          category: treeItem.category,
          bottleCount: treeItem.bottleCount,
          items: treeItem.children,
        })),
        ...(otherRoots.length > 0 ? [{ title: fallbackHeader, items: otherRoots }] : []),
      ],
      promotedMetaRootCount: metaRoots.length,
    };
  }

  return {
    sections: [{ title: fallbackHeader, items: otherRoots }],
    promotedMetaRootCount: 0,
  };
}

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
  const [
    nodeCategories,
    nodeCounts,
    ingredientsByCategory,
    coveredCategories,
    mappedTaxonomies,
  ] = await Promise.all([
    Promise.all(
      taxonomy.nodes.map(async (node) => ({
        node,
        category: await getCategory(node.slug),
      })),
    ),
    getTaxonomyNodeCounts(taxonomy),
    getIngredientPerCategories(),
    getCoveredCategories(taxonomy),
    getMappedTaxonomies(taxonomy),
  ]);

  const coverCounts =
    coveredCategories.length > 1
      ? await getCategoryBottleCounts(coveredCategories)
      : new Map<string, number>();

  const nodes: NodeTreeItem[] = nodeCategories.map(({ node, category }) => ({
    node,
    directBottleCount: ingredientsByCategory[node.slug]?.length ?? 0,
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

  const rootNodes: NodeTreeItem[] = [];
  for (const entry of nodes) {
    const parents = (entry.node.parents ?? [])
      .map((parentName) => itemsByName.get(parentName))
      .filter((parent) => parent !== undefined);

    if (parents.length === 0) rootNodes.push(entry);
    for (const parent of parents) parent.children.push(entry.treeItem);
  }

  const coverLabel = taxonomy.covers?.join(', ');
  const { sections, promotedMetaRootCount } = buildSections({
    rootNodes,
    coveredCategories,
    coverCounts,
    fallbackHeader: coverLabel ? `${coverLabel} categories` : 'Categories',
  });
  // Count every taxonomy node that actually renders as a category row:
  // only the pure 0-direct-bottle root meta-categories promoted to section
  // headers (Smuggler's Cove's two chart headings) are excluded, so non-root
  // 0-direct-bottle parents (e.g. Whisky single malt Scotch) and multi-cover
  // nodes all keep their count.
  const categoryCount = nodes.length - promotedMetaRootCount;
  const videos = taxonomy.refs.filter((ref) => ref.type === 'youtube');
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
          <CardContent className="py-3">
            <TaxonomyDescription text={taxonomy.description} />
          </CardContent>
        </Card>
      )}
      <TaxonomyTree sections={sections} />
      {additionalVideos.length > 0 && (
        <VideoListCard title="Other videos" refs={additionalVideos} m={1} />
      )}
    </>
  );
}
