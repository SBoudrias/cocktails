import { describe, expect, it } from 'vitest';
import { findBatchSizedServing, validateServings } from './servings.ts';

const recipe = (overrides: {
  servings?: number;
  ingredients: Array<{ name: string; quantity: { amount: number; unit: string } }>;
}) => ({
  name: 'Test Recipe',
  servings: overrides.servings,
  ingredients: overrides.ingredients,
});

describe('validateServings', () => {
  it('accepts a plain single-serving cocktail', () => {
    expect(
      validateServings(
        recipe({
          ingredients: [
            { name: 'Rye', quantity: { amount: 2, unit: 'oz' } },
            { name: 'Angostura bitters', quantity: { amount: 2, unit: 'dash' } },
          ],
        }),
      ),
    ).toEqual([]);
  });

  it('accepts a one-drop accent per serving at the floor', () => {
    expect(
      validateServings(
        recipe({
          ingredients: [
            { name: 'Gin', quantity: { amount: 2, unit: 'oz' } },
            { name: 'Rose water', quantity: { amount: 1, unit: 'drop' } },
          ],
        }),
      ),
    ).toEqual([]);
  });

  it('accepts a batch accent that stays at one drop per serving', () => {
    expect(
      validateServings(
        recipe({
          servings: 12,
          ingredients: [
            { name: 'Vanilla extract', quantity: { amount: 12, unit: 'drop' } },
            { name: 'Bourbon', quantity: { amount: 48, unit: 'oz' } },
          ],
        }),
      ),
    ).toEqual([]);
  });

  it('fails an ingredient spread thinner than one drop per serving', () => {
    expect(
      validateServings(
        recipe({
          servings: 4,
          ingredients: [
            { name: 'Bourbon', quantity: { amount: 12, unit: 'oz' } },
            { name: 'Absinthe', quantity: { amount: 1, unit: 'drop' } },
          ],
        }),
      ),
    ).toEqual([
      'Recipe "Test Recipe": "Absinthe" (1 drop across 4 servings) comes to 0.013 ml per serving, under the one-drop floor of 0.052 ml — the servings count or the quantity is likely wrong',
    ]);
  });

  it('fails a fully jiggered recipe whose largest pour is under the pour floor', () => {
    expect(
      validateServings(
        recipe({
          servings: 10,
          ingredients: [
            { name: 'Bourbon', quantity: { amount: 3, unit: 'oz' } },
            { name: 'Lemon juice', quantity: { amount: 2, unit: 'oz' } },
          ],
        }),
      ),
    ).toEqual([
      'Recipe "Test Recipe": every ingredient is measured by volume, but the largest pour is "Bourbon" at 9.0 ml (0.3 oz) per serving, under the 10 ml floor — the servings count is likely wrong',
    ]);
  });

  it('skips the pour floor when any ingredient is measured by count or weight', () => {
    expect(
      validateServings(
        recipe({
          servings: 8,
          ingredients: [
            { name: 'Frozen lemonade', quantity: { amount: 1, unit: 'unit' } },
            { name: 'Rum', quantity: { amount: 2, unit: 'unit' } },
          ],
        }),
      ),
    ).toEqual([]);
  });

  it('defaults a missing servings count to one serving', () => {
    expect(
      validateServings(
        recipe({
          ingredients: [{ name: 'Gin', quantity: { amount: 2, unit: 'oz' } }],
        }),
      ),
    ).toEqual([]);
  });
});

describe('findBatchSizedServing', () => {
  it('accepts a normal cocktail', () => {
    expect(
      findBatchSizedServing(
        recipe({
          ingredients: [{ name: 'Gin', quantity: { amount: 2, unit: 'oz' } }],
        }),
      ),
    ).toEqual([]);
  });

  it('accepts a stated-yield communal bowl', () => {
    expect(
      findBatchSizedServing(
        recipe({
          servings: 10,
          ingredients: [{ name: 'Rum', quantity: { amount: 20, unit: 'oz' } }],
        }),
      ),
    ).toEqual([]);
  });

  it('warns on a batch-sized single serving', () => {
    expect(
      findBatchSizedServing(
        recipe({
          ingredients: [
            { name: 'Rum', quantity: { amount: 12, unit: 'oz' } },
            { name: 'Lemon juice', quantity: { amount: 9, unit: 'oz' } },
          ],
        }),
      ),
    ).toEqual([
      'Recipe "Test Recipe" makes 21.0 oz per serving — a communal batch, not a single glass. Set "servings" from the source\'s stated yield if it has one',
    ]);
  });

  it('ignores recipes measured only by count or weight', () => {
    expect(
      findBatchSizedServing(
        recipe({
          ingredients: [
            { name: 'Wine bottle', quantity: { amount: 2, unit: 'bottle' } },
            { name: 'Sugar', quantity: { amount: 200, unit: 'gram' } },
          ],
        }),
      ),
    ).toEqual([]);
  });
});
