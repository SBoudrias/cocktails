import fs from 'node:fs/promises';
import path from 'node:path';
import slugify from '@sindresorhus/slugify';
import uniqBy from 'lodash/uniqBy';
import { match } from 'ts-pattern';
import type { Category } from '../types/Category.ts';
import type {
  RecipeIngredient,
  RootIngredient,
  TaxonomySubstitutionOption,
  TaxonomySubstitutionOptions,
} from '../types/Ingredient.ts';
import type { Recipe } from '../types/Recipe.ts';
import type { Ref, WebsiteRef, YoutubeRef } from '../types/Ref.ts';
import type { Taxonomy, TaxonomyRef } from '../types/Taxonomy.ts';
import {
  getCategory,
  getChildCategories,
  getClassifyingTaxonomyNodes,
  getMappedCategories,
  getRelatedCategories,
} from './categories';
import { INGREDIENT_ROOT } from './constants';
import { readJSONFile } from './fs';
import memo from './memo';
import { getAllRecipes } from './recipes';

function toAlphaSort<I extends { name: string }>(arr: I[]) {
  return arr.toSorted((a, b) => a.name.localeCompare(b.name));
}

/**
 * Most-referenced bottle first (the common bottles lead as recommendations),
 * ties broken alphabetically so the order is stable.
 */
function byRecipeCountThenName(recipeCounts: Map<string, number>) {
  return (a: { name: string; slug: string }, b: { name: string; slug: string }) =>
    (recipeCounts.get(b.slug) ?? 0) - (recipeCounts.get(a.slug) ?? 0) ||
    a.name.localeCompare(b.name);
}

export const getIngredient = memo(
  async (type: string, slug: string): Promise<RootIngredient> => {
    const filepath = path.join(INGREDIENT_ROOT, type, `${slug}.json`);
    const data = await readJSONFile<
      Omit<RootIngredient, 'slug' | 'categories'> & {
        categories?: string[];
        refs?: Ref[];
      }
    >(filepath);

    if (!data) throw new Error(`Ingredient not found: ${filepath}`);

    const categories = await Promise.all(
      (data.categories ?? []).map((category) => getCategory(slugify(category))),
    );
    const ingredients = await Promise.all(
      (data.ingredients ?? []).map(async (ingredient) => {
        const ingredientData = await match(ingredient)
          .with({ type: 'category' }, ({ name }) => getCategory(slugify(name)))
          .otherwise(({ type, name }) => getIngredient(type, slugify(name)));

        return {
          ...ingredient,
          ...ingredientData,
        };
      }),
    );

    const ingredient = {
      ...data,
      slug,
      categories,
      refs: data.refs ?? [],
      ingredients,
    };

    return ingredient;
  },
  (...args) => args.join('/'),
);

/**
 * The refs an ingredient page renders: the bottle's own refs followed by the
 * refs its categories carry, split into the videos (deduplicated by video id —
 * a video cited twice is still one embed) and the websites (deduplicated by
 * url). Empty lists when the bottle and its categories cite nothing.
 */
export function getIngredientRefs(ingredient: {
  refs: Ref[];
  categories: readonly Category[];
}): { videos: YoutubeRef[]; websites: WebsiteRef[] } {
  const allRefs = [
    ...ingredient.refs,
    ...ingredient.categories.flatMap((category) => category.refs),
  ];

  return {
    videos: uniqBy(
      allRefs.filter((ref): ref is YoutubeRef => ref.type === 'youtube'),
      'videoId',
    ),
    websites: uniqBy(
      allRefs.filter((ref): ref is WebsiteRef => ref.type === 'website'),
      'url',
    ),
  };
}

export const getAllIngredients = memo(async (): Promise<RootIngredient[]> => {
  const types = await fs.readdir(INGREDIENT_ROOT);
  const entries = await Promise.all(
    types.map(async (type) => {
      const files = await fs.readdir(path.join(INGREDIENT_ROOT, type));
      return files.map((file) => ({ type, slug: path.basename(file, '.json') }));
    }),
  );

  const ingredients = await Promise.all(
    entries.flat().map(({ type, slug }) => getIngredient(type, slug)),
  );

  return toAlphaSort(ingredients);
});

