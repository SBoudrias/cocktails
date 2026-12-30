import { describe, expect, it } from 'vitest';
import { corpusOf } from '../../corpus/corpus.ts';
import { barCasing } from './bar-casing.ts';

const credited = (filepath: string, source: string) => ({
  filepath,
  data: {
    name: 'Recipe',
    attributions: [{ relation: 'bar', source }],
  },
});

describe('bar-casing', () => {
  it('fails when one bar is credited under two casings', () => {
    const diagnostics = barCasing.check(
      corpusOf({
        recipes: [
          credited('/data/recipes/one.json', 'Parity Bar'),
          credited('/data/recipes/two.json', 'parity bar'),
        ],
      }),
    );

    expect(diagnostics).toMatchInlineSnapshot(`
      [
        {
          "file": "/data/recipes/one.json",
          "message": "Bar name has inconsistent casing: "Parity Bar" in 1 file(s), "parity bar" in 1 file(s)",
          "rule": "bar-casing",
          "severity": "error",
        },
      ]
    `);
  });

  it('accepts one casing credited by any number of recipes', () => {
    const diagnostics = barCasing.check(
      corpusOf({
        recipes: [
          credited('/data/recipes/one.json', 'Parity Bar'),
          credited('/data/recipes/two.json', 'Parity Bar'),
        ],
      }),
    );

    expect(diagnostics).toEqual([]);
  });
});
