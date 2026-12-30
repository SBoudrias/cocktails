import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { corpusOf } from '../../corpus/corpus.ts';
import { PACKAGE_ROOT } from '../../infra/paths.ts';
import { taxonomyParity } from './taxonomy-parity.ts';

const dataFile = (relativePath: string) => path.join(PACKAGE_ROOT, relativePath);

const taxonomies = [
  {
    filepath: dataFile('data/taxonomies/smugglers-cove.json'),
    data: {
      name: "Smuggler's Cove",
      covers: ['Rum'],
      nodes: [{ name: 'Blended aged rum', categoryType: 'spirit' }],
    },
  },
  {
    filepath: dataFile('data/taxonomies/minimalist-tiki.json'),
    data: {
      name: 'Minimalist Tiki',
      covers: ['Rum'],
      nodes: [{ name: 'Aged Jamaican rum', categoryType: 'spirit' }],
    },
  },
];

describe('taxonomy-parity', () => {
  it('skips the check when the exemptions registry could not be loaded', () => {
    const corpus = corpusOf({});

    expect(taxonomyParity.skipWhen?.(corpus)).toBe(
      'Skipped (exemptions registry could not be loaded).',
    );
    expect(taxonomyParity.check(corpus)).toEqual([]);
  });

  it('fails a bottle carrying one sibling taxonomy and none of the other', () => {
    const diagnostics = taxonomyParity.check(
      corpusOf({
        taxonomies,
        taxonomyParityExemptions: {},
        ingredients: [
          {
            filepath: dataFile('data/ingredients/spirit/parity-rum.json'),
            data: {
              name: 'Parity rum',
              type: 'spirit',
              categories: ['Blended aged rum'],
            },
          },
        ],
      }),
    );

    expect(diagnostics).toMatchInlineSnapshot(`
      [
        {
          "message": "Bottle "Parity rum" (data/ingredients/spirit/parity-rum.json) carries Smuggler's Cove categories but no Minimalist Tiki category: add a Minimalist Tiki category, or if it genuinely fits none, exempt "parity-rum" with a one-line reason under "minimalist-tiki" in packages/data/taxonomy-parity-exemptions.json",
          "rule": "taxonomy-parity",
          "severity": "error",
        },
      ]
    `);
  });

  it('accepts a bottle exempted for the sibling taxonomy it fits none of', () => {
    const diagnostics = taxonomyParity.check(
      corpusOf({
        taxonomies,
        taxonomyParityExemptions: {
          'minimalist-tiki': { 'parity-rum': 'No Minimalist Tiki class fits.' },
        },
        ingredients: [
          {
            filepath: dataFile('data/ingredients/spirit/parity-rum.json'),
            data: {
              name: 'Parity rum',
              type: 'spirit',
              categories: ['Blended aged rum'],
            },
          },
        ],
      }),
    );

    expect(diagnostics).toEqual([]);
  });

  it('warns on an exemption the bottle has outgrown', () => {
    const diagnostics = taxonomyParity.check(
      corpusOf({
        taxonomies,
        taxonomyParityExemptions: {
          'minimalist-tiki': { 'parity-rum': 'No Minimalist Tiki class fits.' },
        },
        ingredients: [
          {
            filepath: dataFile('data/ingredients/spirit/parity-rum.json'),
            data: {
              name: 'Parity rum',
              type: 'spirit',
              categories: ['Aged Jamaican rum'],
            },
          },
        ],
      }),
    );

    expect(diagnostics).toMatchInlineSnapshot(`
      [
        {
          "message": "Stale taxonomy parity exemption "minimalist-tiki" → "parity-rum": bottle now carries a Minimalist Tiki category and can be removed from packages/data/taxonomy-parity-exemptions.json",
          "rule": "taxonomy-parity",
          "severity": "warn",
        },
        {
          "message": "Bottle "Parity rum" (data/ingredients/spirit/parity-rum.json) carries Minimalist Tiki categories but no Smuggler's Cove category: add a Smuggler's Cove category, or if it genuinely fits none, exempt "parity-rum" with a one-line reason under "smugglers-cove" in packages/data/taxonomy-parity-exemptions.json",
          "rule": "taxonomy-parity",
          "severity": "error",
        },
      ]
    `);
  });
});
