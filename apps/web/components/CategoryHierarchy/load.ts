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

/** Everything the hierarchy block draws. */
export type CategoryHierarchyData = {
  category: Category;
  /** Bottles the category classifies, its child categories included. */
  bottleCount: number;
  /** The ancestor trails above the category, one per parent path. */
  chains: Category[][];
  /** The direct subcategories, most populated first, with their counts. */
  children: { category: Category; bottleCount: number }[];
  /** Siblings under each parent whose children substitute for each other. */
  siblingGroups: { parent: Category; siblings: Category[] }[];
  /** Every sibling once, alphabetical. */
  siblings: Category[];
  taxonomies: TaxonomyRef[];
  mappings: Awaited<ReturnType<typeof getMappedCategories>>;
};

/**
 * What the hierarchy block needs, loaded by the page: a category's lineage in
 * the category tree, the taxonomies it belongs to and what the other
 * taxonomies call it. Undefined when the category sits alone — no parents, no
 * children, no siblings, no taxonomy and no mapping — the page then draws no
 * block at all.
 */
export async function getCategoryHierarchy(
  category: Category,
  bottleCount: number,
): Promise<CategoryHierarchyData | undefined> {
  const [childCategories, siblingGroups, taxonomies, mappings] = await Promise.all([
    getDirectChildCategories(category),
    getSiblingGroups(category),
    getCategoryTaxonomies(category),
    getMappedCategories(category),
  ]);

  const chains = ancestorChains(category);
  const siblings = [
    ...new Map(
      siblingGroups
        .flatMap(({ siblings: groupSiblings }) => groupSiblings)
        .map((sibling) => [sibling.slug, sibling] as const),
    ).values(),
  ].toSorted((a, b) => a.name.localeCompare(b.name));

  if (
    chains.length === 0 &&
    childCategories.length === 0 &&
    siblings.length === 0 &&
    taxonomies.length === 0 &&
    mappings.length === 0
  ) {
    return undefined;
  }

  const counts =
    childCategories.length > 0
      ? await getCategoryBottleCounts(childCategories)
      : new Map<string, number>();
  const children = childCategories
    // The most populated subcategories lead; ties go by name.
    .toSorted(
      (a, b) =>
        (counts.get(b.slug) ?? 0) - (counts.get(a.slug) ?? 0) ||
        a.name.localeCompare(b.name),
    )
    .map((child) => ({ category: child, bottleCount: counts.get(child.slug) ?? 0 }));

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