export const getIngredientPerCategories = memo(
  async (): Promise<Record<string, RootIngredient[]>> => {
    const ingredientsByCategoriesMap: Record<string, RootIngredient[]> = {};

    const ingredients = await getAllIngredients();
    ingredients.forEach((ingredient) => {
      ingredient.categories.forEach((category) => {
        const arr = ingredientsByCategoriesMap[category.slug] ?? [];
        arr.push(ingredient);

        ingredientsByCategoriesMap[category.slug] = arr;
      });
    });

    return Object.fromEntries(
      Object.entries(ingredientsByCategoriesMap).map(([key, value]) => [
        key,
        toAlphaSort(uniqBy(value, 'slug')),
      ]),
    );
  },
);

/**
 * Every bottle that belongs to a category in its own hierarchy: the ones
 * declaring it directly plus the ones from its child categories — every
 * descendant, like the category page's "Subcategories of ..." list — each
 * once. Ordered by how many recipes reference each bottle (most-used first —
 * the common bottles lead as recommendations), ties broken alphabetically.
 * The classes other taxonomies' `mapsTo` entries name for it stay out: those
 * belong to the substitution options, not to the category's own bottles.
 */
export const getIngredientsForCategory = memo(
  async (category: Category): Promise<RootIngredient[]> => {
    const ingredientsByCategories = await getIngredientPerCategories();
    const childCategories = await getChildCategories(category);
    const recipeCounts = await getIngredientRecipeCounts();
    const bottleSlugs = new Set<string>();

    return [category, ...childCategories]
      .flatMap((entry) => ingredientsByCategories[entry.slug] ?? [])
      .filter(({ slug }) => {
        const isUnique = !bottleSlugs.has(slug);
        bottleSlugs.add(slug);
        return isUnique;
      })
      .toSorted(byRecipeCountThenName(recipeCounts));
  },
  (category) => category.slug,
);

/**
 * The member bottles of each node of a taxonomy, keyed by node slug: the
 * bottles filed under it or its child categories (getIngredientsForCategory),
 * so a meta-category carries its whole subtree. Shared by the tree's counts
 * and the taxonomy's bottle list.
 */
const getTaxonomyNodeMembers = memo(
  async (taxonomy: Taxonomy): Promise<Map<string, RootIngredient[]>> =>
    new Map(
      await Promise.all(
        taxonomy.nodes.map(
          async (node) =>
            [
              node.slug,
              await getIngredientsForCategory(await getCategory(node.slug)),
            ] as const,
        ),
      ),
    ),
  (taxonomy) => taxonomy.slug,
);

/**
 * How many bottles each of these categories holds, keyed by category slug —
 * getIngredientsForCategory sized, its whole subtree included, the number the
 * category lists show next to a category and the number its own page's
 * examples list holds.
 */
export async function getCategoryBottleCounts(
  categories: readonly Category[],
): Promise<Map<string, number>> {
  const counts = await Promise.all(
    categories.map(
      async (category) =>
        [category.slug, (await getIngredientsForCategory(category)).length] as const,
    ),
  );

  return new Map(counts);
}

/**
 * The bottle count each node of a taxonomy holds, keyed by node slug — the
 * size of getIngredientsForCategory(node), so a meta-category counts its whole
 * subtree and the row says the same number the category's page shows.
 */
export async function getTaxonomyNodeCounts(
  taxonomy: Taxonomy,
): Promise<Map<string, number>> {
  const members = await getTaxonomyNodeMembers(taxonomy);
  return new Map([...members].map(([slug, list]) => [slug, list.length]));
}

/**
 * Every bottle a taxonomy classifies: the union of its nodes' own bottles
 * (getIngredientsForCategory, so a meta-category brings its whole subtree),
 * each bottle once however many nodes hold it, most-used first.
 */
export async function getIngredientsForTaxonomy(
  taxonomy: Taxonomy,
): Promise<RootIngredient[]> {
  const bottles = new Map<string, RootIngredient>();
  for (const members of (await getTaxonomyNodeMembers(taxonomy)).values()) {
    for (const member of members) bottles.set(member.slug, member);
  }

  return [...bottles.values()].toSorted(
    byRecipeCountThenName(await getIngredientRecipeCounts()),
  );
}

type IngredientSubstitutions = {
  /**
   * Every bottle sharing any of the ingredient's declared categories —
   * however the bottle is categorized, its close neighbors are the members
   * of all of them.
   */
  substitutes: RootIngredient[];
  /**
   * The substitution-friendly neighbors of the ingredient's most specific
   * declared category, minus the categories the bottle declares itself.
   */
  relatedCategories: Category[];
};

