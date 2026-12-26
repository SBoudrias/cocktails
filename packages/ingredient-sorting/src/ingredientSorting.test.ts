import * as fc from 'fast-check';
import { describe, it, expect } from 'vitest';
import {
  APPLICATION_PRIORITIES,
  INGREDIENT_PRIORITIES,
  type SortableIngredient,
  UNIT_PRIORITIES,
  compareIngredients,
} from './ingredientSorting.ts';

function createTestIngredient(
  partial: Omit<Partial<SortableIngredient>, 'quantity'> & {
    quantity?: { amount?: number; unit?: string };
  } = {},
): SortableIngredient {
  return {
    type: partial.type ?? 'spirit',
    categoryType: partial.categoryType,
    quantity: {
      amount: partial.quantity?.amount ?? 1,
      unit: partial.quantity?.unit ?? 'oz',
    },
    technique: partial.technique,
  };
}

describe('compareIngredients', () => {
  it('should sort ingredients by unit priority', () => {
    const ingredients = [
      createTestIngredient({ quantity: { unit: 'unit' } }),
      createTestIngredient({ quantity: { unit: 'drop' } }),
      createTestIngredient({ quantity: { unit: 'tsp' } }),
      createTestIngredient({ quantity: { unit: 'ml' } }),
      createTestIngredient({ quantity: { unit: 'spray' } }),
      createTestIngredient({ quantity: { unit: 'dash' } }),
      createTestIngredient({ quantity: { unit: 'tbsp' } }),
      createTestIngredient({ quantity: { unit: 'oz' } }),
      createTestIngredient({ quantity: { unit: 'gram' } }),
      createTestIngredient({ quantity: { unit: 'pinch' } }),
      createTestIngredient({ quantity: { unit: 'bottle' } }),
    ];

    const result = ingredients.toSorted(compareIngredients);

    expect(result).toEqual([
      createTestIngredient({ quantity: { unit: 'unit' } }),
      createTestIngredient({ quantity: { unit: 'spray' } }),
      createTestIngredient({ quantity: { unit: 'drop' } }),
      createTestIngredient({ quantity: { unit: 'dash' } }),
      createTestIngredient({ quantity: { unit: 'gram' } }),
      createTestIngredient({ quantity: { unit: 'ml' } }),
      createTestIngredient({ quantity: { unit: 'tsp' } }),
      createTestIngredient({ quantity: { unit: 'tbsp' } }),
      createTestIngredient({ quantity: { unit: 'oz' } }),
      createTestIngredient({ quantity: { unit: 'pinch' } }),
      createTestIngredient({ quantity: { unit: 'bottle' } }),
    ]);
  });

  it('should sort ingredients by ingredient priority', () => {
    const ingredients = [
      createTestIngredient({ type: 'soda' }),
      createTestIngredient({ type: 'liqueur' }),
      createTestIngredient({ type: 'juice' }),
    ];

    const result = ingredients.toSorted(compareIngredients);

    expect(result).toEqual([
      createTestIngredient({ type: 'juice' }),
      createTestIngredient({ type: 'liqueur' }),
      createTestIngredient({ type: 'soda' }),
    ]);
  });

  it('should sort ingredients by quantity', () => {
    const ingredients = [
      createTestIngredient({ quantity: { amount: 1, unit: 'oz' } }),
      createTestIngredient({ quantity: { amount: 2, unit: 'oz' } }),
      createTestIngredient({ quantity: { amount: 1, unit: 'oz' } }),
    ];

    const result = ingredients.toSorted(compareIngredients);

    expect(result).toEqual([
      createTestIngredient({ quantity: { amount: 1, unit: 'oz' } }),
      createTestIngredient({ quantity: { amount: 1, unit: 'oz' } }),
      createTestIngredient({ quantity: { amount: 2, unit: 'oz' } }),
    ]);
  });

  describe('application techniques', () => {
    it('should sort rinse first', () => {
      const ingredients = [
        createTestIngredient(),
        createTestIngredient({
          type: 'bitter',
          quantity: { amount: 1, unit: 'dash' },
          technique: { technique: 'application', method: 'rinse' },
        }),
        createTestIngredient({ type: 'juice' }),
      ];

      const result = ingredients.toSorted(compareIngredients);

      expect(result[0]).toEqual(
        createTestIngredient({
          type: 'bitter',
          quantity: { amount: 1, unit: 'dash' },
          technique: { technique: 'application', method: 'rinse' },
        }),
      );
    });

    it('should sort float last', () => {
      const ingredients = [
        createTestIngredient(),
        createTestIngredient({
          type: 'bitter',
          quantity: { amount: 1, unit: 'dash' },
          technique: { technique: 'application', method: 'float' },
        }),
        createTestIngredient({ type: 'juice' }),
      ];

      const result = ingredients.toSorted(compareIngredients);

      expect(result.at(-1)).toEqual(
        createTestIngredient({
          type: 'bitter',
          quantity: { amount: 1, unit: 'dash' },
          technique: { technique: 'application', method: 'float' },
        }),
      );
    });

    it('should sort top after float', () => {
      const result = [
        createTestIngredient({
          type: 'bitter',
          technique: { technique: 'application', method: 'float' },
        }),
        createTestIngredient(),
        createTestIngredient({
          type: 'bitter',
          technique: { technique: 'application', method: 'top' },
        }),
        createTestIngredient({
          type: 'bitter',
          technique: { technique: 'application', method: 'rinse' },
        }),
      ].toSorted(compareIngredients);

      expect(result).toEqual([
        createTestIngredient({
          type: 'bitter',
          technique: { technique: 'application', method: 'rinse' },
        }),
        createTestIngredient(),
        createTestIngredient({
          type: 'bitter',
          technique: { technique: 'application', method: 'float' },
        }),
        createTestIngredient({
          type: 'bitter',
          technique: { technique: 'application', method: 'top' },
        }),
      ]);
    });

    it('should handle ingredients with multiple techniques', () => {
      const result = [
        createTestIngredient(),
        createTestIngredient({
          type: 'bitter',
          quantity: { amount: 1, unit: 'dash' },
          technique: [
            { technique: 'muddled' },
            { technique: 'application', method: 'float' },
          ],
        }),
        createTestIngredient({ type: 'juice' }),
      ].toSorted(compareIngredients);

      expect(result.at(-1)).toEqual(
        createTestIngredient({
          type: 'bitter',
          quantity: { amount: 1, unit: 'dash' },
          technique: [
            { technique: 'muddled' },
            { technique: 'application', method: 'float' },
          ],
        }),
      );
    });

    it('should handle ingredients without application technique normally', () => {
      const result = [
        createTestIngredient({
          type: 'bitter',
          quantity: { amount: 1, unit: 'dash' },
          technique: { technique: 'muddled' },
        }),
        createTestIngredient({ type: 'juice' }),
        createTestIngredient(),
      ].toSorted(compareIngredients);

      expect(result).toEqual([
        createTestIngredient({
          type: 'bitter',
          quantity: { amount: 1, unit: 'dash' },
          technique: { technique: 'muddled' },
        }),
        createTestIngredient({ type: 'juice' }),
        createTestIngredient(),
      ]);
    });

    it('should handle complete sorting order with all application techniques', () => {
      const result = [
        createTestIngredient({ quantity: { amount: 2, unit: 'oz' } }),
        createTestIngredient({
          type: 'bitter',
          quantity: { amount: 1, unit: 'bottle' },
          technique: { technique: 'application', method: 'float' },
        }),
        createTestIngredient({ type: 'juice' }),
        createTestIngredient({
          type: 'bitter',
          quantity: { amount: 2, unit: 'dash' },
          technique: { technique: 'application', method: 'top' },
        }),
        createTestIngredient({ type: 'syrup', quantity: { amount: 0.5, unit: 'oz' } }),
        createTestIngredient({
          type: 'bitter',
          quantity: { amount: 1, unit: 'dash' },
          technique: { technique: 'application', method: 'rinse' },
        }),
      ].toSorted(compareIngredients);

      const resultMethods = result.map((r) => {
        const technique = r.technique;
        if (Array.isArray(technique)) {
          const appTechnique = technique.find((t) => t.technique === 'application');
          return appTechnique && 'method' in appTechnique ? appTechnique.method : 'none';
        }
        return technique && 'method' in technique ? technique.method : 'none';
      });
      expect(resultMethods).toEqual(['rinse', 'none', 'none', 'none', 'float', 'top']);
    });
  });

  it('should sort categories by their categoryType against other ingredients', () => {
    const ingredients = [
      createTestIngredient({ type: 'spirit' }),
      createTestIngredient({ type: 'category', categoryType: 'juice' }),
      createTestIngredient({ type: 'soda' }),
      createTestIngredient({ type: 'category', categoryType: 'spirit' }),
      createTestIngredient({ type: 'juice' }),
      createTestIngredient({ type: 'category' }), // no categoryType, defaults to 'category'
    ];

    const result = ingredients.toSorted(compareIngredients);

    expect(result).toEqual([
      createTestIngredient({ type: 'category', categoryType: 'juice' }),
      createTestIngredient({ type: 'juice' }),
      createTestIngredient({ type: 'spirit' }),
      createTestIngredient({ type: 'category', categoryType: 'spirit' }),
      createTestIngredient({ type: 'category' }),
      createTestIngredient({ type: 'soda' }),
    ]);
  });
});

