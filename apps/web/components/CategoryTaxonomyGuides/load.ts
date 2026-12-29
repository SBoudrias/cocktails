import type { Category, Ref, Taxonomy } from '@cocktails/data';
import {
  getCategory,
  getCoveredCategories,
  getDirectChildCategories,
} from '@cocktails/data/categories';
import {
  getCategoryBottleCounts,
  getTaxonomyNodeCounts,
} from '@cocktails/data/ingredients';
import { getTaxonomies } from '@cocktails/data/taxonomies';
import type { TaxonomyTreeItem } from '#/components/TaxonomyTree';

/** A taxonomy's node paired with the tree box the page draws for it. */
type NodeTreeItem = {
  node: Taxonomy['nodes'][number];
  treeItem: TaxonomyTreeItem;
};

/** The root rows of a taxonomy under one cover, the cover tagged so the page
 * can take its own. */
type CoverSection = { coverSlug?: string; items: TaxonomyTreeItem[] };

/** One taxonomy covering a category, as that category's page draws it: the
 * guide's caption, its classes under this cover and its sources. */
export type CategoryTaxonomyGuide = {
  taxonomy: { name: string; slug: string };
  /** What the taxonomy file says about the classification: who made it, from
   * what. Undefined when the file carries no description. */
  caption?: string;
  /** The taxonomy's own classes under this cover — the Tequila rows of the
   * Agave tree on the Tequila page — as the tree's top-level rows. */
  items: TaxonomyTreeItem[];
  /** The guide's sources — the videos and websites it cites. */
  refs: Ref[];
};

/**
 * Group a taxonomy's root nodes by the covered category they hang under:
 *
 * - Every covered category (e.g. Rum on Smuggler's Cove, Tequila and Mezcal
 *   on Agave, Whiskey on Whiskey) takes the nodes that name it as a parent.
 *   All taxonomy nodes — including meta-categories like Molasses and
 *   evaporated cane rums and Fresh cane juice rums — stay as rows with their
 *   descendants stepped in underneath them, so every level of nesting stays
 *   visible.
 * - Any root node not naming a covered category falls back to a trailing
 *   section of its own.
 */
function buildSections({
  rootNodes,
  coveredCategories,
}: {
  rootNodes: NodeTreeItem[];
  coveredCategories: Category[];
}): CoverSection[] {
  if (coveredCategories.length === 0) {
    return [{ items: rootNodes.map(({ treeItem }) => treeItem) }];
  }

  const sections: CoverSection[] = [];
  const matchedSlugs = new Set<string>();

  for (const cover of coveredCategories) {
    const items = rootNodes
      .filter(({ node }) => node.parents?.includes(cover.name))
      .map(({ treeItem }) => {
        matchedSlugs.add(treeItem.category.slug);
        return treeItem;
      });

    if (items.length > 0) sections.push({ coverSlug: cover.slug, items });
  }

  const unmatched = rootNodes
    .filter(({ treeItem }) => !matchedSlugs.has(treeItem.category.slug))
    .map(({ treeItem }) => treeItem);
  if (unmatched.length > 0) sections.push({ items: unmatched });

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
  const external = directChildren
    .filter((child) => !taxonomySlugs.has(child.slug) && !ancestors.has(child.slug))
    .toSorted((a, b) => a.name.localeCompare(b.name));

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

/** Populate bottle counts across nested external tree items in place. */
function applyBottleCounts(items: TaxonomyTreeItem[], counts: Map<string, number>) {
  for (const item of items) {
    item.bottleCount = counts.get(item.category.slug) ?? 0;
    applyBottleCounts(item.children, counts);
  }
}

/**
 * A taxonomy's whole hierarchy as the tree renders it, one section per covered
 * category: every node a box with the bottles it classifies, hanging under
 * every taxonomy node its parents name (a node naming two nodes appears under
 * both), in the order declared by taxonomy.nodes. Nodes whose parents name no
 * node of the taxonomy — a cover — are the roots. Any subcategory outside the
 * taxonomy's own node list trails the node's own children in alphabetical
 * order.
 */
async function buildTaxonomySections(taxonomy: Taxonomy): Promise<CoverSection[]> {
  const [nodeCategories, nodeCounts, coveredCategories] = await Promise.all([
    Promise.all(
      taxonomy.nodes.map(async (node) => ({
        node,
        category: await getCategory(node.slug),
      })),
    ),
    getTaxonomyNodeCounts(taxonomy),
    getCoveredCategories(taxonomy),
  ]);

  const taxonomySlugs = new Set(taxonomy.nodes.map((node) => node.slug));
  const builtNodes = await Promise.all(
    nodeCategories.map(async ({ node, category }) => {
      const external = await collectExternalChildren(
        category,
        taxonomySlugs,
        new Set([category.slug]),
      );
      const entry: NodeTreeItem = {
        node,
        treeItem: {
          category,
          bottleCount: nodeCounts.get(node.slug) ?? 0,
          children: [],
        },
      };
      return {
        entry,
        externalItems: external.items,
        discovered: external.discovered,
      };
    }),
  );

  const nodes = builtNodes.map(({ entry }) => entry);
  const categoriesToCount = [
    ...new Map(
      builtNodes
        .flatMap(({ discovered }) => discovered)
        .map((category) => [category.slug, category] as const),
    ).values(),
  ];
  const extraCounts =
    categoriesToCount.length > 0
      ? await getCategoryBottleCounts(categoriesToCount)
      : new Map<string, number>();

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
  for (const { entry, externalItems } of builtNodes) {
    entry.treeItem.children.push(...externalItems);
  }

  applyBottleCounts(
    builtNodes.flatMap(({ externalItems }) => externalItems),
    extraCounts,
  );

  return buildSections({ rootNodes, coveredCategories });
}

/**
 * The taxonomies that cover a category (Rum's Smuggler's Cove and Minimalist
 * Tiki, Tequila's Agave), each as the cover page draws it: the taxonomy's
 * caption, its classes under this cover and the sources it cites. Ordered by
 * name, alphabetical: the page opens on the first guide, so its tabs lead in
 * a settled order rather than reshuffling as a classification gains nodes.
 * Empty for a category no taxonomy covers — the page then draws no tree at
 * all.
 */
export async function getCategoryTaxonomyGuides(
  category: Category,
): Promise<CategoryTaxonomyGuide[]> {
  const covering = (await getTaxonomies())
    .filter((taxonomy) => taxonomy.covers?.includes(category.name))
    .toSorted((a, b) => a.name.localeCompare(b.name));

  return Promise.all(
    covering.map(async (taxonomy) => {
      const sections = await buildTaxonomySections(taxonomy);
      // The tree splits by cover: this page takes the rows its own cover
      // roots, and a taxonomy whose roots name no cover at all still lists
      // them here rather than nowhere.
      const own = sections.filter((section) => section.coverSlug === category.slug);
      const kept =
        own.length > 0 ? own : sections.filter((section) => !section.coverSlug);

      return {
        taxonomy: { name: taxonomy.name, slug: taxonomy.slug },
        caption: taxonomy.description,
        items: kept.flatMap((section) => section.items),
        refs: taxonomy.refs,
      };
    }),
  );
}
