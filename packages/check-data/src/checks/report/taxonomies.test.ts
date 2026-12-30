import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { corpusOf } from '../../corpus/corpus.ts';
import { PACKAGE_ROOT } from '../../infra/paths.ts';
import {
  findTaxonomyProblems,
  mergeCategoryFileIntoNode,
  taxonomyDuplicateFiles,
  type CategoryLike,
  type TaxonomyLike,
} from './taxonomies.ts';

// A tiny rum catalog: the Smuggler's Cove tree (hierarchical, hanging from
// its cover) and the Minimalist Tiki styles (flat, one level under the same
// cover), each mapping into the other. Gin is a loose category file: no
// taxonomy defines it.
const rumTree = [
  { name: 'Rum' },
  { name: 'Jamaican rum', parents: ['Rum'] },
  { name: 'Blended aged rum', parents: ['Rum'] },
  {
    name: 'Blended aged rum (Jamaica)',
    parents: ['Blended aged rum', 'Jamaican rum'],
  },
  { name: 'Flavored rum', parents: ['Rum'], substitutable: false },
];

const categories: CategoryLike[] = [{ name: 'Gin', categoryType: 'spirit' }];

const smugglersCove: TaxonomyLike = {
  slug: 'smugglers-cove',
  name: "Smuggler's Cove",
  covers: ['Rum'],
  mapsTo: {
    'Minimalist Tiki': {
      Rum: ['Aged Jamaican rum'],
      'Jamaican rum': ['Aged Jamaican rum'],
      'Blended aged rum': ['Aged Jamaican rum'],
      'Blended aged rum (Jamaica)': ['Aged Jamaican rum'],
      'Flavored rum': [],
    },
  },
  nodes: rumTree.map((node) => ({ categoryType: 'spirit', ...node })),
};

const minimalistTiki: TaxonomyLike = {
  slug: 'minimalist-tiki',
  name: 'Minimalist Tiki',
  covers: ['Rum'],
  mapsTo: {
    "Smuggler's Cove": {
      'Aged Jamaican rum': [
        'Blended aged rum (Jamaica)',
        'Blended aged rum',
        'Jamaican rum',
      ],
      'Unaged cane juice rum': [],
    },
  },
  nodes: [
    { name: 'Aged Jamaican rum', categoryType: 'spirit', parents: ['Rum'] },
    { name: 'Unaged cane juice rum', categoryType: 'spirit', parents: ['Rum'] },
  ],
};

const problemsOf = (taxonomies: readonly TaxonomyLike[]) =>
  findTaxonomyProblems(taxonomies, categories);

