import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { corpusOf } from '../../corpus/corpus.ts';
import type { DataFile } from '../../corpus/data-file.ts';
import type { Fix } from '../../engine/fix.ts';
import type { Diagnostic } from '../../infra/diagnostic.ts';
import { PACKAGE_ROOT } from '../../infra/paths.ts';
import {
  canonicalNames,
  categoryParents,
  categoryReferences,
  ingredientCategories,
  ingredientOrder,
} from './canonicalization.ts';

const data = (relativePath: string) => path.join(PACKAGE_ROOT, 'data', relativePath);
const ounce = (amount: number) => ({ amount, unit: 'oz' });

const sour = {
  kind: 'recipe',
  filepath: data('recipes/youtube-channel/anders-erickson/parity-sour.json'),
  data: {
    name: 'Parity Sour',
    ingredients: [
      { name: 'lime juice', type: 'juice', quantity: ounce(0.75) },
      { name: 'Mezcal', type: 'spirit', quantity: ounce(1.5) },
    ],
  },
} as const satisfies DataFile;

const corpus = corpusOf({
  files: [sour],
  ingredients: [
    {
      filepath: data('ingredients/juice/lime-juice.json'),
      data: { name: 'Lime juice', type: 'juice', categories: ['parfait amour'] },
    },
  ],
  categories: [
    {
      filepath: data('categories/mezcal.json'),
      data: { name: 'Mezcal', categoryType: 'spirit' },
    },
    {
      filepath: data('categories/parfait-amour.json'),
      data: { name: 'Parfait Amour', categoryType: 'liqueur', parents: ['mezcal'] },
    },
  ],
});

/** The fixes of the diagnostics, applied in order to one file, the way a pass composes them. */
function applied(
  diagnostics: readonly Diagnostic[],
  file: DataFile,
): DataFile | undefined {
  const fixes = diagnostics.flatMap((diagnostic): Fix[] =>
    diagnostic.severity === 'error' && diagnostic.fix ? [diagnostic.fix] : [],
  );
  return fixes.reduce<DataFile | undefined>(
    (current, fix) => (current && fix.op === 'update' ? fix.apply(current) : current),
    file,
  );
}

describe('canonicalization', () => {
  it('flips a line naming a category to type "category"', () => {
    const diagnostics = categoryReferences.check(corpus);

    expect(diagnostics.map(({ message }) => message)).toMatchInlineSnapshot(`
      [
        "Fixing "Mezcal" in parity-sour.json: type "spirit" → "category"",
      ]
    `);
    expect(applied(diagnostics, sour)).toMatchObject({
      data: { ingredients: [{ type: 'juice' }, { name: 'Mezcal', type: 'category' }] },
    });
  });

  it('spells every line the way its ingredient file does', () => {
    const diagnostics = canonicalNames.check(corpus);

    expect(diagnostics.map(({ message }) => message)).toMatchInlineSnapshot(`
      [
        "Fixing "lime juice" → "Lime juice" in parity-sour.json",
      ]
    `);
    expect(applied(diagnostics, sour)).toMatchObject({
      data: { ingredients: [{ name: 'Lime juice' }, { name: 'Mezcal' }] },
    });
  });

  it('spells the categories of an ingredient file and the parents of a category', () => {
    expect(
      [...ingredientCategories.check(corpus), ...categoryParents.check(corpus)].map(
        ({ message }) => message,
      ),
    ).toMatchInlineSnapshot(`
      [
        "Fixing category "parfait amour" → "Parfait Amour" in lime-juice.json",
        "Fixing parent "mezcal" → "Mezcal" in parfait-amour.json",
      ]
    `);
  });

  it('sorts a recipe to the display order, quietly, on the lines as the pass left them', () => {
    const flipped = {
      ...sour,
      data: {
        ...sour.data,
        ingredients: [
          { name: 'Mezcal', type: 'category', quantity: ounce(1.5) },
          { name: 'lime juice', type: 'juice', quantity: ounce(0.75) },
        ],
      },
    } as const satisfies DataFile;
    const flippedCorpus = corpusOf({ ...corpus, files: [flipped], recipes: [] });
    const diagnostics = [
      ...canonicalNames.check(flippedCorpus),
      ...ingredientOrder.check(flippedCorpus),
    ];

    expect(diagnostics.at(-1)).toMatchObject({
      rule: 'ingredient-order',
      fix: { op: 'update', quiet: true },
    });
    expect(applied(diagnostics, flipped)).toMatchObject({
      data: {
        ingredients: [
          { name: 'Lime juice', type: 'juice' },
          { name: 'Mezcal', type: 'category' },
        ],
      },
    });
  });
});
