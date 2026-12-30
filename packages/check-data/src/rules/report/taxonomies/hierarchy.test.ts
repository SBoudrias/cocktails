import { describe, expect, it } from 'vitest';
import { corpusOf } from '../../../corpus/corpus.ts';
import { ginCategory, minimalistTiki, smugglersCove } from './fixture.ts';
import { taxonomyHierarchy } from './hierarchy.ts';

describe('taxonomy-hierarchy', () => {
  it('accepts a taxonomy whose every node hangs from a cover', () => {
    expect(
      taxonomyHierarchy.check(
        corpusOf({
          taxonomies: [smugglersCove, minimalistTiki],
          categories: [ginCategory],
        }),
      ),
    ).toEqual([]);
  });

  it('fails on a parent outside the taxonomy and its covers', () => {
    const diagnostics = taxonomyHierarchy.check(
      corpusOf({
        taxonomies: [
          smugglersCove,
          {
            ...minimalistTiki,
            data: {
              ...minimalistTiki.data,
              nodes: minimalistTiki.data.nodes.map((node) =>
                node.name === 'Aged Jamaican rum'
                  ? { ...node, parents: ['Blended aged rum (Jamaica)'] }
                  : node,
              ),
            },
          },
        ],
      }),
    );

    expect(diagnostics).toMatchInlineSnapshot(`
      [
        {
          "message": "Node "Aged Jamaican rum" in minimalist-tiki.json has parent "Blended aged rum (Jamaica)", which is neither a node of the taxonomy nor one of its covers (Rum): fix the name or move the parent into the taxonomy",
          "rule": "taxonomy-hierarchy",
          "severity": "error",
        },
        {
          "message": "Node "Aged Jamaican rum" in minimalist-tiki.json never reaches a cover (Rum) through its parents: give it a parent chain up to Rum",
          "rule": "taxonomy-hierarchy",
          "severity": "error",
        },
      ]
    `);
  });

  it('fails on a node that never reaches a cover through its parents', () => {
    const diagnostics = taxonomyHierarchy.check(
      corpusOf({
        taxonomies: [
          smugglersCove,
          {
            ...minimalistTiki,
            data: {
              ...minimalistTiki.data,
              nodes: minimalistTiki.data.nodes.map((node) =>
                node.name === 'Unaged cane juice rum' ? { ...node, parents: [] } : node,
              ),
            },
          },
        ],
      }),
    );

    expect(diagnostics).toMatchInlineSnapshot(`
      [
        {
          "message": "Node "Unaged cane juice rum" in minimalist-tiki.json never reaches a cover (Rum) through its parents: give it a parent chain up to Rum",
          "rule": "taxonomy-hierarchy",
          "severity": "error",
        },
      ]
    `);
  });

  it('fails on a taxonomy with a node in a parent cycle', () => {
    // Each of the two styles hangs from the other: neither ever reaches Rum.
    const cycle = new Map([
      ['Aged Jamaican rum', ['Unaged cane juice rum']],
      ['Unaged cane juice rum', ['Aged Jamaican rum']],
    ]);
    const diagnostics = taxonomyHierarchy.check(
      corpusOf({
        taxonomies: [
          smugglersCove,
          {
            ...minimalistTiki,
            data: {
              ...minimalistTiki.data,
              nodes: minimalistTiki.data.nodes.map((node) => ({
                ...node,
                parents: cycle.get(node.name) ?? node.parents,
              })),
            },
          },
        ],
      }),
    );

    expect(diagnostics).toMatchInlineSnapshot(`
      [
        {
          "message": "Node "Aged Jamaican rum" in minimalist-tiki.json never reaches a cover (Rum) through its parents: give it a parent chain up to Rum",
          "rule": "taxonomy-hierarchy",
          "severity": "error",
        },
        {
          "message": "Node "Unaged cane juice rum" in minimalist-tiki.json never reaches a cover (Rum) through its parents: give it a parent chain up to Rum",
          "rule": "taxonomy-hierarchy",
          "severity": "error",
        },
      ]
    `);
  });
});