/**
 * The substitution options a bottle's taxonomy mapping supplies: the taxonomy
 * nodes classifying its declared categories map into the other taxonomies,
 * and every mapped node contributes either its bottles (the node holds some
 * of its own) or the category itself (it holds none — the style the other
 * taxonomy calls this one), carrying the bottle count its page lists. A
 * mapped node contributes the bottles it holds itself, never the ones its
 * own mapping adds: those belong to a third taxonomy, whose group of the
 * drawer would list them a second time. The bottle itself and the categories
 * it declares stay out — the page already leads with them.
 */
async function findTaxonomySubstitutions(
  ingredient: RootIngredient,
): Promise<TaxonomySubstitutionOptions[]> {
  const mappedByTaxonomy = await groupMappedCategories(ingredient);
  const groups = await Promise.all(
    [...mappedByTaxonomy.values()].map(({ taxonomy, categories }) =>
      toTaxonomyGroup(taxonomy, categories, ingredient),
    ),
  );
  const recipeCounts = await getIngredientRecipeCounts();

  return groups
    .filter(({ categories, bottles }) => categories.length + bottles.length > 0)
    .map(({ taxonomy, categories, bottles }) => ({
      taxonomy,
      options: [
        // A mapped node holding no bottle of its own: the category itself.
        ...categories.map((category): TaxonomySubstitutionOption => ({
          type: 'category',
          category,
          bottleCount: 0,
        })),
        ...bottles
          .toSorted(byRecipeCountThenName(recipeCounts))
          .map((bottle): TaxonomySubstitutionOption => ({ type: 'bottle', bottle })),
      ],
    }));
}

/**
 * The mapped categories of the bottle's taxonomy mapping, grouped by target
 * taxonomy in mapping order: the taxonomy nodes classifying its declared
 * categories map into the other taxonomies, and each mapped node is a
 * category of the target. Empty for a bottle no taxonomy classifies.
 */
async function groupMappedCategories(
  ingredient: RootIngredient,
): Promise<Map<string, { taxonomy: TaxonomyRef; categories: Category[] }>> {
  const mappingSources = new Map<string, Category>();
  for (const category of ingredient.categories) {
    for (const node of await getClassifyingTaxonomyNodes(category)) {
      mappingSources.set(node.slug, node);
    }
  }

  const mapped = new Map<string, { taxonomy: TaxonomyRef; categories: Category[] }>();

  for (const source of mappingSources.values()) {
    for (const { taxonomy, categories } of await getMappedCategories(source)) {
      const group = mapped.get(taxonomy.slug) ?? { taxonomy, categories: [] };
      group.categories.push(...categories);
      mapped.set(taxonomy.slug, group);
    }
  }

  return mapped;
}

/**
 * The contribution one target taxonomy makes to the substitution drawer:
 * the bottle itself and the categories it declares stay out, and a mapped
 * node holding no bottle of its own contributes the category itself instead.
 */
async function toTaxonomyGroup(
  taxonomy: TaxonomyRef,
  mappedCategories: Category[],
  ingredient: RootIngredient,
): Promise<{
  taxonomy: TaxonomyRef;
  categories: Category[];
  bottles: RootIngredient[];
}> {
  const declaredSlugs = new Set(ingredient.categories.map(({ slug }) => slug));
  const categories = new Map<string, Category>();
  const bottles = new Map<string, RootIngredient>();

  for (const mappedCategory of mappedCategories) {
    if (declaredSlugs.has(mappedCategory.slug)) continue;

    const members = await getIngredientsForCategory(mappedCategory);
    if (members.length === 0) {
      categories.set(mappedCategory.slug, mappedCategory);
      continue;
    }

    for (const bottle of members) {
      if (bottle.slug !== ingredient.slug) bottles.set(bottle.slug, bottle);
    }
  }

  return {
    taxonomy,
    categories: [...categories.values()],
    bottles: [...bottles.values()],
  };
}

/**
 * How deep a category sits in the category hierarchy: 0 for a root category,
 * one more than its deepest parent otherwise. Parents come fully resolved
 * from the category files, so this is a synchronous walk; a cycle in the
 * data would be clipped instead of looping forever.
 */
