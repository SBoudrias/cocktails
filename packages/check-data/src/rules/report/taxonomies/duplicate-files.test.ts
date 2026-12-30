import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { corpusOf } from '../../../corpus/corpus.ts';
import { PACKAGE_ROOT } from '../../../infra/paths.ts';
import { mergeCategoryFileIntoNode, taxonomyDuplicateFiles } from './duplicate-files.ts';

describe('mergeCategoryFileIntoNode', () => {
  it('carries the fields the node lacks over from the category file', () => {
    expect(
      mergeCategoryFileIntoNode(
        { name: 'Jamaican rum', categoryType: 'spirit' },
        {
          name: 'Jamaican rum',
          categoryType: 'spirit',
          description: 'Rum from Jamaica, pot still and funky.',
          substitutable: false,
          refs: [{ type: 'youtube', videoId: 'abc123', channel: 'the-rum-revival' }],
        },
      ),
    ).toMatchInlineSnapshot(`
      {
        "carried": [
          "description",
          "substitutable",
          "refs",
        ],
        "conflicts": [],
        "node": {
          "categoryType": "spirit",
          "description": "Rum from Jamaica, pot still and funky.",
          "name": "Jamaican rum",
          "refs": [
            {
              "channel": "the-rum-revival",
              "type": "youtube",
              "videoId": "abc123",
            },
          ],
          "substitutable": false,
        },
      }
    `);
  });

  it('leaves a node that already holds every field alone', () => {
    expect(
      mergeCategoryFileIntoNode(
        {
          name: 'Jamaican rum',
          categoryType: 'spirit',
          description: 'Rum from Jamaica, pot still and funky.',
          refs: [{ type: 'youtube', videoId: 'abc123', channel: 'the-rum-revival' }],
        },
        {
          name: 'Jamaican rum',
          categoryType: 'spirit',
          description: 'Rum from Jamaica, pot still and funky.',
          refs: [{ type: 'youtube', videoId: 'abc123', channel: 'the-rum-revival' }],
        },
      ),
    ).toEqual({
      node: {
        name: 'Jamaican rum',
        categoryType: 'spirit',
        description: 'Rum from Jamaica, pot still and funky.',
        refs: [{ type: 'youtube', videoId: 'abc123', channel: 'the-rum-revival' }],
      },
      carried: [],
      conflicts: [],
    });
  });

  it('reports a field the two set differently instead of picking one', () => {
    // The file's parents are the catalog's substitution tree, the node's the
    // taxonomy's own hierarchy: not compared, and nothing is lost by either.
    expect(
      mergeCategoryFileIntoNode(
        {
          name: 'Blended aged rum',
          categoryType: 'spirit',
          description: 'The node’s wording.',
          parents: ['Molasses and evaporated cane rums'],
        },
        {
          name: 'Blended aged rum',
          categoryType: 'spirit',
          description: 'The file’s wording.',
          parents: ['Aged rum'],
        },
      ),
    ).toMatchInlineSnapshot(`
      {
        "carried": [],
        "conflicts": [
          "description",
        ],
        "node": {
          "categoryType": "spirit",
          "description": "The node’s wording.",
          "name": "Blended aged rum",
          "parents": [
            "Molasses and evaporated cane rums",
          ],
        },
      }
    `);
  });
});

describe('taxonomy-duplicate-files', () => {
  const amaro = {
    kind: 'taxonomy',
    filepath: '/data/taxonomies/amaro.json',
    data: {
      name: 'Amaro',
      covers: ['Amaro'],
      nodes: [{ name: 'Amaro (alpine)', categoryType: 'liqueur' }],
    },
  } as const;

  it('drops a loose file its node defines, carrying the fields the node lacks', () => {
    const diagnostics = taxonomyDuplicateFiles.check(
      corpusOf({
        files: [amaro],
        categories: [
          {
            filepath: path.join(PACKAGE_ROOT, 'data/categories/amaro-alpine.json'),
            data: {
              name: 'Amaro (alpine)',
              categoryType: 'liqueur',
              refs: [{ type: 'youtube', channel: 'anders-erickson' }],
            },
          },
        ],
      }),
    );

    expect(diagnostics.map(({ message }) => message)).toMatchInlineSnapshot(`
      [
        "Moved refs from amaro-alpine.json to node "Amaro (alpine)" in amaro.json",
        "Dropped data/categories/amaro-alpine.json: amaro.json defines the category",
      ]
    `);
    expect(diagnostics[1]).toMatchObject({
      fix: {
        op: 'delete',
        file: path.join(PACKAGE_ROOT, 'data/categories/amaro-alpine.json'),
      },
    });
    const move = diagnostics[0]?.severity === 'error' ? diagnostics[0].fix : undefined;
    expect(move?.op === 'update' && move.apply(amaro)).toMatchObject({
      data: {
        nodes: [{ name: 'Amaro (alpine)', refs: [{ channel: 'anders-erickson' }] }],
      },
    });
  });

  it('keeps a loose file that disagrees with its node, and fails on it', () => {
    const diagnostics = taxonomyDuplicateFiles.check(
      corpusOf({
        files: [amaro],
        categories: [
          {
            filepath: path.join(PACKAGE_ROOT, 'data/categories/amaro-alpine.json'),
            data: { name: 'Amaro (alpine)', categoryType: 'bitter' },
          },
        ],
      }),
    );

    expect(diagnostics.map(({ message }) => message)).toMatchInlineSnapshot(`
      [
        "Category file data/categories/amaro-alpine.json duplicates node "Amaro (alpine)" in amaro.json but disagrees with it on categoryType: make the two agree, then the file is dropped",
      ]
    `);
    expect(diagnostics[0]).not.toHaveProperty('fix');
  });
});
