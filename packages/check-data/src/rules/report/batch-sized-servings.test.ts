import { describe, expect, it } from 'vitest';
import { corpusOf } from '../../corpus/corpus.ts';
import { batchSizedServings } from './batch-sized-servings.ts';

const ounce = (amount: number) => ({ amount, unit: 'oz' });

describe('batch-sized-servings', () => {
  it('warns on a recipe whose single serving is a communal bowl', () => {
    const diagnostics = batchSizedServings.check(
      corpusOf({
        recipes: [
          {
            filepath: '/data/recipes/punch.json',
            data: {
              name: 'Punch',
              ingredients: [
                {
                  name: 'Jamaican rum (moderately aged)',
                  type: 'category',
                  quantity: ounce(25),
                },
                { name: 'Lime juice', type: 'juice', quantity: ounce(8) },
              ],
            },
          },
        ],
      }),
    );

    expect(diagnostics).toMatchInlineSnapshot(`
      [
        {
          "file": "/data/recipes/punch.json",
          "message": "Recipe "Punch" makes 33.0 oz per serving — a communal batch, not a single glass. Set "servings" from the source's stated yield if it has one (punch.json)",
          "rule": "batch-sized-servings",
          "severity": "warn",
        },
      ]
    `);
  });

  it('reads a recipe with its stated servings as a glass each', () => {
    const diagnostics = batchSizedServings.check(
      corpusOf({
        recipes: [
          {
            filepath: '/data/recipes/punch.json',
            data: {
              name: 'Punch',
              servings: 12,
              ingredients: [
                {
                  name: 'Jamaican rum (moderately aged)',
                  type: 'category',
                  quantity: ounce(25),
                },
                { name: 'Lime juice', type: 'juice', quantity: ounce(8) },
              ],
            },
          },
        ],
      }),
    );

    expect(diagnostics).toEqual([]);
  });
});
