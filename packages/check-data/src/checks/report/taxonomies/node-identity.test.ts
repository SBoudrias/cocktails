import { describe, expect, it } from 'vitest';
import { corpusOf } from '../../../corpus/corpus.ts';
import { ginCategory, minimalistTiki, smugglersCove } from './fixture.ts';
import { taxonomyNodeIdentity } from './node-identity.ts';

describe('taxonomy-node-identity', () => {
  it('accepts a node each taxonomy declares once', () => {
    expect(
      taxonomyNodeIdentity.check(
        corpusOf({
          taxonomies: [smugglersCove, minimalistTiki],
          categories: [ginCategory],
        }),
      ),
    ).toEqual([]);
  });

  it('fails on a node declared in two taxonomies', () => {
    const diagnostics = taxonomyNodeIdentity.check(
      corpusOf({
        taxonomies: [
          smugglersCove,
          {
            ...minimalistTiki,
            data: {
              ...minimalistTiki.data,
              nodes: [
                ...minimalistTiki.data.nodes,
                { name: 'Jamaican rum', categoryType: 'spirit' },
              ],
            },
          },
        ],
      }),
    );

    expect(diagnostics).toMatchInlineSnapshot(`
      [
        {
          "message": "Node "Jamaican rum" is declared in both smugglers-cove.json and minimalist-tiki.json: a category belongs to one taxonomy's nodes",
          "rule": "taxonomy-node-identity",
          "severity": "error",
        },
      ]
    `);
  });

  it('fails on a node declared twice in one taxonomy', () => {
    const diagnostics = taxonomyNodeIdentity.check(
      corpusOf({
        taxonomies: [
          {
            ...smugglersCove,
            data: {
              ...smugglersCove.data,
              nodes: [
                ...smugglersCove.data.nodes,
                { name: 'Jamaican rum', categoryType: 'spirit' },
              ],
            },
          },
          minimalistTiki,
        ],
      }),
    );

    expect(diagnostics).toMatchInlineSnapshot(`
      [
        {
          "message": "Node "Jamaican rum" is declared twice in smugglers-cove.json: remove one of the two nodes",
          "rule": "taxonomy-node-identity",
          "severity": "error",
        },
      ]
    `);
  });
});
