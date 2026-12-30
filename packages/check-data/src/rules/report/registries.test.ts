import { describe, expect, it } from 'vitest';
import { corpusOf } from '../../corpus/corpus.ts';
import { duplicateIngredientSlugs, registries } from './registries.ts';

describe('duplicate-ingredient-slugs', () => {
  it('fails on the second file claiming a slug, naming the first', () => {
    const diagnostics = duplicateIngredientSlugs.check(
      corpusOf({
        ingredients: [
          {
            filepath: '/data/ingredients/syrup/dup.json',
            data: { name: 'Dup', type: 'syrup' },
          },
          {
            filepath: '/data/ingredients/other/dup.json',
            data: { name: 'Dup', type: 'other' },
          },
        ],
      }),
    );

    expect(diagnostics.map(({ message }) => message)).toMatchInlineSnapshot(`
      [
        "Duplicate ingredient slug "dup" in /data/ingredients/other/dup.json and /data/ingredients/syrup/dup.json",
      ]
    `);
  });
});

describe('registries', () => {
  it('fails on each registry the run could not read', () => {
    const diagnostics = registries.check(
      corpusOf({
        registryProblems: [
          {
            filepath: '/approved-overlaps.json',
            message:
              'Could not read approved overlaps registry: Unexpected end of JSON input',
          },
        ],
      }),
    );

    expect(diagnostics).toMatchInlineSnapshot(`
      [
        {
          "file": "/approved-overlaps.json",
          "message": "Could not read approved overlaps registry: Unexpected end of JSON input",
          "rule": "registries",
          "severity": "error",
        },
      ]
    `);
  });
});
