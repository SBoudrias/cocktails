import { describe, expect, it } from 'vitest';
import { corpusOf } from '../../../corpus/corpus.ts';
import { ginCategory, minimalistTiki, smugglersCove } from './fixture.ts';
import { taxonomyShape } from './shape.ts';

describe('taxonomy-shape', () => {
  it('accepts a taxonomy whose covers are root categories and whose mapping sits at the top', () => {
    expect(
      taxonomyShape.check(
        corpusOf({
          taxonomies: [smugglersCove, minimalistTiki],
          categories: [ginCategory],
        }),
      ),
    ).toEqual([]);
  });

  it('fails on a taxonomy that declares no covers', () => {
    const diagnostics = taxonomyShape.check(
      corpusOf({
        taxonomies: [
          { ...smugglersCove, data: { ...smugglersCove.data, covers: [] } },
          minimalistTiki,
        ],
      }),
    );

    expect(diagnostics).toMatchInlineSnapshot(`
      [
        {
          "message": "Taxonomy smugglers-cove declares no covers: list the top-level categories whose members it classifies",
          "rule": "taxonomy-shape",
          "severity": "error",
        },
      ]
    `);
  });

  it('fails on a cover that is not a root category', () => {
    const diagnostics = taxonomyShape.check(
      corpusOf({
        taxonomies: [
          { ...smugglersCove, data: { ...smugglersCove.data, covers: ['Jamaican rum'] } },
          minimalistTiki,
        ],
      }),
    );

    expect(diagnostics).toMatchInlineSnapshot(`
      [
        {
          "message": "Cover "Jamaican rum" of smugglers-cove.json has parents (Rum): a cover is the root the taxonomy's hierarchy hangs from",
          "rule": "taxonomy-shape",
          "severity": "error",
        },
      ]
    `);
  });

  it('fails on a cover no category file or taxonomy node carries', () => {
    const diagnostics = taxonomyShape.check(
      corpusOf({
        taxonomies: [
          {
            ...smugglersCove,
            data: { ...smugglersCove.data, covers: ['Rum', 'Cachaça'] },
          },
          minimalistTiki,
        ],
      }),
    );

    expect(diagnostics).toMatchInlineSnapshot(`
      [
        {
          "message": "Taxonomy smugglers-cove covers unknown category "Cachaça": no category file or taxonomy node carries that name",
          "rule": "taxonomy-shape",
          "severity": "error",
        },
      ]
    `);
  });

  it('fails on a per-node mapsTo left over in a node', () => {
    // The mapping moved to one block at the top of the file.
    const staleNode = {
      name: 'Unaged cane juice rum',
      categoryType: 'spirit',
      parents: ['Rum'],
      mapsTo: { "Smuggler's Cove": [] },
    };
    const diagnostics = taxonomyShape.check(
      corpusOf({
        taxonomies: [
          smugglersCove,
          {
            ...minimalistTiki,
            data: {
              ...minimalistTiki.data,
              nodes: minimalistTiki.data.nodes.map((node) =>
                node.name === staleNode.name ? staleNode : node,
              ),
            },
          },
        ],
      }),
    );

    expect(diagnostics).toMatchInlineSnapshot(`
      [
        {
          "message": "Node "Unaged cane juice rum" in minimalist-tiki.json carries a mapsTo of its own: the mapping is one block at the top of the file, keyed by the target taxonomy",
          "rule": "taxonomy-shape",
          "severity": "error",
        },
      ]
    `);
  });
});