describe('findTaxonomyProblems', () => {
  it('accepts two taxonomies that each declare their hierarchy and their own mapping', () => {
    expect(problemsOf([smugglersCove, minimalistTiki])).toEqual([]);
  });

  it('does not require the two directions to mirror each other', () => {
    // Minimalist Tiki's Aged Jamaican rum maps to one Smuggler's Cove node,
    // while Smuggler's Cove's Jamaican rum maps back to it: neither list
    // constrains the other.
    const lopsided = [
      smugglersCove,
      {
        ...minimalistTiki,
        mapsTo: {
          "Smuggler's Cove": {
            'Aged Jamaican rum': ['Jamaican rum'],
            'Unaged cane juice rum': [],
          },
        },
      },
    ];

    expect(problemsOf(lopsided)).toEqual([]);
  });

  it('takes an empty list as a statement that the node maps to nothing there', () => {
    // Flavored rum has no Minimalist Tiki style, and says so.
    expect(smugglersCove.mapsTo?.['Minimalist Tiki']?.['Flavored rum']).toEqual([]);
    expect(problemsOf([smugglersCove, minimalistTiki])).toEqual([]);
  });

  it('fails on a node that never reaches a cover through its parents', () => {
    const [problem] = problemsOf([
      smugglersCove,
      {
        ...minimalistTiki,
        nodes: minimalistTiki.nodes.map((node) =>
          node.name === 'Unaged cane juice rum' ? { ...node, parents: [] } : node,
        ),
      },
    ]);

    expect(problem).toMatchInlineSnapshot(
      `"Node "Unaged cane juice rum" in minimalist-tiki.json never reaches a cover (Rum) through its parents: give it a parent chain up to Rum"`,
    );
  });

  it('fails on a parent outside the taxonomy and its covers', () => {
    const [problem] = problemsOf([
      smugglersCove,
      {
        ...minimalistTiki,
        nodes: minimalistTiki.nodes.map((node) =>
          node.name === 'Aged Jamaican rum'
            ? { ...node, parents: ['Blended aged rum (Jamaica)'] }
            : node,
        ),
      },
    ]);

    expect(problem).toMatchInlineSnapshot(
      `"Node "Aged Jamaican rum" in minimalist-tiki.json has parent "Blended aged rum (Jamaica)", which is neither a node of the taxonomy nor one of its covers (Rum): fix the name or move the parent into the taxonomy"`,
    );
  });

  it('fails on a taxonomy with a node in a parent cycle', () => {
    const [problem] = problemsOf([
      smugglersCove,
      {
        ...minimalistTiki,
        nodes: minimalistTiki.nodes.map((node) => {
          if (node.name === 'Aged Jamaican rum' && node.parents) {
            return { ...node, parents: ['Unaged cane juice rum'] };
          }
          if (node.parents?.[0] === 'Rum' && node.name === 'Unaged cane juice rum') {
            return { ...node, parents: ['Aged Jamaican rum'] };
          }
          return node;
        }),
      },
    ]);

    expect(problem).toMatchInlineSnapshot(`
      "Node "Aged Jamaican rum" in minimalist-tiki.json never reaches a cover (Rum) through its parents: give it a parent chain up to Rum"
    `);
  });

  it('fails on a mapsTo entry missing for one of the taxonomy nodes', () => {
    const [problem] = problemsOf([
      smugglersCove,
      {
        ...minimalistTiki,
        mapsTo: {
          "Smuggler's Cove": { 'Aged Jamaican rum': ['Jamaican rum'] },
        },
      },
    ]);

    expect(problem).toMatchInlineSnapshot(
      `"mapsTo["Smuggler's Cove"] in minimalist-tiki.json has no entry for node "Unaged cane juice rum": list the Smuggler's Cove nodes holding the same spirit, or [] when Unaged cane juice rum maps to nothing there"`,
    );
  });

  it('fails on a mapsTo entry naming a node the taxonomy does not declare', () => {
    const [problem] = problemsOf([
      smugglersCove,
      {
        ...minimalistTiki,
        mapsTo: {
          "Smuggler's Cove": {
            'Aged Jamaican rum': ['Jamaican rum'],
            'Unaged cane juice rum': [],
            'Rhum agricole blanc': [],
          },
        },
      },
    ]);

    expect(problem).toMatchInlineSnapshot(
      `"mapsTo["Smuggler's Cove"] in minimalist-tiki.json has an entry "Rhum agricole blanc", which is not a node of the taxonomy: rename it to the node it describes"`,
    );
  });

  it('fails on a mapsTo block for a taxonomy that does not exist', () => {
    const [problem] = problemsOf([
      smugglersCove,
      {
        ...minimalistTiki,
        mapsTo: {
          ...minimalistTiki.mapsTo,
          'Total Tiki': { 'Aged Jamaican rum': [], 'Unaged cane juice rum': [] },
        },
      },
    ]);

    expect(problem).toMatchInlineSnapshot(
      `"mapsTo in minimalist-tiki.json maps to unknown taxonomy "Total Tiki": use the name of one of the taxonomy files"`,
    );
  });

  it('fails on a mapping to a node the target taxonomy does not declare', () => {
    const [problem] = problemsOf([
      smugglersCove,
      {
        ...minimalistTiki,
        mapsTo: {
          "Smuggler's Cove": {
            'Aged Jamaican rum': ['Jamaican rum'],
            'Unaged cane juice rum': ['Unaged cachaça'],
          },
        },
      },
    ]);

    expect(problem).toMatchInlineSnapshot(
      `"mapsTo["Smuggler's Cove"] in minimalist-tiki.json maps "Unaged cane juice rum" to "Unaged cachaça", which is not a node of smugglers-cove.json: fix the name"`,
    );
  });

  it('fails on a taxonomy mapping into itself', () => {
    const [problem] = problemsOf([
      smugglersCove,
      {
        ...minimalistTiki,
        mapsTo: {
          ...minimalistTiki.mapsTo,
          'Minimalist Tiki': { 'Aged Jamaican rum': [], 'Unaged cane juice rum': [] },
        },
      },
    ]);

    expect(problem).toMatchInlineSnapshot(
      `"mapsTo in minimalist-tiki.json maps into its own taxonomy: a mapping names another taxonomy"`,
    );
  });

  it('fails on a taxonomy with no mapsTo block for a taxonomy covering the same categories', () => {
    const [problem] = problemsOf([smugglersCove, { ...minimalistTiki, mapsTo: {} }]);

    expect(problem).toMatchInlineSnapshot(
      `"Taxonomy minimalist-tiki has no mapsTo block for Smuggler's Cove, which covers the same (Rum): add "mapsTo": { "Smuggler's Cove": { ... } } — every node of the taxonomy gets an entry, [] when it maps to nothing there"`,
    );
  });

  it('fails on a per-node mapsTo left over in a node', () => {
    const [problem] = problemsOf([
      smugglersCove,
      {
        ...minimalistTiki,
        nodes: minimalistTiki.nodes.map((node) =>
          node.name === 'Unaged cane juice rum'
            ? { ...node, mapsTo: { "Smuggler's Cove": [] } }
            : node,
        ),
      },
    ]);

    expect(problem).toMatchInlineSnapshot(
      `"Node "Unaged cane juice rum" in minimalist-tiki.json carries a mapsTo of its own: the mapping is one block at the top of the file, keyed by the target taxonomy"`,
    );
  });

  it('fails on a category name declared in two taxonomies, or twice in one', () => {
    expect(
      problemsOf([
        smugglersCove,
        {
          ...minimalistTiki,
          nodes: [
            ...minimalistTiki.nodes,
            { name: 'Jamaican rum', categoryType: 'spirit' },
          ],
        },
      ]),
    ).toContainEqual(
      expect.stringContaining(
        'Node "Jamaican rum" is declared in both smugglers-cove.json and minimalist-tiki.json',
      ),
    );

    expect(
      problemsOf([
        {
          ...smugglersCove,
          nodes: [
            ...smugglersCove.nodes,
            { name: 'Jamaican rum', categoryType: 'spirit' },
          ],
        },
        minimalistTiki,
      ]),
    ).toContainEqual(
      expect.stringContaining(
        'Node "Jamaican rum" is declared twice in smugglers-cove.json',
      ),
    );
  });

  it('fails on a cover that is not a root category', () => {
    const [problem] = problemsOf([
      { ...smugglersCove, covers: ['Jamaican rum'] },
      minimalistTiki,
    ]);

    expect(problem).toMatchInlineSnapshot(
      `"Cover "Jamaican rum" of smugglers-cove.json has parents (Rum): a cover is the root the taxonomy's hierarchy hangs from"`,
    );
  });

  it('fails on a taxonomy that declares no covers', () => {
    expect(problemsOf([{ ...smugglersCove, covers: [] }, minimalistTiki])).toContainEqual(
      'Taxonomy smugglers-cove declares no covers: list the top-level categories whose members it classifies',
    );
  });

  it('fails when a loose category file duplicates a taxonomy node', () => {
    const [problem] = findTaxonomyProblems(
      [smugglersCove, minimalistTiki],
      [...categories, { name: 'Jamaican rum', categoryType: 'spirit', parents: ['Rum'] }],
    );

    expect(problem).toMatchInlineSnapshot(
      `"Node "Jamaican rum" in smugglers-cove.json also has a loose category file: delete the file, the taxonomy node defines the category"`,
    );
  });
});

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
