import { describe, expect, it } from 'vitest';
import {
  findCategorizationSystemProblems,
  type CategoryLike,
  type SystemLike,
} from './categorization-systems.ts';

// A tiny rum catalog: the Smuggler's Cove tree (hierarchical, hanging from
// its cover) and the Minimalist Tiki styles (flat, one level under the same
// cover), each mapping into the other. Gin stands outside both.
const categories: CategoryLike[] = [
  { name: 'Rum', categoryType: 'spirit' },
  { name: 'Jamaican rum', categoryType: 'spirit', parents: ['Rum'] },
  { name: 'Blended aged rum', categoryType: 'spirit', parents: ['Rum'] },
  {
    name: 'Blended aged rum (Jamaica)',
    categoryType: 'spirit',
    parents: ['Blended aged rum', 'Jamaican rum'],
  },
  {
    name: 'Flavored rum',
    categoryType: 'spirit',
    parents: ['Rum'],
    substitutable: false,
  },
  { name: 'Gin', categoryType: 'spirit' },
];

const smugglersCove: SystemLike = {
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
  nodes: [
    { name: 'Rum', categoryType: 'spirit' },
    { name: 'Jamaican rum', categoryType: 'spirit', parents: ['Rum'] },
    { name: 'Blended aged rum', categoryType: 'spirit', parents: ['Rum'] },
    {
      name: 'Blended aged rum (Jamaica)',
      categoryType: 'spirit',
      parents: ['Blended aged rum', 'Jamaican rum'],
    },
    {
      name: 'Flavored rum',
      categoryType: 'spirit',
      parents: ['Rum'],
      substitutable: false,
    },
  ],
};

const minimalistTiki: SystemLike = {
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

const problemsOf = (systems: readonly SystemLike[]) =>
  findCategorizationSystemProblems(systems, categories);

describe('findCategorizationSystemProblems', () => {
  it('accepts two systems that each declare their hierarchy and their own mapping', () => {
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

  it('fails on a parent outside the system and its covers', () => {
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
      `"Node "Aged Jamaican rum" in minimalist-tiki.json has parent "Blended aged rum (Jamaica)", which is neither a node of the system nor one of its covers (Rum): fix the name or move the parent into the system"`,
    );
  });

  it('fails on a system with a node in a parent cycle', () => {
    const [problem] = problemsOf([
      smugglersCove,
      {
        ...minimalistTiki,
        nodes: minimalistTiki.nodes.map((node) =>
          node.name === 'Aged Jamaican rum' && node.parents
            ? { ...node, parents: ['Unaged cane juice rum'] }
            : node.parents?.[0] === 'Rum' && node.name === 'Unaged cane juice rum'
              ? { ...node, parents: ['Aged Jamaican rum'] }
              : node,
        ),
      },
    ]);

    expect(problem).toMatchInlineSnapshot(`
      "Node "Aged Jamaican rum" in minimalist-tiki.json never reaches a cover (Rum) through its parents: give it a parent chain up to Rum"
    `);
  });

  it('fails on a mapsTo entry missing for one of the system nodes', () => {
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

  it('fails on a mapsTo entry naming a node the system does not declare', () => {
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
      `"mapsTo["Smuggler's Cove"] in minimalist-tiki.json has an entry "Rhum agricole blanc", which is not a node of the system: rename it to the node it describes"`,
    );
  });

  it('fails on a mapsTo block for a system that does not exist', () => {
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
      `"mapsTo in minimalist-tiki.json maps to unknown system "Total Tiki": use the name of one of the system files"`,
    );
  });

  it('fails on a mapping to a node the target system does not declare', () => {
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

  it('fails on a system mapping into itself', () => {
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
      `"mapsTo in minimalist-tiki.json maps into its own system: a mapping names another system"`,
    );
  });

  it('fails on a system with no mapsTo block for a system covering the same categories', () => {
    const [problem] = problemsOf([smugglersCove, { ...minimalistTiki, mapsTo: {} }]);

    expect(problem).toMatchInlineSnapshot(
      `"System minimalist-tiki has no mapsTo block for Smuggler's Cove, which covers the same (Rum): add "mapsTo": { "Smuggler's Cove": { ... } } — every node of the system gets an entry, [] when it maps to nothing there"`,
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
      `"Node "Unaged cane juice rum" in minimalist-tiki.json carries a mapsTo of its own: the mapping is one block at the top of the file, keyed by the target system"`,
    );
  });

  it('fails on a category name declared in two systems, or twice in one', () => {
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
      `"Cover "Jamaican rum" of smugglers-cove.json has parents (Rum): a cover is the root the system's hierarchy hangs from"`,
    );
  });

  it('fails on a system that declares no covers', () => {
    expect(problemsOf([{ ...smugglersCove, covers: [] }, minimalistTiki])).toContainEqual(
      'System smugglers-cove declares no covers: list the top-level categories whose members it classifies',
    );
  });

  it('fails when a node and the loose category file of the same name disagree', () => {
    const [problem] = findCategorizationSystemProblems(
      [smugglersCove, minimalistTiki],
      categories.map((category) =>
        category.name === 'Jamaican rum'
          ? { ...category, description: 'Rum from Jamaica, pot still and funky.' }
          : category,
      ),
    );

    expect(problem).toMatchInlineSnapshot(
      `"Node "Jamaican rum" in smugglers-cove.json disagrees with the category file of the same name on description: keep the two copies in step until the category files migrate into the system"`,
    );
  });
});
