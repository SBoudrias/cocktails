import fs from 'node:fs/promises';
import path from 'node:path';
import slugify from '@sindresorhus/slugify';
import type { Category } from '../types/Category.ts';
import type { Ref } from '../types/Ref.ts';
import { CATEGORY_ROOT } from './constants';
import { readJSONFile } from './fs';
import memo from './memo';
import { getTaxonomyNodes } from './taxonomies';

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
