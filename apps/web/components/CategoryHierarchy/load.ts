import type { Category } from '@cocktails/data';
import {
  getCategoryTaxonomies,
  getCoveredCategories,
  getDirectChildCategories,
  getMappedCategories,
  getSiblingGroups,
} from '@cocktails/data/categories';
import { getCategoryBottleCounts } from '@cocktails/data/ingredients';
import { getTaxonomies } from '@cocktails/data/taxonomies';

/**
 * A category's ancestor paths: the chain from a root down to each parent, so
 * a category naming two parents trails both. A cycle in the data is clipped
 * instead of looping forever.
 */
function ancestorChains(category: Category): Category[][] {
  const chainsTo = (node: Category, path: Set<string>): Category[][] => {
    const parents = node.parents.filter((parent) => !path.has(parent.slug));
    if (parents.length === 0) return [[node]];

    const branch = new Set(path).add(node.slug);
    return parents.flatMap((parent) =>
      chainsTo(parent, branch).map((chain) => [...chain, node]),
    );
  };

  return category.parents.flatMap((parent) => chainsTo(parent, new Set([category.slug])));
}

/** A category paired with the number of bottles it classifies. */
export type CategoryWithCount = {
  category: Category;
  bottleCount: number;
};

/** Everything the hierarchy card draws. */
export type CategoryHierarchyData = {
  category: Category;
  /** Bottles the category classifies, its child categories included. */
  bottleCount: number;
  /** The ancestor trails above the category, one per parent path. */
  chains: Category[][];
  /** The direct subcategories, in taxonomy node order (alpha fallback), with their counts. */
  children: CategoryWithCount[];
  /** Sibling counts per parent whose children substitute for each other. */
  siblingGroups: { parent: Category; siblingCount: number }[];
  /** The taxonomies the category belongs to, each linking to its own guide
   * on its cover's page, where the taxonomy's tree is drawn. */
  taxonomies: { slug: string; name: string; cover: Category }[];
  mappings: Awaited<ReturnType<typeof getMappedCategories>>;
};

/**
 * What the hierarchy card needs, loaded by the page: a category's lineage in
 * the category tree, the taxonomies it belongs to and what the other
 * taxonomies call it. Undefined when the category sits alone — no parents, no
 * children, no siblings, no taxonomy and no mapping — the page then draws no
 * card at all; and undefined on a cover category (Rum, Tequila, Mezcal, Gin,
 * Whiskey…), whose page draws the taxonomies covering it, tree and all, in
 * place of the card.
 */
export async function getCategoryHierarchy(
  category: Category,
  bottleCount: number,
): Promise<CategoryHierarchyData | undefined> {
  const allTaxonomies = await getTaxonomies();

  if (allTaxonomies.some((taxonomy) => taxonomy.covers?.includes(category.name))) {
    return undefined;
  }

  const [childCategories, rawSiblingGroups, taxonomies, mappings] = await Promise.all([
    getDirectChildCategories(category),
    getSiblingGroups(category),
    getCategoryTaxonomies(category),
    getMappedCategories(category),
  ]);

  const chains = ancestorChains(category);
  const ancestors = new Set(chains.flat().map(({ slug }) => slug));
  const taxonomyLinks = await Promise.all(
    taxonomies.map(async (taxonomy) => {
      const found = allTaxonomies.find((candidate) => candidate.slug === taxonomy.slug);
      const covers = found ? await getCoveredCategories(found) : [];
      return {
        ...taxonomy,
        // The covered category the taxonomy files this one under: the page
        // whose tree lists it. A taxonomy of one spirit has a single cover.
        cover: covers.find((cover) => ancestors.has(cover.slug)) ?? covers[0] ?? category,
      };
    }),
  );
  const siblingGroups = rawSiblingGroups.flatMap(({ parent, siblings }) => {
    // A category one level deep in the hierarchy has the top-level spirit
    // (Rum, Gin…) as its parent, whose page draws the taxonomy's tree: the
    // box links there and counts the siblings that taxonomy lists, not the
    // loose categories beside them. A cover can hold several taxonomies, so
    // pick the one that classifies this category.
    const taxonomy = allTaxonomies.find(
      (candidate) =>
        candidate.covers?.includes(parent.name) &&
        taxonomies.some(({ slug }) => slug === candidate.slug),
    );
    if (!taxonomy) return [{ parent, siblingCount: siblings.length }];

    const nodeSlugs = new Set(taxonomy.nodes.map(({ slug }) => slug));
    const taxonomySiblings = siblings.filter(({ slug }) => nodeSlugs.has(slug));
    return taxonomySiblings.length === 0
      ? []
      : [{ parent, siblingCount: taxonomySiblings.length }];
  });

  if (
    chains.length === 0 &&
    childCategories.length === 0 &&
    siblingGroups.length === 0 &&
    taxonomies.length === 0 &&
    mappings.length === 0
  ) {
    return undefined;
  }

  const counts =
    childCategories.length > 0
      ? await getCategoryBottleCounts(childCategories)
      : new Map<string, number>();

  // Preserve the taxonomy JSON's author-declared node order for children that
  // belong to a taxonomy; loose subcategories fall back to alphabetical order
  // after any taxonomy nodes.
  const nodeOrder = new Map<string, number>();
  if (childCategories.length > 1) {
    let order = 0;
    for (const taxonomy of allTaxonomies) {
      for (const node of taxonomy.nodes) {
        if (!nodeOrder.has(node.slug)) nodeOrder.set(node.slug, order++);
      }
    }
  }

  const children = childCategories
    .toSorted((a, b) => {
      const orderA = nodeOrder.get(a.slug) ?? Number.POSITIVE_INFINITY;
      const orderB = nodeOrder.get(b.slug) ?? Number.POSITIVE_INFINITY;
      return orderA === orderB ? a.name.localeCompare(b.name) : orderA - orderB;
    })
    .map((child) => ({ category: child, bottleCount: counts.get(child.slug) ?? 0 }));

  return {
    category,
    bottleCount,
    chains,
    children,
    siblingGroups,
    taxonomies: taxonomyLinks,
    mappings,
  };
}
