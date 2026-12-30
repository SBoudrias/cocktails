import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { corpusOf } from '../../corpus/corpus.ts';
import { PACKAGE_ROOT } from '../../infra/paths.ts';
import { metadataStubs } from './metadata-creation.ts';

const data = (relativePath: string) => path.join(PACKAGE_ROOT, 'data', relativePath);
const ounce = (amount: number) => ({ amount, unit: 'oz' });

describe('metadata-stubs', () => {
  it('creates one stub per untracked name, for review, reading lines as canonicalized', () => {
    const diagnostics = metadataStubs.check(
      corpusOf({
        recipes: [
          {
            filepath: data('recipes/book/tiki/stubbed.json'),
            data: {
              name: 'Stubbed',
              ingredients: [
                { name: 'Ghost Syrup', type: 'syrup', quantity: ounce(0.5) },
                { name: 'Ghost Category', type: 'category', quantity: ounce(1) },
                { name: 'mezcal', type: 'spirit', quantity: ounce(1) },
                { name: 'Orgeat', type: 'liqueur', quantity: ounce(0.5) },
              ],
            },
          },
          {
            filepath: data('recipes/book/tiki/twice.json'),
            data: {
              name: 'Twice',
              ingredients: [{ name: 'Ghost Syrup', type: 'syrup', quantity: ounce(1) }],
            },
          },
        ],
        ingredients: [
          {
            filepath: data('ingredients/syrup/orgeat.json'),
            data: { name: 'Orgeat', type: 'syrup' },
          },
        ],
        categories: [
          {
            filepath: data('categories/mezcal.json'),
            data: { name: 'Mezcal', categoryType: 'spirit', parents: ['Ghost Parent'] },
          },
        ],
      }),
    );

    expect(diagnostics.map(({ message }) => message.replace(PACKAGE_ROOT, '<data>')))
      .toMatchInlineSnapshot(`
      [
        "Created <data>/data/ingredients/syrup/ghost-syrup.json - review and add details if needed",
        "Created <data>/data/categories/ghost-category.json - review and set categoryType",
        "Ingredient "Orgeat" in stubbed.json has type "liqueur" but the ingredient file is in folder "syrup". Use type: "syrup" in the recipe.",
        "Created <data>/data/categories/ghost-parent.json - review and set categoryType",
      ]
    `);
    expect(diagnostics[0]).toMatchObject({
      review: true,
      fix: {
        op: 'create',
        path: data('ingredients/syrup/ghost-syrup.json'),
        data: {
          $schema: '../../../schemas/ingredient.schema.json',
          name: 'Ghost Syrup',
          type: 'syrup',
        },
      },
    });
    expect(diagnostics[1]).toMatchObject({
      fix: {
        data: { $schema: '../../schemas/category.schema.json', categoryType: 'FIXME' },
      },
    });
  });
});
