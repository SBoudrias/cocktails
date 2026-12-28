import type { Recipe, RecipeIngredient } from '@cocktails/data';
import { describe, expect, it } from 'vitest';
import {
  getCategoryEditUrl,
  getFatWashCalculatorUrl,
  getIngredientEditUrl,
  getMilkClarificationCalculatorUrl,
  getRecipeEditUrl,
  getRecipeIngredientUrl,
  isEntityUrl,
} from './url';

describe('getMilkClarificationCalculatorUrl', () => {
  it('prefills only the canonical milk type when the batch volume is unknown', () => {
    expect(
      getMilkClarificationCalculatorUrl({
        milkType: 'Coconut milk',
        batchQuantity: undefined,
        ratio: undefined,
      }),
    ).toEqual({
      pathname: '/calculators/milk-clarification',
      query: { milkType: 'Coconut milk' },
    });
  });

  it('prefills the batch volume and the recipe ratio', () => {
    expect(
      getMilkClarificationCalculatorUrl({
        milkType: 'Whole milk',
        batchQuantity: { amount: 19.5, unit: 'oz' },
        ratio: 5 / 19.5,
      }),
    ).toEqual({
      pathname: '/calculators/milk-clarification',
      query: {
        milkType: 'Whole milk',
        amount: '19.5',
        unit: 'oz',
        ratio: String(Math.round((5 / 19.5) * 10_000) / 10_000),
      },
    });
  });

  it('rounds the ratio to keep the url readable', () => {
    const url = getMilkClarificationCalculatorUrl({
      milkType: 'Whole milk',
      batchQuantity: { amount: 28, unit: 'oz' },
      ratio: 8 / 28,
    });

    expect(url.query).toMatchObject({ ratio: '0.2857' });
  });
});

describe('getFatWashCalculatorUrl', () => {
  it('returns an empty query when no fat-wash context is given', () => {
    expect(getFatWashCalculatorUrl()).toEqual({
      pathname: '/calculators/fat-wash',
      query: {},
    });
  });

  it('carries structured room-temp wash parameters without bottle identity', () => {
    expect(
      getFatWashCalculatorUrl({
        technique: 'fat-wash',
        fat: 'bacon fat',
        method: 'room-temp',
        percentage: 6,
        duration_minutes: 240,
      }),
    ).toEqual({
      pathname: '/calculators/fat-wash',
      query: {
        fat: 'bacon fat',
        method: 'room-temp',
        percentage: '6',
        duration: '240',
      },
    });
  });

  it('includes temperature for sous-vide washes', () => {
    expect(
      getFatWashCalculatorUrl({
        technique: 'fat-wash',
        fat: 'cacao butter',
        method: 'sous-vide',
        percentage: 10,
        duration_minutes: 60,
        temperature_c: 65,
      }),
    ).toEqual({
      pathname: '/calculators/fat-wash',
      query: {
        fat: 'cacao butter',
        method: 'sous-vide',
        percentage: '10',
        duration: '60',
        temp: '65',
      },
    });
  });
});

const createRecipe = (
  slug: string,
  source: { type: string; slug: string },
  chapter?: { order: number; name: string },
): Recipe =>
  ({
    slug,
    source: { type: source.type, slug: source.slug },
    chapter,
  }) as Recipe;

describe('getRecipeEditUrl', () => {
  it('returns URL without chapter for flat recipes', () => {
    const recipe = createRecipe('mojito', { type: 'book', slug: 'cocktail-codex' });

    expect(getRecipeEditUrl(recipe)).toBe(
      'https://github.com/SBoudrias/cocktails/edit/main/packages/data/data/recipes/book/cocktail-codex/mojito.json',
    );
  });

  it('returns URL with chapter folder for chapter recipes', () => {
    const recipe = createRecipe(
      'zombie',
      { type: 'book', slug: 'smugglers-cove' },
      { order: 5, name: 'Zombie' },
    );

    expect(getRecipeEditUrl(recipe)).toBe(
      'https://github.com/SBoudrias/cocktails/edit/main/packages/data/data/recipes/book/smugglers-cove/05_Zombie/zombie.json',
    );
  });

  it('pads single digit chapter order with leading zero', () => {
    const recipe = createRecipe(
      'test',
      { type: 'book', slug: 'test-book' },
      { order: 1, name: 'First' },
    );

    expect(getRecipeEditUrl(recipe)).toContain('/01_First/');
  });

  it('handles double digit chapter order', () => {
    const recipe = createRecipe(
      'test',
      { type: 'book', slug: 'test-book' },
      { order: 12, name: 'Twelfth' },
    );

    expect(getRecipeEditUrl(recipe)).toContain('/12_Twelfth/');
  });

  it('encodes special characters in chapter name', () => {
    const recipe = createRecipe(
      'test',
      { type: 'book', slug: 'test-book' },
      { order: 1, name: 'Chapter & More' },
    );

    expect(getRecipeEditUrl(recipe)).toContain(encodeURIComponent('01_Chapter & More'));
  });
});

describe('getCategoryEditUrl', () => {
  it('links the loose category file', () => {
    expect(getCategoryEditUrl({ slug: 'jamaican-rum' })).toBe(
      'https://github.com/SBoudrias/cocktails/edit/main/packages/data/data/categories/jamaican-rum.json',
    );
  });

  it('links the taxonomy file of a node-defined category', () => {
    expect(
      getCategoryEditUrl({ slug: 'pot-still-unaged-rum' }, { slug: 'smugglers-cove' }),
    ).toBe(
      'https://github.com/SBoudrias/cocktails/edit/main/packages/data/data/taxonomies/smugglers-cove.json',
    );
  });
});

