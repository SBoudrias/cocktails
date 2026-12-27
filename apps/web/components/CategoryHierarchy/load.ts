import type { Category, TaxonomyRef } from '@cocktails/data';
import {
  getCategoryTaxonomies,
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
export type CategoryHierarchyData =
  | {
      kind: 'cover';
      /** Taxonomies that cover this top-level spirit (e.g. Smuggler's Cove &
       * Minimalist Tiki on Rum, Agave on Tequila/Mezcal). */
      coveringTaxonomies: TaxonomyRef[];
    }
  | {
      kind: 'tree';
      category: Category;
      /** Bottles the category classifies, its child categories included. */
      bottleCount: number;
      /** The ancestor trails above the category, one per parent path. */
      chains: Category[][];
      /** The direct subcategories, in taxonomy node order (alpha fallback), with their counts. */
      children: CategoryWithCount[];
      /** Sibling counts per parent whose children substitute for each other. */
      siblingGroups: {
        parent: Category;
        siblingCount: number;
        /** The taxonomy whose page lists the siblings, set when the parent is
         * the top-level spirit (a taxonomy cover, not a class of its own). */
        taxonomy?: TaxonomyRef;
      }[];
      taxonomies: TaxonomyRef[];
      mappings: Awaited<ReturnType<typeof getMappedCategories>>;
    };

/**
 * What the hierarchy card needs, loaded by the page: a category's lineage in
 * the category tree, the taxonomies it belongs to and what the other
 * taxonomies call it. Undefined when the category sits alone — no parents, no
 * children, no siblings, no taxonomy and no mapping — the page then draws no
 * card at all.
 */
export async function getCategoryHierarchy(
  category: Category,
  bottleCount: number,
): Promise<CategoryHierarchyData | undefined> {
  const allTaxonomies = await getTaxonomies();
  const coveringTaxonomies: TaxonomyRef[] = allTaxonomies
    .filter((taxonomy) => taxonomy.covers?.includes(category.name))
    .map(({ name, slug }) => ({ name, slug }))
    .toSorted((a, b) => a.name.localeCompare(b.name));

  // A top-level spirit covered by one or more taxonomies (Rum, Tequila,
  // Mezcal, Gin, Whiskey) renders as a simple "Taxonomy systems" list rather
  // than a hierarchy tree, so skip the child/sibling/mapping queries.
  if (coveringTaxonomies.length > 0) {
    return {
      kind: 'cover',
      coveringTaxonomies,
    };
  }

  const [childCategories, rawSiblingGroups, taxonomies, mappings] = await Promise.all([
    getDirectChildCategories(category),
    getSiblingGroups(category),
    getCategoryTaxonomies(category),
    getMappedCategories(category),
  ]);

  const chains = ancestorChains(category);
  const siblingGroups = rawSiblingGroups.flatMap(({ parent, siblings }) => {
    // A category one level deep in the hierarchy has the top-level spirit
    // (Rum, Gin…) as its parent: that page is the "Taxonomy systems" cover
    // card, so the box points at the taxonomy page instead. A cover can hold
    // several taxonomies, so pick the one that classifies this category and
    // count the siblings it lists there.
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
      : [{ parent, siblingCount: taxonomySiblings.length, taxonomy }];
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
    kind: 'tree',
    category,
    bottleCount,
    chains,
    children,
    siblingGroups,
    taxonomies,
    mappings,
  };
}
