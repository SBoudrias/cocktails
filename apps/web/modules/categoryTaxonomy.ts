import type { Category } from '@cocktails/data';
import { getTaxonomies, getTaxonomyNodes } from '@cocktails/data/taxonomies';

/**
 * The taxonomies classifying a category: those defining the closest taxonomy
 * node on the category's own chains of parents — the category itself when a
 * taxonomy node defines it, its closest node ancestor otherwise (a bottle
 * files the shelf, e.g. Blended aged rum (Jamaica), while the shelf hangs
 * under a node, e.g. Smuggler's Cove's Blended aged rum). The walk stops at
 * the first node of each chain: the broader nodes above it classify
 * everything it does, so they add nothing. Empty when no taxonomy classifies
 * the category.
 */
export async function getClassifyingTaxonomies(
  category: Category,
): Promise<{ name: string; slug: string }[]> {
  const [taxonomyNodes, taxonomies] = await Promise.all([
    getTaxonomyNodes(),
    getTaxonomies(),
  ]);

  const found = new Map<string, { name: string; slug: string }>();

  const walk = (current: Category, visited: Set<string>) => {
    if (visited.has(current.slug)) return;
    visited.add(current.slug);

    const node = taxonomyNodes.get(current.slug);
    if (node !== undefined) {
      const taxonomy = taxonomies.find(({ slug }) => slug === node.taxonomySlug);
      if (taxonomy !== undefined) {
        found.set(taxonomy.slug, { name: taxonomy.name, slug: taxonomy.slug });
      }
      return;
    }

    for (const parent of current.parents) walk(parent, visited);
  };
  walk(category, new Set());

  return [...found.values()];
}

/**
 * A chips group as pages hand it to CategoryChips: the categories chipped in
 * order, each linking to its category page, and the taxonomy classifying
 * them — its chip closes the group, so the reader sees whose class the
 * categories are.
 */
export type CategoryChipGroup = {
  /** Accessible name of the group. */
  label: string;
  categories: Category[];
  taxonomy?: { name: string; slug: string };
};

/**
 * A bottle's category chips, one group per taxonomy classifying any of its
 * categories — in the order the taxonomy's first category appears — with the
 * categories no taxonomy classifies gathered in their own trailing group.
 */
export async function getBottleCategoryGroups(
  categories: Category[],
): Promise<CategoryChipGroup[]> {
  const classified = await Promise.all(
    categories.map(async (category) => ({
      category,
      taxonomies: await getClassifyingTaxonomies(category),
    })),
  );

  const byTaxonomy = new Map<
    string,
    { taxonomy: { name: string; slug: string }; categories: Category[] }
  >();
  const loose: Category[] = [];

  for (const { category, taxonomies } of classified) {
    if (taxonomies.length === 0) {
      loose.push(category);
      continue;
    }

    for (const taxonomy of taxonomies) {
      const group = byTaxonomy.get(taxonomy.slug) ?? { taxonomy, categories: [] };
      group.categories.push(category);
      byTaxonomy.set(taxonomy.slug, group);
    }
  }

  return [
    ...[...byTaxonomy.values()].map(({ taxonomy, categories: groupCategories }) => ({
      label: `Categories from ${taxonomy.name}`,
      categories: groupCategories,
      taxonomy,
    })),
    ...(loose.length > 0 ? [{ label: 'Categories', categories: loose }] : []),
  ];
}
