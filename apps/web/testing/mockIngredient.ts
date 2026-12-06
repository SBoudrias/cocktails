import type { Category, RootIngredient } from '@cocktails/data';
import slugify from '@sindresorhus/slugify';

/**
 * Fixtures for page tests that mock the data loaders: synthetic categories,
 * bottles and shelves. Like mockRecipe, everything here is data the test
 * defines itself, so assertions derive from the fixture instead of the real
 * corpus — data PRs cannot break them.
 */

/** A category of the tree, parents fully resolved like the data layer hands back. */
export function category(name: string, overrides: Partial<Category> = {}): Category {
  return {
    name,
    slug: slugify(name),
    parents: [],
    refs: [],
    type: 'category',
    ...overrides,
  };
}

/** A bottle declaring `categories`, ready to be reshaped through `overrides`. */
export function bottle(
  name: string,
  overrides: Partial<RootIngredient> = {},
): RootIngredient {
  return {
    name,
    slug: slugify(name),
    type: 'spirit',
    categories: [],
    refs: [],
    ingredients: [],
    ...overrides,
  };
}

/**
 * A shelf of fixture bottles, each paired with its recipe-reference count —
 * what every substitution and category-member list orders by and shows next
 * to the name. Most members share the shelf's categories; a per-member third
 * element overrides that (a bottle declaring a second category, or a broader
 * one).
 */
export function shelf(
  members: Array<[name: string, count: number, categories?: Category[]]>,
  categories: Category[],
) {
  const substitutes = members.map(([name, , memberCategories]) =>
    bottle(name, { categories: memberCategories ?? categories }),
  );
  const counts = new Map<string, number>(
    members.map(([, count], index) => [substitutes[index]!.slug, count] as const),
  );
  return { substitutes, counts };
}

/**
 * The member lists' ordering: count descending, ties broken alphabetically —
 * the data layer's byRecipeCountThenName, applied to a fixture's counts so a
 * test derives its expected order instead of hard-writing one.
 */
export function byFixtureCount(counts: Map<string, number>) {
  return (a: { name: string; slug: string }, b: { name: string; slug: string }) =>
    (counts.get(b.slug) ?? 0) - (counts.get(a.slug) ?? 0) || a.name.localeCompare(b.name);
}