function getCategoryDepth(category: Category, ancestors = new Set<string>()): number {
  if (category.parents.length === 0 || ancestors.has(category.slug)) return 0;

  const includingSelf = new Set(ancestors).add(category.slug);

  return (
    Math.max(
      ...category.parents.map((parent) => getCategoryDepth(parent, includingSelf)),
    ) + 1
  );
}

/**
 * How closely a substitute bottle matches the bottle it replaces, as the tier
 * the sort puts ahead of the recipe count — 0 for the closest:
 *
 * - 0: the substitute shares a category as specific as the replaced bottle's
 *   most specific one — the same style, or a narrower class on its own
 *   branch (the true drop-ins).
 * - 1: the substitute itself is as narrowly classified, but shares only a
 *   broader class with the bottle (Appleton 12 beside Appleton Signature,
 *   through the Minimalist Tiki class both declare).
 * - 2: the substitute reaches the bottle through a broader class alone (a
 *   high-proof outlier sharing the broad Tiki class and nothing deeper).
 *
 * Sharing is read first, so a deep category on an unrelated branch never ties
 * a bottle that actually shares the replaced bottle's specific category.
 */
function getMatchTier(
  candidate: RootIngredient,
  declaredSlugs: Set<string>,
  depth: number,
): number {
  const categoryDepths = candidate.categories.map((category) => ({
    depth: getCategoryDepth(category),
    shared: declaredSlugs.has(category.slug),
  }));

  const sharedDepth = Math.max(
    0,
    ...categoryDepths
      .filter(({ shared }) => shared)
      .map(({ depth: categoryDepth }) => categoryDepth),
  );
  if (sharedDepth >= depth) return 0;

  const candidateDepth = Math.max(
    0,
    ...categoryDepths.map(({ depth: categoryDepth }) => categoryDepth),
  );

  return candidateDepth >= depth ? 1 : 2;
}

/**
 * Substitution options for a bottle, as two lists:
 *
 * - The primary list holds every bottle sharing any of the bottle's
 *   declared categories, each once (e.g. for a bottle declaring both
 *   Blended aged rum (Jamaica) and Pot still lightly aged rum, the other bottles
 *   of both). Substitution is bottle-level: however a bottle is categorized,
 *   its close neighbors are the members of all of them. A bottle declaring
 *   several categories only shares a broad one with some neighbors (a
 *   Minimalist Tiki class next to a Smuggler's Cove one), so the list runs
 *   closest match first — the bottles sharing a category as specific as the
 *   bottle's most specific one, then the bottles as narrowly classified that
 *   share only a broader class, then the rest — each tier ordered by recipe
 *   count (the common bottles lead as recommendations), then name.
 * - The secondary list holds the related categories: the
 *   substitution-friendly neighbors of the bottle's most specific declared
 *   category in the category tree — its direct parents and its siblings
 *   (the other children of those parents), e.g. the other aged-rum
 *   categories for a Jamaican aged rum — minus the categories the bottle
 *   declares itself.
 *
 * Returns undefined when the bottle declares no category at all, and
 * when neither list holds anything — a solitary bottle whose categories
 * have no other members and sit nowhere in the category tree (e.g. the
 * only bottle of a parentless category). An empty drawer is worse than
 * no drawer, so the page gets nothing to render.
 */
export const getSubstitutesForIngredient = memo(
  async (ingredient: RootIngredient): Promise<IngredientSubstitutions | undefined> => {
    if (ingredient.categories.length === 0) return undefined;

    const ingredientsByCategories = await getIngredientPerCategories();

    const substitutesBySlug = new Map<string, RootIngredient>();
    for (const { slug: categorySlug } of ingredient.categories) {
      for (const member of ingredientsByCategories[categorySlug] ?? []) {
        if (member.slug !== ingredient.slug) {
          substitutesBySlug.set(member.slug, member);
        }
      }
    }

    const rankedCategories = ingredient.categories
      .map((category, declaredOrder) => ({
        category,
        declaredOrder,
        depth: getCategoryDepth(category),
      }))
      .toSorted((a, b) => b.depth - a.depth || a.declaredOrder - b.declaredOrder);

    const [mostSpecific] = rankedCategories;
    if (mostSpecific === undefined) return undefined;

    const declaredSlugs = new Set(ingredient.categories.map(({ slug }) => slug));
    const relatedCategories = (await getRelatedCategories(mostSpecific.category)).filter(
      ({ slug }) => !declaredSlugs.has(slug),
    );

    const recipeCounts = await getIngredientRecipeCounts();
    const byRecipeCount = byRecipeCountThenName(recipeCounts);
    const substitutes = [...substitutesBySlug.values()].toSorted(
      (a, b) =>
        getMatchTier(a, declaredSlugs, mostSpecific.depth) -
          getMatchTier(b, declaredSlugs, mostSpecific.depth) || byRecipeCount(a, b),
    );
    if (substitutes.length === 0 && relatedCategories.length === 0) return undefined;

    return { substitutes, relatedCategories };
  },
  (ingredient) => ingredient.slug,
);

