import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { corpusOf } from '../../corpus/corpus.ts';
import { PACKAGE_ROOT, REPO_ROOT } from '../../infra/paths.ts';
import { redundantCategories } from './redundant-categories.ts';

const categoryFile = (slug: string) =>
  path.join(PACKAGE_ROOT, `data/categories/${slug}.json`);

describe('redundant-categories', () => {
  it('warns on the same product under two names, one a generic class away', () => {
    const diagnostics = redundantCategories.check(
      corpusOf({
        categories: [
          {
            filepath: categoryFile('parity-cordial'),
            data: { name: 'Parity cordial', categoryType: 'liqueur' },
          },
          {
            filepath: categoryFile('parity-cordial-liqueur'),
            data: { name: 'Parity cordial liqueur', categoryType: 'liqueur' },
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
          "file": "data/data/categories/parity-cordial.json",
          "message": "Similar category names — possible duplicate:
      "Parity cordial" (data/data/categories/parity-cordial.json) vs "Parity cordial liqueur" (data/data/categories/parity-cordial-liqueur.json).
      Both are liqueur categories. Merge them into one, or — for a generic parent grouping substitution-friendly variants (e.g. "Falernum" → "Falernum liqueur") — declare the relationship with "parents".",
          "rule": "redundant-categories",
          "severity": "warn",
        },
      ]
    `);
  });

  it('accepts the pair when the generic parent declares the child', () => {
    const diagnostics = redundantCategories.check(
      corpusOf({
        categories: [
          {
            filepath: categoryFile('parity-cordial'),
            data: { name: 'Parity cordial', categoryType: 'liqueur' },
          },
          {
            filepath: categoryFile('parity-cordial-liqueur'),
            data: {
              name: 'Parity cordial liqueur',
              categoryType: 'liqueur',
              parents: ['Parity cordial'],
            },
          },
        ],
      }),
    );

    expect(diagnostics).toEqual([]);
  });
});
