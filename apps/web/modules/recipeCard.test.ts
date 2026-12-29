import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import type { Recipe, RecipeIngredient } from '@cocktails/data';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import {
  CARD_FONT_SHA256,
  CARD_RENDERER,
  recipeCardContent,
  recipeCardFileName,
  recipeCardImage,
} from '#/modules/recipeCard';
import { CARD_FONT_PATH, cardFontMissingGlyphs } from '#/modules/recipeCardImage';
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
  it('names the card after a hash of what it draws', () => {
    const content = recipeCardContent(recipe());
    const fileName = recipeCardFileName(content);

    expect(fileName).toMatch(/^[\da-f]{8}\.jpg$/u);
    expect(recipeCardFileName(recipeCardContent(recipe()))).toBe(fileName);
  });

  it('changes the name when the recipe changes any drawn part', () => {
    const base = recipeCardFileName(recipeCardContent(recipe()));

    expect(
      recipeCardFileName(recipeCardContent(recipe({ name: 'Cobra Fang' }))),
    ).not.toBe(base);
    expect(
      recipeCardFileName(recipeCardContent(recipe({ glassware: 'coupe' }))),
    ).not.toBe(base);
    expect(
      recipeCardFileName(
        recipeCardContent(
          recipe({ ingredients: [pour('Angostura bitters', 4, 'dash')] }),
        ),
      ),
    ).not.toBe(base);
  });

  it('keeps the name when the change is not drawn', () => {
    // The instructions never reach the card, so a recipe whose prose changed
    // keeps its card — and the build copies it instead of drawing it again.
    const edited = recipe({ instructions: ['Shake with ice.', 'Strain.'] });

    expect(recipeCardFileName(recipeCardContent(edited))).toBe(
      recipeCardFileName(recipeCardContent(recipe())),
    );
  });
});

describe('recipeCardImage', () => {
  it('is the page social image: the card URL, its size and what it shows', () => {
    const image = recipeCardImage(recipeCardContent(recipe()));

    expect(image.url).toBe(
      `recipe-cards/${recipeCardFileName(recipeCardContent(recipe()))}`,
    );
    expect(image).toMatchObject({ width: 1200, height: 630 });
    expect(image.alt).toBe(
      "Cobra's Fang — Death & Co: Modern Classic Cocktails: shaken, crushed ice, tiki",
    );
  });
});

describe('the card name pins its own inputs', () => {
  // The hash covers the face and the rasteriser, so a card drawn by another
  // one gets a new name instead of silently repainting the old URL. These
  // fail the moment either moves, which is the reminder to look at a card
  // again and bump TEMPLATE_VERSION (modules/recipeCard.ts).
  it('hashes the committed font file', () => {
    const digest = createHash('sha256')
      .update(readFileSync(CARD_FONT_PATH))
      .digest('hex');

    expect(digest).toBe(CARD_FONT_SHA256);
  });

  it('hashes the sharp that rasterises the card', () => {
    expect(CARD_RENDERER).toBe(`sharp@${sharp.versions.sharp}`);
  });

  it('covers every character the catalog prints', () => {
    // The corpus's own non-ASCII characters: the accented names and the
    // typographic quotes (the generator fails a card rather than print a gap
    // for one the face lacks).
    expect(cardFontMissingGlyphs('Champs-Élysées · Crème Brûlée · ʻōkole ’ā')).toEqual(
      [],
    );
  });

  it('names the characters it has no glyph for', () => {
    expect(cardFontMissingGlyphs('Sake 日本')).toEqual(['日', '本']);
  });
});