/**
 * The substitution options the taxonomy mapping supplies for a bottle, per
 * target taxonomy: the taxonomy nodes classifying the bottle's declared
 * categories map into the other taxonomies, and each mapped node offers its
 * bottles, or the category itself when it holds none
 * (`findTaxonomySubstitutions`). Empty for a bottle no taxonomy classifies.
 */
export const getTaxonomySubstitutes = memo(
  async (ingredient: RootIngredient): Promise<TaxonomySubstitutionOptions[]> =>
    findTaxonomySubstitutions(ingredient),
  (ingredient) => ingredient.slug,
);

/** An ingredient's techniques, one or many in the data, as a list. */
const techniquesOf = (ingredient: RecipeIngredient) => {
  if (ingredient.technique == null) {
    return [];
  }
  return Array.isArray(ingredient.technique)
    ? ingredient.technique
    : [ingredient.technique];
};

const getRecipesByIngredientSlug = memo(async (): Promise<Map<string, Recipe[]>> => {
  const allRecipes = await getAllRecipes();
  const bySlug = new Map<string, Recipe[]>();

  for (const recipe of allRecipes) {
    const citedSlugs = new Set<string>();

    for (const ingredient of recipe.ingredients) {
      citedSlugs.add(ingredient.slug);

      for (const technique of techniquesOf(ingredient)) {
        if (technique.technique === 'fat-wash') {
          citedSlugs.add(slugify(technique.fat));
        }
      }
    }

    for (const technique of recipe.techniques ?? []) {
      match(technique)
        .with({ technique: 'clarification', method: 'milk' }, ({ milk_type: milkType }) =>
          citedSlugs.add(slugify(milkType)),
        )
        .exhaustive();
    }

    for (const slug of citedSlugs) {
      let list = bySlug.get(slug);
      if (!list) {
        list = [];
        bySlug.set(slug, list);
      }
      list.push(recipe);
    }
  }

  for (const [slug, list] of bySlug) {
    bySlug.set(slug, toAlphaSort(list));
  }

  return bySlug;
});

export const getRecipesForIngredient = memo(
  async (ingredient: RootIngredient): Promise<Recipe[]> => {
    const bySlug = await getRecipesByIngredientSlug();
    return bySlug.get(ingredient.slug) ?? [];
  },
  (ingredient) => ingredient.slug,
);

/**
 * The ingredient a technique names (a fat-wash's `fat`, e.g. "bacon fat"):
 * those names are canonical ingredient references, and check-data keeps every
 * one of them resolving to an ingredient file — so a recipe can link the fat
 * it washes with, the same way `getRecipesForIngredient` lists the recipes on
 * the fat's side. Undefined for a name no ingredient file carries.
 */
export const getTechniqueIngredient = memo(
  async (name: string): Promise<RootIngredient | undefined> => {
    const slug = slugify(name);
    const ingredients = await getAllIngredients();
    return ingredients.find((ingredient) => ingredient.slug === slug);
  },
  (name) => slugify(name),
);

/**
 * How many recipes reference each ingredient, keyed by slug. A recipe counts
 * once per ingredient: as a direct ingredient, or as a milk-clarification
 * material — the same references `getRecipesForIngredient` lists per bottle.
 * Popularity ordering of substitution and category-member lists comes from
 * these counts.
 */
export const getIngredientRecipeCounts = memo(async (): Promise<Map<string, number>> => {
  const bySlug = await getRecipesByIngredientSlug();
  return new Map([...bySlug].map(([slug, list]) => [slug, list.length] as const));
});
