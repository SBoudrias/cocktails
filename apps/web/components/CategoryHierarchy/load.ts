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
export type CategoryHierarchyData = {
  category: Category;
  /** Bottles the category classifies, its child categories included. */
  bottleCount: number;
  /** The ancestor trails above the category, one per parent path. */
  chains: Category[][];
  /** The direct subcategories, most populated first, with their counts.
   * Left empty on taxonomy-cover categories, which list their covering
   * taxonomy systems instead of merging every system's classes together. */
  children: CategoryWithCount[];
  /** Taxonomies that cover this top-level spirit (e.g. Smuggler's Cove &
   * Minimalist Tiki on Rum, Agave on Tequila/Mezcal). When non-empty, the
   * card lists these taxonomy systems under the active category instead of
   * flattening all their child classes into one list. */
  coveringTaxonomies: TaxonomyRef[];
  /** Sibling counts per parent whose children substitute for each other. */
  siblingGroups: { parent: Category; siblingCount: number }[];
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
  const [allTaxonomies, rawSiblingGroups, taxonomies, mappings] = await Promise.all([
    getTaxonomies(),
    getSiblingGroups(category),
    getCategoryTaxonomies(category),
    getMappedCategories(category),
  ]);

  const coveringTaxonomies: TaxonomyRef[] = allTaxonomies
    .filter((taxonomy) => taxonomy.covers?.includes(category.name))
    .map(({ name, slug }) => ({ name, slug }))
    .toSorted((a, b) => a.name.localeCompare(b.name));

  // A cover category (like Rum, Tequila, Gin, Whiskey) lists the taxonomy
  // systems applied to it instead of merging every system's children together.
  const childCategories =
    coveringTaxonomies.length > 0 ? [] : await getDirectChildCategories(category);

  const chains = ancestorChains(category);
  const siblingGroups = rawSiblingGroups.map(({ parent, siblings }) => ({
    parent,
    siblingCount: siblings.length,
  }));

  if (
    chains.length === 0 &&
    childCategories.length === 0 &&
    coveringTaxonomies.length === 0 &&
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
    coveringTaxonomies,
    siblingGroups,
    taxonomies,
    mappings,
  };
}
