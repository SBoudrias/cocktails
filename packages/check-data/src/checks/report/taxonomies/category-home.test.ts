import { describe, expect, it } from 'vitest';
import { corpusOf } from '../../../corpus/corpus.ts';
import { taxonomyCategoryHome } from './category-home.ts';
import { ginCategory, minimalistTiki, smugglersCove } from './fixture.ts';

describe('taxonomy-category-home', () => {
  it('accepts a loose category file no taxonomy node defines', () => {
    expect(
      taxonomyCategoryHome.check(
        corpusOf({
          taxonomies: [smugglersCove, minimalistTiki],
          categories: [ginCategory],
        }),
      ),
    ).toEqual([]);
  });

  it('fails when a loose category file duplicates a taxonomy node', () => {
    const diagnostics = taxonomyCategoryHome.check(
      corpusOf({
        taxonomies: [smugglersCove, minimalistTiki],
        categories: [
          ginCategory,
          {
            filepath: ginCategory.filepath.replace('gin.json', 'jamaican-rum.json'),
            data: { name: 'Jamaican rum', categoryType: 'spirit', parents: ['Rum'] },
          },
        ],
      }),
    );

    expect(diagnostics).toMatchInlineSnapshot(`
      [
        {
          "message": "Node "Jamaican rum" in smugglers-cove.json also has a loose category file: delete the file, the taxonomy node defines the category",
          "rule": "taxonomy-category-home",
          "severity": "error",
        },
      ]
    `);
  });
});
