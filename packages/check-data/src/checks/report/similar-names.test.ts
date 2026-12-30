import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { corpusOf } from '../../corpus/corpus.ts';
import { PACKAGE_ROOT, REPO_ROOT } from '../../infra/paths.ts';
import {
  approvedOverlapsRegistry,
  similarIngredientNames,
  similarNames,
} from './similar-names.ts';

const dataFile = (relativePath: string) => path.join(PACKAGE_ROOT, relativePath);

describe('approved-overlaps-registry', () => {
  it('warns on an approved name no author, bar or ingredient carries', () => {
    const diagnostics = approvedOverlapsRegistry.check(
      corpusOf({
        approvedOverlaps: {
          author: ['carey jenkins', 'parity ghost author'],
          bar: [],
          ingredient: [],
        },
      }),
    );

    expect(diagnostics).toMatchInlineSnapshot(`
      [
        {
          "message": "Approved overlaps registry: Approved author name "carey jenkins" does not match any known author name",
          "rule": "approved-overlaps-registry",
          "severity": "warn",
        },
        {
          "message": "Approved overlaps registry: Approved author name "parity ghost author" does not match any known author name",
          "rule": "approved-overlaps-registry",
          "severity": "warn",
        },
      ]
    `);
  });
});

describe('similar-names', () => {
  it('warns on two authors one edit apart', () => {
    const diagnostics = similarNames.check(
      corpusOf({
        recipes: [
          {
            filepath: '/data/recipes/one.json',
            data: {
              name: 'One',
              attributions: [{ relation: 'adapted by', source: 'Parity Jonson' }],
            },
          },
          {
            filepath: '/data/recipes/two.json',
            data: {
              name: 'Two',
              attributions: [{ relation: 'recipe author', source: 'Parity Johnson' }],
            },
          },
        ],
      }),
    );

    expect(diagnostics).toMatchInlineSnapshot(`
      [
        {
          "message": "Similar author names — possible misspelling:
      "Parity Jonson" (1 recipe(s)) vs "Parity Johnson" (1 recipe(s))
      Review and standardize spelling. If genuinely different people, this is a false positive.",
          "rule": "similar-names",
          "severity": "warn",
        },
      ]
    `);
  });

  it('warns on two bars one edit apart, naming the casing they are credited under', () => {
    const credited = (filepath: string, source: string) => ({
      filepath,
      data: { name: 'Recipe', attributions: [{ relation: 'bar', source }] },
    });
    const diagnostics = similarNames.check(
      corpusOf({
        recipes: [
          credited('/data/recipes/one.json', 'Parity Saloon'),
          credited('/data/recipes/two.json', 'Parity Salonn'),
        ],
      }),
    );

    expect(diagnostics).toMatchInlineSnapshot(`
      [
        {
          "message": "Similar bar names — possible misspelling:
      "Parity Saloon" (1 recipe(s)) vs "Parity Salonn" (1 recipe(s))
      Review and standardize spelling. If genuinely different bars, this is a false positive.",
          "rule": "similar-names",
          "severity": "warn",
        },
      ]
    `);
  });

  it('stays quiet about a pair the registry approves', () => {
    const diagnostics = similarNames.check(
      corpusOf({
        recipes: [
          {
            filepath: '/data/recipes/one.json',
            data: {
              name: 'One',
              attributions: [{ relation: 'adapted by', source: 'Parity Jonson' }],
            },
          },
          {
            filepath: '/data/recipes/two.json',
            data: {
              name: 'Two',
              attributions: [{ relation: 'adapted by', source: 'Parity Johnson' }],
            },
          },
        ],
        approvedOverlaps: {
          author: ['parity jonson', 'parity johnson'],
          bar: [],
          ingredient: [],
        },
      }),
    );

    expect(diagnostics).toEqual([]);
  });
});

describe('similar-ingredient-names', () => {
  it('fails on two ingredient names one edit apart', () => {
    const diagnostics = similarIngredientNames.check(
      corpusOf({
        ingredients: [
          {
            filepath: dataFile('data/ingredients/syrup/parity-grenadine.json'),
            data: { name: 'Parity grenadine', type: 'syrup' },
          },
          {
            filepath: dataFile('data/ingredients/syrup/parity-grenadina.json'),
            data: { name: 'Parity grenadina', type: 'syrup' },
          },
        ],
      }),
    );

    expect(
      diagnostics.map((diagnostic) => ({
        ...diagnostic,
        file: path.relative(REPO_ROOT, diagnostic.file ?? ''),
      })),
    ).toMatchInlineSnapshot(`
      [
        {
          "file": "data/data/ingredients/syrup/parity-grenadine.json",
          "message": "Similar ingredient names — possible misspelling: "Parity grenadine" (data/data/ingredients/syrup/parity-grenadine.json) vs "Parity grenadina" (data/data/ingredients/syrup/parity-grenadina.json). Review and standardize spelling. If genuinely different ingredients, register both names in the "ingredient" list of data/approved-overlaps.json to allow this overlap.",
          "rule": "similar-ingredient-names",
          "severity": "error",
        },
      ]
    `);
  });

  it('accepts a pair the registry lists', () => {
    const diagnostics = similarIngredientNames.check(
      corpusOf({
        ingredients: [
          {
            filepath: dataFile('data/ingredients/syrup/parity-grenadine.json'),
            data: { name: 'Parity grenadine', type: 'syrup' },
          },
          {
            filepath: dataFile('data/ingredients/syrup/parity-grenadina.json'),
            data: { name: 'Parity grenadina', type: 'syrup' },
          },
        ],
        approvedOverlaps: {
          author: [],
          bar: [],
          ingredient: ['parity grenadine', 'parity grenadina'],
        },
      }),
    );

    expect(diagnostics).toEqual([]);
  });
});
