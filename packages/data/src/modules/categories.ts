import fs from 'node:fs/promises';
import path from 'node:path';
import slugify from '@sindresorhus/slugify';
import type { Category } from '../types/Category.ts';
import type { Ref } from '../types/Ref.ts';
import type { Taxonomy, TaxonomyRef } from '../types/Taxonomy.ts';
import { CATEGORY_ROOT } from './constants';
import { readJSONFile } from './fs';
import memo from './memo';
import { getTaxonomies, getTaxonomyNodes } from './taxonomies';

/** A category as written: a loose category file, or a node of a taxonomy file. */
interface CategoryFile {
  name: string;
  categoryType?: Category['categoryType'];
  description?: string;
  substitutable?: boolean;
  refs?: Ref[];
  parents?: string[];
}

/**
 * A category, from its loose file or from the taxonomy file whose node
 * defines it: a taxonomy's categories live in the taxonomy file, the others in
 * `data/categories/`.
 */
export const getCategory = memo(async (category: string): Promise<Category> => {
  const filepath = path.join(CATEGORY_ROOT, `${category}.json`);
  const data =
    (await readJSONFile<CategoryFile>(filepath)) ??
    (await getTaxonomyNodes()).get(category);

  if (!data) throw new Error(`Category not found: ${filepath}`);

  return {
    ...data,
    refs: data.refs ?? [],
    parents: await Promise.all(
      (data.parents ?? []).map((name) => getCategory(slugify(name))),
    ),
    slug: category,
    type: 'category',
  };
});

export const getAllCategories = memo(async (): Promise<Category[]> => {
  const files = await fs.readdir(CATEGORY_ROOT);
  const slugs = new Set([
    ...files.map((file) => path.basename(file, '.json')),
    ...(await getTaxonomyNodes()).keys(),
  ]);
  return Promise.all([...slugs].map((slug) => getCategory(slug)));
});

export const getCategoriesPerParent = memo(
  async (): Promise<Record<string, Category[]>> => {
    const categoriesMap: Record<string, Category[]> = {};

    for (const category of await getAllCategories()) {
      category.parents.forEach(({ slug }) => {
        if (Array.isArray(categoriesMap[slug])) {
          categoriesMap[slug].push(category);
        } else {
          categoriesMap[slug] = [category];
        }
      });
    }

    return categoriesMap;
  },
);

export const getChildCategories = memo(
  async (parent: Category): Promise<Category[]> => {
    const categoriesPerParent = await getCategoriesPerParent();
    const visited = new Set([parent.slug]);
    const subcategories: Category[] = [];

    const collectSubcategories = (parentSlug: string) => {
      for (const category of categoriesPerParent[parentSlug] ?? []) {
        if (visited.has(category.slug)) continue;

        visited.add(category.slug);
        subcategories.push(category);
        collectSubcategories(category.slug);
      }
    };

    collectSubcategories(parent.slug);

    return subcategories.toSorted((a, b) => a.name.localeCompare(b.name));
  },
  (category) => category.slug,
);

/**
 * The categories whose parents name this category: one level down, never its
 * grandchildren, alphabetical. What a category page lists as its direct
 * subcategories.
 */
export const getDirectChildCategories = memo(
  async (category: Category): Promise<Category[]> => {
    const categoriesByParent = await getCategoriesPerParent();
    return (categoriesByParent[category.slug] ?? []).toSorted((a, b) =>
      a.name.localeCompare(b.name),
    );
  },
  (category) => category.slug,
);

/**
 * The siblings a parent's count covers: when a taxonomy covering the parent
 * (a top-level spirit — Rum, Gin…) classifies the category, only the siblings
 * that taxonomy lists — the box links to the cover page, whose tree draws
 * that taxonomy — and every sibling otherwise.
 */
function countedSiblings(
  parent: Category,
  siblings: Category[],
  taxonomies: Taxonomy[],
  categoryTaxonomies: TaxonomyRef[],
): Category[] {
  const taxonomy = taxonomies.find(
    (candidate) =>
      candidate.covers?.includes(parent.name) &&
      categoryTaxonomies.some(({ slug }) => slug === candidate.slug),
  );
  if (!taxonomy) return siblings;

  const nodeSlugs = new Set(taxonomy.nodes.map(({ slug }) => slug));
  return siblings.filter(({ slug }) => nodeSlugs.has(slug));
}

/**
 * A category's siblings, grouped by the parent they share and counted the way
 * the category page shows them: for each parent whose children substitute for
 * one another (a `substitutable: false` parent's children are flavor or
 * appellation islands and stay out), how many of the parent's other children
 * count as siblings. A category naming two parents has a group per parent; a
 * parent whose group counts no sibling is left out.
 */
export const getSiblingGroups = memo(
  async (category: Category): Promise<{ parent: Category; siblingCount: number }[]> => {
    const [categoriesByParent, taxonomies, categoryTaxonomies] = await Promise.all([
      getCategoriesPerParent(),
      getTaxonomies(),
      getCategoryTaxonomies(category),
    ]);

    return category.parents
      .filter(({ substitutable }) => substitutable !== false)
      .map((parent) => ({
        parent,
        siblings: countedSiblings(
          parent,
          (categoriesByParent[parent.slug] ?? []).filter(
            ({ slug }) => slug !== category.slug,
          ),
          taxonomies,
          categoryTaxonomies,
        ),
      }))
      .filter(({ siblings }) => siblings.length > 0)
      .map(({ parent, siblings }) => ({ parent, siblingCount: siblings.length }));
  },
  (category) => category.slug,
);

