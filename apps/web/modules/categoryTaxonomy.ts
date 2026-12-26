import type { Category, TaxonomyRef } from '@cocktails/data';
import {
  getCategoryTaxonomy,
  getClassifyingTaxonomyNodes,
} from '@cocktails/data/categories';

/**
 * A chips group as pages hand it to CategoryChips: the categories chipped in
 * order, each linking to its category page, and the taxonomies chipped beside
 * them — on a bottle page, the taxonomy classifying the group's categories
 * closes it, so the reader sees whose class they are.
 */
export type CategoryChipGroup = {
  /** Accessible name of the group. */
  label: string;
  /** The categories chipped, in page order. */
  categories?: Category[];
  /** A quiet chip stating a fact about the group, e.g. "21 categories". */
  countLabel?: string;
  /** Words before the taxonomy chips, e.g. "Maps to". */
  caption?: string;
  /** Taxonomies chipped as links to their pages. */
  taxonomies?: TaxonomyRef[];
};

/**
 * A bottle's category chips, one group per taxonomy classifying any of its
 * categories — in the order the taxonomy's first category appears — with the
 * categories no taxonomy classifies gathered in their own trailing group.
 *
 * A bottle files the shelf (Blended aged rum (Jamaica)) rather than the
 * taxonomy node above it (Smuggler's Cove's Blended aged rum), so a category
 * is classified by the closest taxonomy node on its chain of parents — the
 * walk the data layer keeps in `getClassifyingTaxonomyNodes`.
 */
export async function getBottleCategoryGroups(
  categories: Category[],
): Promise<CategoryChipGroup[]> {
  const classified = await Promise.all(
    categories.map(async (category) => {
      const nodes = await getClassifyingTaxonomyNodes(category);
      const resolved = await Promise.all(nodes.map((node) => getCategoryTaxonomy(node)));

      // Two chains of the category's parents can end at two nodes of the same
      // taxonomy: that taxonomy classifies the category once, not once per
      // node (a duplicate would chip the category twice).
      const taxonomies = new Map<string, TaxonomyRef>();
      for (const taxonomy of resolved) {
        if (taxonomy !== undefined) taxonomies.set(taxonomy.slug, taxonomy);
      }

      return { category, taxonomies: [...taxonomies.values()] };
    }),
  );

  const byTaxonomy = new Map<string, { taxonomy: TaxonomyRef; categories: Category[] }>();
  const loose: Category[] = [];

  for (const { category, taxonomies } of classified) {
    if (taxonomies.length === 0) {
      loose.push(category);
      continue;
    }

    for (const taxonomy of taxonomies) {
      const group = byTaxonomy.get(taxonomy.slug);
      if (group === undefined) {
        byTaxonomy.set(taxonomy.slug, { taxonomy, categories: [category] });
      } else {
        group.categories.push(category);
      }
    }
  }

  const groups: CategoryChipGroup[] = Array.from(
    byTaxonomy.values(),
    ({ taxonomy, categories: groupCategories }) => ({
      label: `Categories from ${taxonomy.name}`,
      categories: groupCategories,
      taxonomies: [taxonomy],
    }),
  );
  if (loose.length > 0) groups.push({ label: 'Categories', categories: loose });

  return groups;
}
