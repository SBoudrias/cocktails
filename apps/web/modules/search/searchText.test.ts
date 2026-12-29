import type { Category, Recipe, RecipeIngredient } from '@cocktails/data';
import { describe, it, expect } from 'vitest';
import { getRecipeSearchText } from './searchText';

const mockCategory: Category = {
  name: 'Aged Rum',
  slug: 'aged-rum',
  parents: [],
  refs: [],
  type: 'category',
};

const mockSource = {
  type: 'book' as const,
  name: 'Test Book',
  slug: 'test-book',
  link: 'https://example.com',
  description: 'Test description',
  recipeAmount: 1,
};

function createMockRecipe(overrides: Partial<Recipe> = {}): Recipe {
  return {
    name: 'Test Recipe',
    slug: 'test-recipe',
    preparation: 'shaken',
    served_on: 'up',
    glassware: 'coupe',
    ingredients: [],
    source: mockSource,
    attributions: [],
    refs: [],
    ...overrides,
  };
}

function createMockRecipeIngredient(
  overrides: Partial<RecipeIngredient> = {},
): RecipeIngredient {
  return {
    name: 'Test Ingredient',
    slug: 'test-ingredient',
    type: 'spirit',
    categories: [],
    refs: [],
    ingredients: [],
    quantity: { amount: 1, unit: 'oz' },
    ...overrides,
  } as RecipeIngredient;
}

describe('getRecipeSearchText', () => {
  it('includes recipe name', () => {
    const recipe = createMockRecipe({ name: 'Daiquiri' });
    expect(getRecipeSearchText(recipe)).toMatchInlineSnapshot(`"daiquiri"`);
  });

  it('includes ingredient names', () => {
    const recipe = createMockRecipe({
      ingredients: [
        createMockRecipeIngredient({ name: 'White Rum' }),
        createMockRecipeIngredient({ name: 'Lime Juice' }),
      ],
    });
    expect(getRecipeSearchText(recipe)).toMatchInlineSnapshot(
      `"test recipe white rum lime juice"`,
    );
  });

  it('includes category names from ingredients', () => {
    const recipe = createMockRecipe({
      ingredients: [
        createMockRecipeIngredient({
          name: 'Appleton Estate 8 Year',
          categories: [mockCategory],
        }),
      ],
    });
    expect(getRecipeSearchText(recipe)).toMatchInlineSnapshot(
      `"test recipe appleton estate 8 year aged rum"`,
    );
  });

  it('includes attribution sources', () => {
    const recipe = createMockRecipe({
      attributions: [
        { relation: 'bar', source: "Smuggler's Cove", location: 'San Francisco' },
        { relation: 'recipe author', source: 'Martin Cate' },
      ],
    });
    expect(getRecipeSearchText(recipe)).toMatchInlineSnapshot(
      `"test recipe smuggler's cove martin cate"`,
    );
  });

  it('includes the canonical and formatted whole-recipe technique names', () => {
    const recipe = createMockRecipe({
      techniques: [
        {
          technique: 'clarification',
          method: 'milk',
          milk_type: 'Coconut milk',
          quantity: { amount: 4, unit: 'oz' },
        },
      ],
    });

    expect(getRecipeSearchText(recipe)).toMatchInlineSnapshot(
      `"test recipe clarification coconut milk clarified"`,
    );
  });

  it('keeps ingredient clarification scoped to its ingredient', () => {
    const recipe = createMockRecipe({
      ingredients: [
        createMockRecipeIngredient({
          name: 'Lime juice',
          type: 'juice',
          technique: { technique: 'clarification', method: 'milk' },
        }),
      ],
    });

    expect(getRecipeSearchText(recipe)).toMatchInlineSnapshot(
      `"test recipe milk-clarified lime juice"`,
    );
  });

  it('transliterates special characters', () => {
    const recipe = createMockRecipe({ name: 'Café Cubano' });
    expect(getRecipeSearchText(recipe)).toMatchInlineSnapshot(`"cafe cubano"`);
  });

  it('folds umlauts to their base letter, so Glogg finds Glögg', () => {
    const recipe = createMockRecipe({ name: 'Glögg' });
    expect(getRecipeSearchText(recipe)).toMatchInlineSnapshot(`"glogg"`);
  });
});