/**
 * The substitution-friendly neighbors of a category in the category tree:
 * its direct parents and its siblings (the other children of those parents),
 * e.g. for a Jamaican aged rum category, the other aged-rum categories.
 * The category itself is never included.
 *
 * Siblings under a non-substituting parent stay out: when a category is
 * declared `"substitutable": false`, its children are flavor or appellation
 * islands (e.g. the flavored vodkas under Vodka) that cannot stand in for
 * one another. The parent itself is still a neighbor — a plain version of
 * the base spirit is a loose substitute for a flavored one.
 */
export const getRelatedCategories = memo(
  async (category: Category): Promise<Category[]> => {
    const categoriesByParent = await getCategoriesPerParent();

    const substitutableParents = category.parents.filter(
      ({ substitutable }) => substitutable !== false,
    );

    const relatedCategories = [
      ...category.parents,
      ...substitutableParents.flatMap(({ slug }) => categoriesByParent[slug] ?? []),
    ].filter(({ slug }) => slug !== category.slug);

    const seen = new Set<string>();

    return relatedCategories
      .filter(({ slug }) => {
        const isDuplicate = seen.has(slug);
        seen.add(slug);
        return !isDuplicate;
      })
      .toSorted((a, b) => a.name.localeCompare(b.name));
  },
  (category) => category.slug,
);

/**
 * The taxonomy whose node defines a category: a taxonomy node's category page
 * names its taxonomy and links to it. Undefined for a loose category file.
 */
export const getCategoryTaxonomy = memo(
  async (category: Category): Promise<TaxonomyRef | undefined> => {
    const node = (await getTaxonomyNodes()).get(category.slug);
    if (!node) return undefined;

    const taxonomy = (await getTaxonomies()).find(
      ({ slug }) => slug === node.taxonomySlug,
    );
    return taxonomy && { name: taxonomy.name, slug: taxonomy.slug };
  },
  (category) => category.slug,
);

type CategoryMapping = {
  /** The other taxonomy this mapping names nodes in. */
  taxonomy: TaxonomyRef;
  /** The nodes of that taxonomy naming the same spirit, as categories. */
  categories: Category[];
};

/**
 * What the other taxonomies call a category: the nodes its taxonomy file's
 * `mapsTo` entry names in each other taxonomy, resolved as categories. A
 * loose category belongs to no taxonomy, so it maps into none of them. An
 * empty list leaves that taxonomy out.
 */
export const getMappedCategories = memo(
  async (category: Category): Promise<CategoryMapping[]> => {
    const taxonomies = await getTaxonomies();
    const node = (await getTaxonomyNodes()).get(category.slug);
    const ownTaxonomy = node
      ? taxonomies.find(({ slug }) => slug === node.taxonomySlug)
      : undefined;

    const mappings: CategoryMapping[] = [];
    for (const target of taxonomies) {
      if (target.slug === ownTaxonomy?.slug) continue;

      const mappedNames = ownTaxonomy?.mapsTo?.[target.name]?.[category.name] ?? [];
      if (mappedNames.length === 0) continue;

      mappings.push({
        taxonomy: { name: target.name, slug: target.slug },
        categories: await Promise.all(
          mappedNames.map((name) => getCategory(slugify(name))),
        ),
      });
    }

    return mappings;
  },
  (category) => category.slug,
);

/**
 * The taxonomy nodes that classify a category: the closest taxonomy node on
 * the category's own chain of parents — the category itself when a taxonomy
 * node defines it (e.g. Blended aged rum (Jamaica) → Blended aged rum, while
 * the meta-category above it stays out). A category listing several parents
 * can fall under one node per parent. Empty when no taxonomy classifies the
 * category.
 */
export const getClassifyingTaxonomyNodes = memo(
  async (category: Category): Promise<Category[]> => {
    const taxonomyNodes = await getTaxonomyNodes();
    const found = new Map<string, Category>();

    // The walk stops at the first taxonomy node of each chain: the broader
    // nodes above it classify everything it does, so they add nothing.
    const visited = new Set<string>();
    const walk = (current: Category): void => {
      if (visited.has(current.slug)) return;
      visited.add(current.slug);

      if (taxonomyNodes.has(current.slug)) {
        found.set(current.slug, current);
        return;
      }

      for (const parent of current.parents) {
        walk(parent);
      }
    };

    walk(category);

    return [...found.values()];
  },
  (category) => category.slug,
);

/**
 * The top-level categories a taxonomy covers, resolved (e.g. Rum): the
 * categories whose members the taxonomy classifies, and the root of its own
 * hierarchy.
 */
export const getCoveredCategories = memo(
  async (taxonomy: Taxonomy): Promise<Category[]> =>
    Promise.all((taxonomy.covers ?? []).map((cover) => getCategory(slugify(cover)))),
  (taxonomy) => taxonomy.slug,
);

/**
 * The taxonomies a category belongs to: the taxonomy whose node defines it or
 * classifies it (for a node, the node is its own classifier), and every
 * taxonomy covering the category itself (a root like Rum). One entry per
 * taxonomy, alphabetical by slug.
 */
export const getCategoryTaxonomies = memo(
  async (category: Category): Promise<TaxonomyRef[]> => {
    const refs = new Map<string, TaxonomyRef>();

    for (const node of await getClassifyingTaxonomyNodes(category)) {
      const classifying = await getCategoryTaxonomy(node);
      if (classifying) refs.set(classifying.slug, classifying);
    }

    for (const taxonomy of await getTaxonomies()) {
      if (taxonomy.covers?.includes(category.name)) {
        refs.set(taxonomy.slug, { name: taxonomy.name, slug: taxonomy.slug });
      }
    }

    return [...refs.values()].toSorted((a, b) => a.slug.localeCompare(b.slug));
  },
  (category) => category.slug,
);
