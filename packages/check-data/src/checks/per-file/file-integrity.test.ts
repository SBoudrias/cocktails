import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { corpusOf } from '../../corpus/corpus.ts';
import { PACKAGE_ROOT } from '../../infra/paths.ts';
import {
  fileName,
  ingredientFolder,
  schemaPath,
  schemaValidity,
} from './file-integrity.ts';

const data = (relativePath: string) => path.join(PACKAGE_ROOT, 'data', relativePath);

describe('schema', () => {
  it('fails on every file a rule cannot read, and only on those', () => {
    const diagnostics = schemaValidity.check(
      corpusOf({
        recipes: [{ filepath: data('recipes/pour.json'), data: { name: 'Pour' } }],
        files: [
          {
            kind: 'invalid',
            filepath: '/data/authors/broken.json',
            problem: { reason: 'json', error: 'Unexpected end of JSON input' },
          },
          {
            kind: 'invalid',
            filepath: '/data/authors/bare.json',
            problem: { reason: 'no-schema' },
          },
          {
            kind: 'invalid',
            filepath: '/data/authors/odd.json',
            problem: {
              reason: 'unknown-schema',
              schema: '../../schemas/odd.schema.json',
            },
          },
          {
            kind: 'invalid',
            filepath: '/data/recipes/sideways.json',
            problem: {
              reason: 'schema',
              errors: [
                {
                  instancePath: '/served_on',
                  schemaPath: '#/properties/served_on/enum',
                  keyword: 'enum',
                  params: {},
                },
              ],
            },
          },
        ],
      }),
    );

    expect(diagnostics.map(({ message }) => message)).toMatchInlineSnapshot(`
      [
        "Invalid JSON in /data/authors/broken.json Unexpected end of JSON input",
        "$schema not defined in /data/authors/bare.json",
        "Schema not found for /data/authors/odd.json at ../../schemas/odd.schema.json",
        "Validation failed for /data/recipes/sideways.json",
      ]
    `);
    expect(diagnostics.at(-1)).toMatchObject({
      schemaErrors: [{ instancePath: '/served_on' }],
    });
  });
});

describe('schema-path', () => {
  it('points $schema at the schema relative to the file, and leaves a right one alone', () => {
    const highball = {
      kind: 'recipe',
      filepath: data('recipes/youtube-channel/anders-erickson/highball.json'),
      data: { $schema: '../../schemas/recipe.schema.json', name: 'Highball' },
    } as const;
    const diagnostics = schemaPath.check(
      corpusOf({
        files: [highball],
        authors: [
          {
            filepath: data('authors/ada.json'),
            data: { $schema: '../../schemas/author.schema.json', name: 'Ada' },
          },
        ],
      }),
    );

    expect(diagnostics.map(({ message }) => message)).toMatchInlineSnapshot(`
      [
        "Fixing $schema in highball.json: "../../schemas/recipe.schema.json" → "../../../../schemas/recipe.schema.json"",
      ]
    `);
    const fix = diagnostics[0]?.severity === 'error' ? diagnostics[0].fix : undefined;
    expect(fix?.op === 'update' && fix.apply(highball)).toMatchObject({
      data: { $schema: '../../../../schemas/recipe.schema.json', name: 'Highball' },
    });
  });
});

describe('file-name', () => {
  it('renames a file to its slug, except a source, a bar, or onto an existing file', () => {
    const diagnostics = fileName.check(
      corpusOf({
        recipes: [
          {
            filepath: data('recipes/book/tiki/not-the-slug.json'),
            data: { name: 'Parity Fizz' },
          },
          { filepath: data('recipes/book/tiki/stale.json'), data: { name: 'Pour' } },
          { filepath: data('recipes/book/tiki/pour.json'), data: { name: 'Pour' } },
        ],
        bars: [
          { filepath: data('bars/francine-paris.json'), data: { name: 'Francine' } },
        ],
        sources: [
          { filepath: data('recipes/book/tiki/_source.json'), data: { name: 'Tiki' } },
        ],
      }),
    );

    expect(diagnostics.map(({ message }) => message)).toMatchInlineSnapshot(`
      [
        "Renaming not-the-slug.json to parity-fizz.json",
        "Cannot rename stale.json to pour.json: a file already exists there",
      ]
    `);
    expect(diagnostics[0]).toMatchObject({
      fix: { op: 'move', to: data('recipes/book/tiki/parity-fizz.json') },
    });
    expect(diagnostics[1]).not.toHaveProperty('fix');
  });
});

describe('ingredient-folder', () => {
  it('moves an ingredient file to its type folder and fails on a category slug', () => {
    const diagnostics = ingredientFolder.check(
      corpusOf({
        ingredients: [
          {
            filepath: data('ingredients/other/gardenia-mix.json'),
            data: { name: 'Gardenia mix', type: 'syrup' },
          },
          {
            filepath: data('ingredients/other/falernum.json'),
            data: { name: 'Falernum', type: 'other' },
          },
        ],
        categories: [
          { filepath: data('categories/falernum.json'), data: { name: 'Falernum' } },
        ],
      }),
    );

    expect(diagnostics.map(({ message }) => message)).toMatchInlineSnapshot(`
      [
        "Moving "gardenia-mix.json" from "other/" to "syrup/"",
        "Ingredient "Falernum" duplicates category "falernum". Remove the ingredient file and use type: "category" in recipes instead.",
      ]
    `);
    expect(diagnostics[0]).toMatchObject({
      fix: { op: 'move', to: data('ingredients/syrup/gardenia-mix.json') },
    });
  });
});