describe('getIngredientEditUrl', () => {
  it('links the ingredient data file of its type', () => {
    expect(getIngredientEditUrl({ type: 'spirit', slug: 'appleton-signature' })).toBe(
      'https://github.com/SBoudrias/cocktails/edit/main/packages/data/data/ingredients/spirit/appleton-signature.json',
    );
  });
});

function createIngredient(
  technique?: RecipeIngredient['technique'],
  quantity: RecipeIngredient['quantity'] = { amount: 1, unit: 'oz' },
): RecipeIngredient {
  return {
    name: 'Lime juice',
    slug: 'lime-juice',
    type: 'juice',
    quantity,
    technique,
    categories: [],
    refs: [],
    ingredients: [],
  };
}

describe('getRecipeIngredientUrl', () => {
  it('returns a plain ingredient URL without preparation context', () => {
    expect(getRecipeIngredientUrl(createIngredient())).toBe(
      '/ingredient/juice/lime-juice',
    );
  });

  it('carries the recipe quantity for the generic clarification context', () => {
    expect(
      getRecipeIngredientUrl(
        createIngredient({ technique: 'clarification' }, { amount: 0.25, unit: 'oz' }),
      ),
    ).toEqual({
      pathname: '/ingredient/juice/lime-juice',
      query: {
        technique: ['clarification'],
        amount: '0.25',
        unit: 'oz',
      },
    });
  });

  it('keeps the agar clarification context the ingredient page renders a calculator for', () => {
    expect(
      getRecipeIngredientUrl(
        createIngredient({ technique: 'clarification', agent: 'Agar Agar' }),
      ),
    ).toEqual(
      expect.objectContaining({
        query: expect.objectContaining({ technique: ['clarification:agar-agar'] }),
      }),
    );
  });

  it('drops the contexts the ingredient page reads nothing for', () => {
    for (const technique of [
      { technique: 'clarification', method: 'milk' } as const,
      { technique: 'clarification', agent: 'Bentonite' } as const,
      { technique: 'temperature', method: 'chilled' } as const,
      { technique: 'muddled' } as const,
      { technique: 'cut', type: 'sliced' } as const,
      { technique: 'application', method: 'float' } as const,
      { technique: 'infusion', agent: 'vanilla' } as const,
      { technique: 'maturity', state: 'ripe' } as const,
      { technique: 'gelification', agent: 'gelatin' } as const,
      {
        technique: 'fat-wash',
        fat: 'bacon fat',
        method: 'room-temp',
        percentage: 6,
      } as const,
    ]) {
      expect(getRecipeIngredientUrl(createIngredient(technique))).toBe(
        '/ingredient/juice/lime-juice',
      );
    }
  });

  it('keeps only the calculator context out of several techniques', () => {
    expect(
      getRecipeIngredientUrl(
        createIngredient([
          { technique: 'temperature', method: 'chilled' },
          { technique: 'acid-adjustment' },
        ]),
      ),
    ).toEqual({
      pathname: '/ingredient/juice/lime-juice',
      query: {
        technique: ['acid-adjustment'],
        juiceAmount: '1',
      },
    });
  });

  it('converts acid-adjusted recipe quantities to ounces', () => {
    expect(
      getRecipeIngredientUrl(
        createIngredient({ technique: 'acid-adjustment' }, { amount: 15, unit: 'ml' }),
      ),
    ).toEqual({
      pathname: '/ingredient/juice/lime-juice',
      query: {
        technique: ['acid-adjustment'],
        juiceAmount: '0.5',
      },
    });
  });

  it('omits juice amount for acid-adjusted non-volume quantities', () => {
    expect(
      getRecipeIngredientUrl(
        createIngredient({ technique: 'acid-adjustment' }, { amount: 100, unit: 'gram' }),
      ),
    ).toEqual({
      pathname: '/ingredient/juice/lime-juice',
      query: {
        technique: ['acid-adjustment'],
      },
    });
  });

  it('links techniques on non-juice ingredients to the plain page', () => {
    const spirit: RecipeIngredient = {
      name: 'Appleton Estate',
      slug: 'appleton-estate',
      type: 'spirit',
      quantity: { amount: 2, unit: 'oz' },
      technique: { technique: 'acid-adjustment' },
      categories: [],
      refs: [],
      ingredients: [],
    };

    expect(getRecipeIngredientUrl(spirit)).toBe('/ingredient/spirit/appleton-estate');
  });

  it('keeps fat-washed ingredient rows linked to the bottle page', () => {
    expect(
      getRecipeIngredientUrl(
        createIngredient(
          {
            technique: 'fat-wash',
            fat: 'bacon fat',
            method: 'room-temp',
            percentage: 6,
          },
          { amount: 2, unit: 'oz' },
        ),
      ),
    ).toBe('/ingredient/juice/lime-juice');
  });
});

describe('isEntityUrl', () => {
  it('accepts the entity page hrefs the search index keys entities by', () => {
    expect(isEntityUrl('/category/gin')).toBe(true);
    expect(isEntityUrl('/ingredient/spirit/appleton-estate')).toBe(true);
    expect(isEntityUrl('/list/authors/jeff-berry')).toBe(true);
    expect(isEntityUrl('/list/bars/smugglers-cove')).toBe(true);
    expect(isEntityUrl('/source/book/sippin-safari')).toBe(true);
  });

  it('rejects everything else, recipes included', () => {
    expect(isEntityUrl('/recipes/book/source/recipe')).toBe(false);
    expect(isEntityUrl('/list/recipes')).toBe(false);
    expect(isEntityUrl('/category/gin/extra')).toBe(false);
    expect(isEntityUrl('https://example.com/category/gin')).toBe(false);
  });
});
