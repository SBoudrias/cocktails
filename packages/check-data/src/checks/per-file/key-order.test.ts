import { describe, expect, it } from 'vitest';
import { corpusOf } from '../../corpus/corpus.ts';
import { keyOrder } from './key-order.ts';

/** Puts `$schema` and `name` first, the way a schema formatter would. */
const formatKeys = (data: unknown) =>
  typeof data === 'object' && data !== null
    ? Object.fromEntries(
        Object.entries(data).toSorted(
          ([a], [b]) => Number(b === 'name') - Number(a === 'name'),
        ),
      )
    : data;

describe('key-order', () => {
  it('rewrites, quietly, only a file whose keys drift from the schema order', () => {
    const diagnostics = keyOrder.check(
      corpusOf({
        formatKeys,
        ingredients: [
          {
            filepath: '/data/ingredients/syrup/orgeat.json',
            data: { type: 'syrup', name: 'Orgeat' },
          },
          {
            filepath: '/data/ingredients/syrup/falernum.json',
            data: { name: 'Falernum', type: 'syrup' },
          },
        ],
      }),
    );

    expect(diagnostics).toMatchObject([
      {
        rule: 'key-order',
        file: '/data/ingredients/syrup/orgeat.json',
        fix: { op: 'update', quiet: true },
      },
    ]);
  });
});
