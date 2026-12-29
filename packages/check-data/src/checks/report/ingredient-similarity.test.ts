import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { findSimilarIngredientPairs } from './ingredient-similarity.ts';
import { areSimilarNames } from './name-similarity.ts';

/** Orders two strings by code unit: a plain `<` / `>` compare, 0 when equal. */
function byCodeUnit(a: string, b: string): number {
  if (a === b) {
    return 0;
  }
  return a < b ? -1 : 1;
}

describe('findSimilarIngredientPairs', () => {
  it('finds pairs that differ by a single letter', () => {
    expect(findSimilarIngredientPairs(['Solo 1971 Mezcal', 'Yola 1971 Mezcal'])).toEqual([
      { a: 'Solo 1971 Mezcal', b: 'Yola 1971 Mezcal' },
    ]);
  });

  it('finds singular/plural pairs', () => {
    expect(findSimilarIngredientPairs(['Grape', 'Grapes'])).toEqual([
      { a: 'Grape', b: 'Grapes' },
    ]);
  });

  it('ignores age statements that only differ by digits', () => {
    expect(findSimilarIngredientPairs(['El Dorado 15 Year', 'El Dorado 5 Year'])).toEqual(
      [],
    );
    expect(findSimilarIngredientPairs(['Zacapa 23', 'Zacapa XO'])).toEqual([]);
  });

  it('finds pairs where digits are stripped and names differ by a letter', () => {
    expect(
      findSimilarIngredientPairs(['Wild Turkey 101 Rye', 'Wild Turkey Rye']),
    ).toEqual([{ a: 'Wild Turkey Rye', b: 'Wild Turkey 101 Rye' }]);
    expect(
      findSimilarIngredientPairs(['Pierre Ferrand 1840 Cognac', 'Pierre Ferrand Cognac']),
    ).toEqual([{ a: 'Pierre Ferrand Cognac', b: 'Pierre Ferrand 1840 Cognac' }]);
  });

  it('finds pairs across different name lengths', () => {
    const pairs = findSimilarIngredientPairs([
      'Coconut milk',
      'coconut oil',
      'coconut mix',
    ]);
    const normalized = pairs
      .map(({ a, b }) => [a, b].toSorted(byCodeUnit))
      .toSorted((a, b) => byCodeUnit(a.join(','), b.join(',')));
    expect(normalized).toEqual([
      ['Coconut milk', 'coconut mix'],
      ['Coconut milk', 'coconut oil'],
      ['coconut mix', 'coconut oil'],
    ]);
  });

  it('does not flag identical names', () => {
    expect(findSimilarIngredientPairs(['Coconut milk', 'Coconut milk'])).toEqual([]);
  });

  it('does not flag clearly different names', () => {
    expect(findSimilarIngredientPairs(['Hemingway', 'Smugglers Cove'])).toEqual([]);
  });

  it('does not flag very short names (below min length guard)', () => {
    expect(findSimilarIngredientPairs(['Bob', 'Rob'])).toEqual([]);
  });

  it('handles a large list efficiently', () => {
    const names = Array.from({ length: 1000 }, (_, i) => `Ingredient ${i}`);
    const pairs = findSimilarIngredientPairs(names);
    expect(pairs).toEqual([]);
  });
});

describe('findSimilarIngredientPairs properties', () => {
  // Short names over a tiny alphabet with digits, so near-misspellings,
  // digit-only differences and duplicate names all come up.
  const ingredientName = fc.string({
    unit: fc.constantFrom('a', 'b', 'A', ' ', '1', '2'),
    minLength: 3,
    maxLength: 9,
  });

  const pairKey = (a: string, b: string) => [a, b].toSorted(byCodeUnit).join('\u0000');

  // Invariant: bucketing names by digit-stripped length only skips pairs that
  // cannot be similar — the result is exactly the brute-force scan of every
  // pair, compared with their digits stripped.
  it('finds the same pairs as comparing every pair', async () => {
    const stripDigits = (name: string) =>
      name.toLowerCase().replaceAll(/\d+/g, '').trim();

    await fc.assert(
      fc.property(fc.array(ingredientName, { maxLength: 20 }), (names) => {
        const expected = names.flatMap((a, i) =>
          names
            .slice(i + 1)
            .filter((b) => areSimilarNames(stripDigits(a), stripDigits(b)))
            .map((b) => pairKey(a, b)),
        );

        const actual = findSimilarIngredientPairs(names).map(({ a, b }) => pairKey(a, b));

        expect(actual.toSorted()).toEqual(expected.toSorted());
      }),
    );
  });
});
