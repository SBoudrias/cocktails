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
 * via `parents`), returning the nested tree along with every discovered
 * category so their bottle counts can be fetched in one batch.
 */
async function collectExternalChildren(
  category: Category,
  taxonomySlugs: Set<string>,
  ancestors: Set<string>,
  discovered: Map<string, Category>,
): Promise<TaxonomyTreeItem[]> {
  const directChildren = await getDirectChildCategories(category);
  const external = directChildren.filter(
    (child) => !taxonomySlugs.has(child.slug) && !ancestors.has(child.slug),
  );

  return Promise.all(
    external.map(async (child) => {
      discovered.set(child.slug, child);
      const nextAncestors = new Set(ancestors).add(child.slug);
      return {
        category: child,
        bottleCount: 0,
        children: await collectExternalChildren(
          child,
          taxonomySlugs,
          nextAncestors,
          discovered,
        ),
      };
    }),
  );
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
  const extraCategories = new Map<string, Category>();

  const nodes: NodeTreeItem[] = await Promise.all(
    nodeCategories.map(async ({ node, category }) => {
      const [externalChildren, mappings] = await Promise.all([
        collectExternalChildren(
          category,
          taxonomySlugs,
          new Set([category.slug]),
          extraCategories,
        ),
        getMappedCategories(category),
      ]);

      const seenChildSlugs = new Set(
        externalChildren.map((child) => child.category.slug),
      );
      const mappedChildren: TaxonomyTreeItem[] = [];
      for (const { taxonomy: sourceTaxonomy, categories: mappedCategories } of mappings) {
        for (const mapped of mappedCategories) {
          if (taxonomySlugs.has(mapped.slug) || seenChildSlugs.has(mapped.slug)) {
            continue;
          }
          seenChildSlugs.add(mapped.slug);
          extraCategories.set(mapped.slug, mapped);
          mappedChildren.push({
            category: mapped,
            bottleCount: 0,
            children: [],
            sourceTaxonomy,
          });
        }
      }

      return {
        node,
        treeItem: {
          category,
          bottleCount: nodeCounts.get(node.slug) ?? 0,
          children: [...externalChildren, ...mappedChildren],
        },
      };
    }),
  );

  const categoriesToCount = [
    ...new Map(
      [...coveredCategories, ...extraCategories.values()].map(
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
