import type { Recipe } from '@cocktails/data';

let recipeCounter = 0;

/**
 * A minimal valid recipe for page tests that mock the data loaders: a book
 * recipe with no ingredients, ready to be reshaped through `overrides`
 * (ingredients, techniques, source…) per test.
 */
export function mockRecipe(name: string, overrides: Partial<Recipe> = {}): Recipe {
  return {
    name,
    slug: `recipe-${++recipeCounter}`,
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

/** Start a file's recipes at recipe-1 again, so slugs stay deterministic
 * however many times the module-level counter has ticked. */
export function resetRecipeCounter() {
  recipeCounter = 0;
}
