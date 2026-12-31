import type { Category } from '@cocktails/data';
import {
  getCategoryTaxonomies,
  getCoveredCategories,
  getDirectChildCategories,
  getMappedCategories,
  getSiblingGroups,
} from '@cocktails/data/categories';
import { getCategoryBottleCounts } from '@cocktails/data/ingredients';
import { getTaxonomies, getTaxonomyNodeOrder } from '@cocktails/data/taxonomies';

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

/** A category the card draws as a row, with the taxonomies classifying it:
 * the reader's preferred taxonomy marks its rows in gold. */
export type HierarchyCategory = {
  category: Category;
  /** Slugs of the taxonomies classifying the category (getCategoryTaxonomies). */
  taxonomySlugs: string[];
};

/** A category paired with the number of bottles it classifies. */
export type CategoryWithCount = HierarchyCategory & {
  bottleCount: number;
};

/** Everything the hierarchy card draws. */
export type CategoryHierarchyData = {
  category: Category;
  /** The taxonomies classifying the category itself. */
  taxonomySlugs: string[];
  /** Bottles the category classifies, its child categories included. */
  bottleCount: number;
  /** The ancestor trails above the category, one per parent path. */
  chains: HierarchyCategory[][];
  /** The direct subcategories, in taxonomy node order (alpha fallback), with their counts. */
  children: CategoryWithCount[];
  /** Sibling counts per parent whose children substitute for each other. */
  siblingGroups: Awaited<ReturnType<typeof getSiblingGroups>>;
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

  const [childCategories, siblingGroups, taxonomies, mappings] = await Promise.all([
    getDirectChildCategories(category),
    getSiblingGroups(category),
    getCategoryTaxonomies(category),
    getMappedCategories(category),
  ]);

  const chains = ancestorChains(category);
  const ancestors = new Set(chains.flat().map(({ slug }) => slug));
  if (
    chains.length === 0 &&
    childCategories.length === 0 &&
    siblingGroups.length === 0 &&
    taxonomies.length === 0 &&
    mappings.length === 0
  ) {
    return undefined;
  }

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

  const counts =
    childCategories.length > 0
      ? await getCategoryBottleCounts(childCategories)
      : new Map<string, number>();

  // Taxonomy JSON's author-declared node order for the children that belong to
  // a taxonomy; loose subcategories fall back to alphabetical order after any
  // taxonomy nodes.
  const nodeOrder =
    childCategories.length > 1 ? await getTaxonomyNodeOrder() : new Map<string, number>();

  // Every row the card draws carries the taxonomies classifying its category:
  // the reader's preferred taxonomy marks its rows in gold, the current
  // category included.
  const taxonomySlugsOf = new Map<string, string[]>([
    [category.slug, taxonomies.map(({ slug }) => slug)],
  ]);
  await Promise.all(
    [...chains.flat(), ...childCategories].map(async (row) => {
      if (taxonomySlugsOf.has(row.slug)) return;
      const refs = await getCategoryTaxonomies(row);
      taxonomySlugsOf.set(
        row.slug,
        refs.map(({ slug }) => slug),
      );
    }),
  );
  const taxonomySlugs = (slug: string) => taxonomySlugsOf.get(slug) ?? [];

  const children = childCategories
    .toSorted((a, b) => {
      const orderA = nodeOrder.get(a.slug) ?? Number.POSITIVE_INFINITY;
      const orderB = nodeOrder.get(b.slug) ?? Number.POSITIVE_INFINITY;
      return orderA === orderB ? a.name.localeCompare(b.name) : orderA - orderB;
    })
    .map((child) => ({
      category: child,
      bottleCount: counts.get(child.slug) ?? 0,
      taxonomySlugs: taxonomySlugs(child.slug),
    }));

  return {
    category,
    taxonomySlugs: taxonomySlugs(category.slug),
    bottleCount,
    chains: chains.map((chain) =>
      chain.map((row) => ({ category: row, taxonomySlugs: taxonomySlugs(row.slug) })),
    ),
    children,
    siblingGroups,
    taxonomies: taxonomyLinks,
    mappings,
  };
}
