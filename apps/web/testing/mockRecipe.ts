import type { Recipe } from '@cocktails/data';

/**
 * A minimal valid recipe for page tests that mock the data loaders: a book
 * recipe with no ingredients, ready to be reshaped through `overrides`
 * (ingredients, techniques, source…) per test. The slug is a fresh uuid:
 * recipes only need slugs unique within a test's list, never deterministic
 * ones — tests build their expected urls from the returned recipe — so
 * there is no counter to reset between tests.
 */
export function mockRecipe(name: string, overrides: Partial<Recipe> = {}): Recipe {
  return {
    name,
    slug: crypto.randomUUID(),
    source: {
      type: 'book',
      name: 'Test Source',
      slug: 'test-source',
      link: 'https://example.com',
      description: 'Test description',
      recipeAmount: 1,
    },
    attributions: [],
    ingredients: [],
    preparation: 'shaken',
    served_on: 'up',
    glassware: 'coupe',
    refs: [],
    ...overrides,
  };
}
