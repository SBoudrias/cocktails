import type { Recipe, RecipeIngredient } from '@cocktails/data';
import { describe, expect, it } from 'vitest';
import {
  RECIPE_CARD_SHAPES,
  RECIPE_CARD_WIDE_SHAPE,
  recipeCardContent,
  recipeCardFileName,
  recipeCardImage,
  recipeCardPath,
  type RecipeCardShape,
} from '#/modules/seo/recipeCard';
import { bottle } from '#/testing/mockIngredient';
import { mockRecipe } from '#/testing/mockRecipe';

/** One ingredient line of the fixture: a bottle, its pour, and whether it is optional. */
function pour(
  name: string,
  amount: number,
  unit: RecipeIngredient['quantity']['unit'],
  optional = false,
): RecipeIngredient {
  return {
    ...bottle(name),
    quantity: { amount, unit },
    ...(optional ? { optional } : {}),
  };
}

/** A recipe of the corpus shape: the badge values and the ingredient lines. */
function recipe(overrides: Partial<Recipe> = {}): Recipe {
  return mockRecipe("Cobra's Fang", {
    preparation: 'shaken',
    served_on: 'crushed ice',
    glassware: 'tiki',
    source: {
      type: 'book',
      name: 'Death & Co: Modern Classic Cocktails',
      slug: 'death-and-co',
      link: 'https://example.com',
      description: 'Test description',
      recipeAmount: 1,
    },
    ingredients: [
      pour('Angostura bitters', 2, 'dash'),
      pour('Ginger syrup', 1, 'tsp'),
      pour('Lime juice', 0.5, 'oz', true),
      pour('Egg', 1, 'unit'),
    ],
    ...overrides,
  });
}

describe('recipeCardContent', () => {
  it('draws the name, the source and the three badges from the recipe', () => {
    const content = recipeCardContent(recipe());

    expect(content.name).toBe("Cobra's Fang");
    expect(content.source).toBe('Death & Co: Modern Classic Cocktails');
    expect(content.badges.map((badge) => badge.caption)).toEqual([
      'shaken',
      'crushed ice',
      'tiki',
    ]);
    expect(content.badges.every((badge) => Object.keys(badge.shape).length > 0)).toBe(
      true,
    );
  });

  it('writes each ingredient line with its quantity, pluralising the counted units', () => {
    expect(recipeCardContent(recipe()).ingredientLines).toEqual([
      '2 dashes Angostura bitters',
      '1 tsp Ginger syrup',
      '0.5 oz Lime juice (optional)',
      '1 Egg',
    ]);
  });

  it('lists six ingredient lines and no more', () => {
    const many = recipe({
      ingredients: Array.from({ length: 9 }, (_, index) =>
        pour(`Bottle ${index + 1}`, 1, 'oz'),
      ),
    });

    expect(recipeCardContent(many).ingredientLines).toEqual([
      '1 oz Bottle 1',
      '1 oz Bottle 2',
      '1 oz Bottle 3',
      '1 oz Bottle 4',
      '1 oz Bottle 5',
      '1 oz Bottle 6',
    ]);
  });
});

describe('recipeCardFileName', () => {
  const wide = RECIPE_CARD_WIDE_SHAPE;

  it('names the card after a hash of what it draws', () => {
    const content = recipeCardContent(recipe());
    const fileName = recipeCardFileName(content, wide);

    expect(fileName).toMatch(/^[\da-f]{8}\.jpg$/u);
    expect(recipeCardFileName(recipeCardContent(recipe()), wide)).toBe(fileName);
  });

  it('changes the name when the recipe changes any drawn part', () => {
    const base = recipeCardFileName(recipeCardContent(recipe()), wide);

    expect(
      recipeCardFileName(recipeCardContent(recipe({ name: 'Cobra Fang' })), wide),
    ).not.toBe(base);
    expect(
      recipeCardFileName(recipeCardContent(recipe({ glassware: 'coupe' })), wide),
    ).not.toBe(base);
    expect(
      recipeCardFileName(
        recipeCardContent(
          recipe({ ingredients: [pour('Angostura bitters', 4, 'dash')] }),
        ),
        wide,
      ),
    ).not.toBe(base);
  });

  it('keeps the name when the change is not drawn', () => {
    // The instructions never reach the card, so a recipe whose prose changed
    // keeps its card — and the build copies it instead of drawing it again.
    const edited = recipe({ instructions: ['Shake with ice.', 'Strain.'] });

    expect(recipeCardFileName(recipeCardContent(edited), wide)).toBe(
      recipeCardFileName(recipeCardContent(recipe()), wide),
    );
  });

  it('gives each of a recipe’s shapes a name of its own', () => {
    // The shape is hashed, so the 4:3 and 1:1 cards of a recipe can never take
    // the 16:9 card's file name — and its URL never changes meaning.
    const content = recipeCardContent(recipe());
    const names = RECIPE_CARD_SHAPES.map((shape) => recipeCardFileName(content, shape));

    expect(new Set(names).size).toBe(RECIPE_CARD_SHAPES.length);
  });
});

describe('recipeCardPath', () => {
  it('is the card’s URL path on the site, rooted for getAbsoluteUrl', () => {
    const content = recipeCardContent(recipe());

    for (const shape of RECIPE_CARD_SHAPES) {
      expect(recipeCardPath(content, shape)).toBe(
        `/recipe-cards/${recipeCardFileName(content, shape)}`,
      );
    }
  });
});

describe('recipeCardImage', () => {
  it('is the page social image: the card URL, its size and what it shows', () => {
    const image = recipeCardImage(recipeCardContent(recipe()));
    const content = recipeCardContent(recipe());

    expect(image.url).toBe(
      `recipe-cards/${recipeCardFileName(content, RECIPE_CARD_WIDE_SHAPE)}`,
    );
    expect(image).toMatchObject({ width: 1200, height: 630 });
    expect(image.alt).toBe(
      "Cobra's Fang — Death & Co: Modern Classic Cocktails: shaken, crushed ice, tiki",
    );
  });

  it('stays the 16:9 card whatever the other shapes are', () => {
    // Link previews expect 1200×630: the wide card is the one og:image and
    // twitter:image carry, and it is the first of the shapes.
    expect(RECIPE_CARD_SHAPES[0]).toBe(RECIPE_CARD_WIDE_SHAPE);
    expect(RECIPE_CARD_WIDE_SHAPE).toMatchObject({ width: 1200, height: 630 });
    expect(RECIPE_CARD_SHAPES.map((shape: RecipeCardShape) => shape.ratio)).toEqual([
      '16x9',
      '4x3',
      '1x1',
    ]);
  });
});