describe('compareIngredients properties', () => {
  // Every known unit, type and application method, plus unknown ones that
  // hit the fallback priorities; imperial and metric amounts mix so the ml
  // conversion decides ties.
  const technique = fc.oneof(
    fc.constantFrom(...Object.keys(APPLICATION_PRIORITIES), 'garnish').map((method) => ({
      technique: 'application',
      method,
    })),
    fc.constantFrom('shaken', 'muddled').map((name) => ({ technique: name })),
  );
  const ingredient: fc.Arbitrary<SortableIngredient> = fc.record(
    {
      type: fc.constantFrom(...Object.keys(INGREDIENT_PRIORITIES), 'unknown-type'),
      categoryType: fc.constantFrom(...Object.keys(INGREDIENT_PRIORITIES)),
      quantity: fc.record({
        amount: fc.double({ min: 0, max: 1000, noNaN: true }),
        unit: fc.constantFrom(...Object.keys(UNIT_PRIORITIES), 'unknown-unit'),
      }),
      technique: fc.oneof(technique, fc.array(technique, { maxLength: 3 })),
    },
    { requiredKeys: ['type', 'quantity'] },
  );

  // Invariant: the comparator is antisymmetric — a sorts before b exactly
  // when b sorts after a — so no two lines can each claim to go first.
  // (Compared as booleans: a tie is 0 one way and -0 the other.)
  it('is antisymmetric', async () => {
    await fc.assert(
      fc.property(ingredient, ingredient, (a, b) => {
        expect(compareIngredients(a, b) < 0).toBe(compareIngredients(b, a) > 0);
        expect(compareIngredients(a, b) > 0).toBe(compareIngredients(b, a) < 0);
      }),
    );
  });

  // Invariant: the comparator is transitive — if a goes no later than b and
  // b no later than c, a goes no later than c — so sorting has one answer.
  it('is transitive', async () => {
    await fc.assert(
      // fast-check 5 hands the predicate an execution context after the
      // generated values, so the lines are named rather than a rest tuple.
      fc.property(ingredient, ingredient, ingredient, (a, b, c) => {
        const [first, second, third] = [a, b, c].toSorted(compareIngredients);
        expect(compareIngredients(first!, second!)).toBeLessThanOrEqual(0);
        expect(compareIngredients(second!, third!)).toBeLessThanOrEqual(0);
        expect(compareIngredients(first!, third!)).toBeLessThanOrEqual(0);
      }),
    );
  });

  // Invariant: the canonical order doesn't depend on the order a recipe file
  // lists its lines in (up to lines that tie), so check-data's auto-sort
  // settles in one pass instead of rewriting files back and forth.
  it('sorts any shuffle of the same lines into the same order', async () => {
    await fc.assert(
      fc.property(
        fc
          .array(ingredient, { maxLength: 10 })
          .chain((lines) =>
            fc.tuple(
              fc.constant(lines),
              fc.shuffledSubarray(lines, { minLength: lines.length }),
            ),
          ),
        ([lines, shuffled]) => {
          const sorted = lines.toSorted(compareIngredients);
          const sortedShuffle = shuffled.toSorted(compareIngredients);
          for (const [index, line] of sorted.entries()) {
            expect(compareIngredients(line, sortedShuffle[index]!)).toBe(0);
          }
        },
      ),
    );
  });
});
