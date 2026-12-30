import { describe, expect, it } from 'vitest';
import { corpusOf } from '../../../corpus/corpus.ts';
import { ginCategory, minimalistTiki, smugglersCove } from './fixture.ts';
import { taxonomyMapping } from './mapping.ts';

describe('taxonomy-mapping', () => {
  it('accepts two taxonomies that each declare their own mapping', () => {
    expect(
      taxonomyMapping.check(
        corpusOf({
          taxonomies: [smugglersCove, minimalistTiki],
          categories: [ginCategory],
        }),
      ),
    ).toEqual([]);
  });

  it('does not require the two directions to mirror each other', () => {
    // Minimalist Tiki's Aged Jamaican rum maps to one Smuggler's Cove node,
    // while Smuggler's Cove's Jamaican rum maps back to it: neither list
    // constrains the other.
    const lopsided = {
      ...minimalistTiki,
      data: {
        ...minimalistTiki.data,
        mapsTo: {
          "Smuggler's Cove": {
            'Aged Jamaican rum': ['Jamaican rum'],
            'Unaged cane juice rum': [],
          },
        },
      },
    };

    expect(
      taxonomyMapping.check(corpusOf({ taxonomies: [smugglersCove, lopsided] })),
    ).toEqual([]);
  });

  it('takes an empty list as a statement that the node maps to nothing there', () => {
    // Flavored rum has no Minimalist Tiki style, and says so.
    expect(smugglersCove.data.mapsTo['Minimalist Tiki']['Flavored rum']).toEqual([]);
    expect(
      taxonomyMapping.check(corpusOf({ taxonomies: [smugglersCove, minimalistTiki] })),
    ).toEqual([]);
  });

  it('fails on a taxonomy mapping into itself', () => {
    const diagnostics = taxonomyMapping.check(
      corpusOf({
        taxonomies: [
          smugglersCove,
          {
            ...minimalistTiki,
            data: {
              ...minimalistTiki.data,
              mapsTo: {
                ...minimalistTiki.data.mapsTo,
                'Minimalist Tiki': {
                  'Aged Jamaican rum': [],
                  'Unaged cane juice rum': [],
                },
              },
            },
          },
        ],
      }),
    );

    expect(diagnostics).toMatchInlineSnapshot(`
      [
        {
          "message": "mapsTo in minimalist-tiki.json maps into its own taxonomy: a mapping names another taxonomy",
          "rule": "taxonomy-mapping",
          "severity": "error",
        },
      ]
    `);
  });

  it('fails on a mapsTo block for a taxonomy that does not exist', () => {
    const diagnostics = taxonomyMapping.check(
      corpusOf({
        taxonomies: [
          smugglersCove,
          {
            ...minimalistTiki,
            data: {
              ...minimalistTiki.data,
              mapsTo: {
                ...minimalistTiki.data.mapsTo,
                'Total Tiki': { 'Aged Jamaican rum': [], 'Unaged cane juice rum': [] },
              },
            },
          },
        ],
      }),
    );

    expect(diagnostics).toMatchInlineSnapshot(`
      [
        {
          "message": "mapsTo in minimalist-tiki.json maps to unknown taxonomy "Total Tiki": use the name of one of the taxonomy files",
          "rule": "taxonomy-mapping",
          "severity": "error",
        },
      ]
    `);
  });

  it('fails on a mapsTo entry missing for one of the taxonomy nodes', () => {
    const diagnostics = taxonomyMapping.check(
      corpusOf({
        taxonomies: [
          smugglersCove,
          {
            ...minimalistTiki,
            data: {
              ...minimalistTiki.data,
              mapsTo: {
                "Smuggler's Cove": { 'Aged Jamaican rum': ['Jamaican rum'] },
              },
            },
          },
        ],
      }),
    );

    expect(diagnostics).toMatchInlineSnapshot(`
      [
        {
          "message": "mapsTo["Smuggler's Cove"] in minimalist-tiki.json has no entry for node "Unaged cane juice rum": list the Smuggler's Cove nodes holding the same spirit, or [] when Unaged cane juice rum maps to nothing there",
          "rule": "taxonomy-mapping",
          "severity": "error",
        },
      ]
    `);
  });

  it('fails on a mapsTo entry naming a node the taxonomy does not declare', () => {
    const diagnostics = taxonomyMapping.check(
      corpusOf({
        taxonomies: [
          smugglersCove,
          {
            ...minimalistTiki,
            data: {
              ...minimalistTiki.data,
              mapsTo: {
                "Smuggler's Cove": {
                  'Aged Jamaican rum': ['Jamaican rum'],
                  'Unaged cane juice rum': [],
                  'Rhum agricole blanc': [],
                },
              },
            },
          },
        ],
      }),
    );

    expect(diagnostics).toMatchInlineSnapshot(`
      [
        {
          "message": "mapsTo["Smuggler's Cove"] in minimalist-tiki.json has an entry "Rhum agricole blanc", which is not a node of the taxonomy: rename it to the node it describes",
          "rule": "taxonomy-mapping",
          "severity": "error",
        },
      ]
    `);
  });

  it('fails on a mapping to a node the target taxonomy does not declare', () => {
    const diagnostics = taxonomyMapping.check(
      corpusOf({
        taxonomies: [
          smugglersCove,
          {
            ...minimalistTiki,
            data: {
              ...minimalistTiki.data,
              mapsTo: {
                "Smuggler's Cove": {
                  'Aged Jamaican rum': ['Jamaican rum'],
                  'Unaged cane juice rum': ['Unaged cachaça'],
                },
              },
            },
          },
        ],
      }),
    );

    expect(diagnostics).toMatchInlineSnapshot(`
      [
        {
          "message": "mapsTo["Smuggler's Cove"] in minimalist-tiki.json maps "Unaged cane juice rum" to "Unaged cachaça", which is not a node of smugglers-cove.json: fix the name",
          "rule": "taxonomy-mapping",
          "severity": "error",
        },
      ]
    `);
  });

  it('fails on a target node listed twice for one own node', () => {
    const diagnostics = taxonomyMapping.check(
      corpusOf({
        taxonomies: [
          smugglersCove,
          {
            ...minimalistTiki,
            data: {
              ...minimalistTiki.data,
              mapsTo: {
                "Smuggler's Cove": {
                  'Aged Jamaican rum': ['Jamaican rum', 'Jamaican rum'],
                  'Unaged cane juice rum': [],
                },
              },
            },
          },
        ],
      }),
    );

    expect(diagnostics).toMatchInlineSnapshot(`
      [
        {
          "message": "mapsTo["Smuggler's Cove"] in minimalist-tiki.json lists "Jamaican rum" twice for "Aged Jamaican rum": keep one",
          "rule": "taxonomy-mapping",
          "severity": "error",
        },
      ]
    `);
  });

  it('fails on a taxonomy with no mapsTo block for a taxonomy covering the same categories', () => {
    const diagnostics = taxonomyMapping.check(
      corpusOf({
        taxonomies: [
          smugglersCove,
          { ...minimalistTiki, data: { ...minimalistTiki.data, mapsTo: {} } },
        ],
      }),
    );

    expect(diagnostics).toMatchInlineSnapshot(`
      [
        {
          "message": "Taxonomy minimalist-tiki has no mapsTo block for Smuggler's Cove, which covers the same (Rum): add "mapsTo": { "Smuggler's Cove": { ... } } — every node of the taxonomy gets an entry, [] when it maps to nothing there",
          "rule": "taxonomy-mapping",
          "severity": "error",
        },
      ]
    `);
  });
});
