import type { Category, Taxonomy } from '@cocktails/data';
import {
  getCategory,
  getCoveredCategories,
  getDirectChildCategories,
  getMappedCategories,
} from '@cocktails/data/categories';
import {
  getCategoryBottleCounts,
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

type Params = { slug: string };

type NodeTreeItem = {
  node: Taxonomy['nodes'][number];
  treeItem: TaxonomyTreeItem;
};

/**
 * Group a taxonomy's root nodes into rendered sections:
 *
 * - Every covered category (e.g. Rum on Smuggler's Cove, Tequila and Mezcal
 *   on Agave, Whiskey on Whiskey) becomes a sticky section header linking to
 *   its category page with its bottle count. All taxonomy nodes — including
 *   meta-categories like Molasses and evaporated cane rums and Fresh cane
 *   juice rums — stay as rows inside the section with their descendants
 *   stepped in underneath them, so every level of nesting stays visible.
 * - Any root node not naming a covered category falls back to a trailing
 *   section.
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
}): TaxonomyTreeSection[] {
  if (coveredCategories.length === 0) {
    return [{ title: fallbackHeader, items: rootNodes.map(({ treeItem }) => treeItem) }];
  }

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
    sections.push({ title: fallbackHeader, items: unmatched });
  }

  return sections;
}

/**
 * Walk every subcategory below a taxonomy node that lives outside this
 * taxonomy's own node list (e.g. regional/proof variants filed under a node
 * via `parents`), returning both the nested tree and every discovered category
 * so their bottle counts can be fetched in one batch.
 */
async function collectExternalChildren(
  category: Category,
  taxonomySlugs: Set<string>,
  ancestors: Set<string>,
): Promise<{ items: TaxonomyTreeItem[]; discovered: Category[] }> {
  const directChildren = await getDirectChildCategories(category);
  const external = directChildren.filter(
    (child) => !taxonomySlugs.has(child.slug) && !ancestors.has(child.slug),
  );

  const subtrees = await Promise.all(
    external.map(async (child) => {
      const nextAncestors = new Set(ancestors).add(child.slug);
      const nested = await collectExternalChildren(child, taxonomySlugs, nextAncestors);
      return {
        item: {
          category: child,
          bottleCount: 0,
          children: nested.items,
        },
        discovered: [child, ...nested.discovered],
      };
    }),
  );

  return {
    items: subtrees.map(({ item }) => item),
    discovered: subtrees.flatMap(({ discovered }) => discovered),
  };
}

/**
 * Build one taxonomy node's tree item with its external subcategories and
 * cross-taxonomy mapped equivalents attached, returning any extra categories
 * that still need bottle counts.
 */
async function buildNodeTreeItem({
  node,
  category,
  bottleCount,
  taxonomySlugs,
}: {
  node: Taxonomy['nodes'][number];
  category: Category;
  bottleCount: number;
  taxonomySlugs: Set<string>;
}): Promise<{ entry: NodeTreeItem; discovered: Category[] }> {
  const [external, mappings] = await Promise.all([
    collectExternalChildren(category, taxonomySlugs, new Set([category.slug])),
    getMappedCategories(category),
  ]);

  const seenChildSlugs = new Set(external.items.map((child) => child.category.slug));
  const mappedChildren: TaxonomyTreeItem[] = [];
  const mappedDiscovered: Category[] = [];

  for (const { taxonomy: sourceTaxonomy, categories: mappedCategories } of mappings) {
    for (const mapped of mappedCategories) {
      if (taxonomySlugs.has(mapped.slug) || seenChildSlugs.has(mapped.slug)) {
        continue;
      }
      seenChildSlugs.add(mapped.slug);
      mappedDiscovered.push(mapped);
      mappedChildren.push({
        category: mapped,
        bottleCount: 0,
        children: [],
        sourceTaxonomy,
      });
    }
  }

  return {
    entry: {
      node,
      treeItem: {
        category,
        bottleCount,
        children: [...external.items, ...mappedChildren],
      },
    },
    discovered: [...external.discovered, ...mappedDiscovered],
  };
}

/** Populate bottle counts across nested external/mapped tree items in place. */
function applyBottleCounts(
  items: TaxonomyTreeItem[],
  counts: Map<string, number>,
  taxonomySlugs: Set<string>,
) {
  for (const item of items) {
    if (!taxonomySlugs.has(item.category.slug)) {
      item.bottleCount = counts.get(item.category.slug) ?? 0;
    }
    applyBottleCounts(item.children, counts, taxonomySlugs);
  }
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

  const taxonomySlugs = new Set(taxonomy.nodes.map((node) => node.slug));
  const builtNodes = await Promise.all(
    nodeCategories.map(({ node, category }) =>
      buildNodeTreeItem({
        node,
        category,
        bottleCount: nodeCounts.get(node.slug) ?? 0,
        taxonomySlugs,
      }),
    ),
  );

  const nodes = builtNodes.map(({ entry }) => entry);
  const categoriesToCount = [
    ...new Map(
      [...coveredCategories, ...builtNodes.flatMap(({ discovered }) => discovered)].map(
        (category) => [category.slug, category] as const,
      ),
    ).values(),
  ];
  const extraCounts =
    categoriesToCount.length > 0
      ? await getCategoryBottleCounts(categoriesToCount)
      : new Map<string, number>();

  applyBottleCounts(
    nodes.map(({ treeItem }) => treeItem),
    extraCounts,
    taxonomySlugs,
  );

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
  const sections = buildSections({
    rootNodes,
    coveredCategories,
    coverCounts: extraCounts,
    fallbackHeader: coverLabel ? `${coverLabel} categories` : 'Categories',
  });
  const videos = taxonomy.refs.filter((ref) => ref.type === 'youtube');
  const [firstVideo, ...additionalVideos] = videos;

  return (
    <>
      <AppHeader
        title={taxonomy.name}
        underTitle={
          mappedTaxonomies.length > 0 ? (
            <CategoryChips
              groups={[
                {
                  label: 'Mapped taxonomies',
                  caption: 'Maps to',
                  taxonomies: mappedTaxonomies,
                },
              ]}
            />
          ) : undefined
        }
      />
      {firstVideo && <Video id={firstVideo.videoId} start={firstVideo.start} />}
      {taxonomy.description && (
        <Card m={1}>
          <CardContent className="py-3">
            <p className="leading-snug text-foreground/80">{taxonomy.description}</p>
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
