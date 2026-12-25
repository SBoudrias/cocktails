import type { Category, TaxonomyRef } from '@cocktails/data';
import {
  getCategoryTaxonomies,
  getDirectChildCategories,
  getMappedCategories,
  getSiblingGroups,
} from '@cocktails/data/categories';
import { getCategoryBottleCounts } from '@cocktails/data/ingredients';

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

/** How many siblings of one parent still show as chips inside the card; a
 * broader family gets a quiet link to the parent instead. */
export const SIBLING_CHIP_LIMIT = 4;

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
  /** The direct subcategories, most populated first, with their counts. */
  children: CategoryWithCount[];
  /** Siblings under each parent whose children substitute for each other. */
  siblingGroups: { parent: Category; siblings: CategoryWithCount[] }[];
  /** Every sibling once, alphabetical, with its bottle count when chipped. */
  siblings: CategoryWithCount[];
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
  const [childCategories, rawSiblingGroups, taxonomies, mappings] = await Promise.all([
    getDirectChildCategories(category),
    getSiblingGroups(category),
    getCategoryTaxonomies(category),
    getMappedCategories(category),
  ]);

  const chains = ancestorChains(category);
  const rawSiblings = [
    ...new Map(
      rawSiblingGroups
        .flatMap(({ siblings: groupSiblings }) => groupSiblings)
        .map((sibling) => [sibling.slug, sibling] as const),
    ).values(),
  ].toSorted((a, b) => a.name.localeCompare(b.name));

  if (
    chains.length === 0 &&
    childCategories.length === 0 &&
    rawSiblings.length === 0 &&
    taxonomies.length === 0 &&
    mappings.length === 0
  ) {
    return undefined;
  }

  // Only fetch bottle counts for categories that actually display a count:
  // direct subcategories and siblings rendered as inline chips.
  const chipSiblings = rawSiblingGroups
    .filter(({ siblings: groupSiblings }) => groupSiblings.length <= SIBLING_CHIP_LIMIT)
    .flatMap(({ siblings: groupSiblings }) => groupSiblings);
  const categoriesToCount = [
    ...new Map(
      [...childCategories, ...chipSiblings].map((item) => [item.slug, item] as const),
    ).values(),
  ];
  const counts =
    categoriesToCount.length > 0
      ? await getCategoryBottleCounts(categoriesToCount)
      : new Map<string, number>();

  const withCount = (item: Category): CategoryWithCount => ({
    category: item,
    bottleCount: counts.get(item.slug) ?? 0,
  });

  const children = childCategories
    // The most populated subcategories lead; ties go by name.
    .toSorted(
      (a, b) =>
        (counts.get(b.slug) ?? 0) - (counts.get(a.slug) ?? 0) ||
        a.name.localeCompare(b.name),
    )
    .map(withCount);

  const siblingGroups = rawSiblingGroups.map(({ parent, siblings: groupSiblings }) => ({
    parent,
    siblings: groupSiblings.map(withCount),
  }));
  const siblings = rawSiblings.map(withCount);

  return {
    category,
    bottleCount,
    chains,
    children,
    siblingGroups,
    siblings,
    taxonomies,
    mappings,
  };
}
