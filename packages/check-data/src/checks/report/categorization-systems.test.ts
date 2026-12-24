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
  nodes: [
    {
      name: 'Rum',
      categoryType: 'spirit',
      mapsTo: { 'Minimalist Tiki': ['Aged Jamaican rum'] },
    },
    {
      name: 'Jamaican rum',
      categoryType: 'spirit',
      parents: ['Rum'],
      mapsTo: { 'Minimalist Tiki': ['Aged Jamaican rum'] },
    },
    {
      name: 'Blended aged rum',
      categoryType: 'spirit',
      parents: ['Rum'],
      mapsTo: { 'Minimalist Tiki': ['Aged Jamaican rum'] },
    },
    {
      name: 'Blended aged rum (Jamaica)',
      categoryType: 'spirit',
      parents: ['Blended aged rum', 'Jamaican rum'],
      mapsTo: { 'Minimalist Tiki': ['Aged Jamaican rum'] },
    },
    {
      name: 'Flavored rum',
      categoryType: 'spirit',
      parents: ['Rum'],
      substitutable: false,
      mapsTo: { 'Minimalist Tiki': [] },
    },
  ],
};

const minimalistTiki: SystemLike = {
  slug: 'minimalist-tiki',
  name: 'Minimalist Tiki',
  covers: ['Rum'],
  nodes: [
    {
      name: 'Aged Jamaican rum',
      categoryType: 'spirit',
      parents: ['Rum'],
      mapsTo: {
        "Smuggler's Cove": [
          'Blended aged rum (Jamaica)',
          'Blended aged rum',
          'Jamaican rum',
        ],
      },
    },
    {
      name: 'Unaged cane juice rum',
      categoryType: 'spirit',
      parents: ['Rum'],
      mapsTo: { "Smuggler's Cove": [] },
    },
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
        nodes: minimalistTiki.nodes.map((node) =>
          node.name === 'Aged Jamaican rum'
            ? { ...node, mapsTo: { "Smuggler's Cove": ['Jamaican rum'] } }
            : node,
        ),
      },
    ];

    expect(problemsOf(lopsided)).toEqual([]);
  });

  it('takes an empty mapping as a statement that the other system has no node for it', () => {
    const mapped = [smugglersCove, minimalistTiki];
    expect(problemsOf(mapped)).toEqual([]);

    // Flavored rum is mapped to nothing in Minimalist Tiki on purpose.
    const flavoredRum = smugglersCove.nodes.find((node) => node.name === 'Flavored rum');
    expect(flavoredRum?.mapsTo).toEqual({ 'Minimalist Tiki': [] });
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

  it('fails on a node with no mapping to another system covering the same categories', () => {
    const [problem] = problemsOf([
      smugglersCove,
      {
        ...minimalistTiki,
        nodes: minimalistTiki.nodes.map((node) =>
          node.name === 'Unaged cane juice rum' ? { ...node, mapsTo: {} } : node,
        ),
      },
    ]);

    expect(problem).toMatchInlineSnapshot(
      `"Node "Unaged cane juice rum" in minimalist-tiki.json has no mapping to Smuggler's Cove, which covers the same (Rum): add it under mapsTo — an empty list when Smuggler's Cove has no node for the same spirit"`,
    );
  });

  it('fails on a mapping to a system that does not exist', () => {
    const [problem] = problemsOf([
      smugglersCove,
      {
        ...minimalistTiki,
        nodes: minimalistTiki.nodes.map((node) =>
          node.name === 'Unaged cane juice rum'
            ? { ...node, mapsTo: { 'Total Tiki': [] } }
            : node,
        ),
      },
    ]);

    expect(problem).toMatchInlineSnapshot(
      `"Node "Unaged cane juice rum" in minimalist-tiki.json maps to unknown system "Total Tiki": use the name of one of the system files"`,
    );
  });

  it('fails on a mapping to a node the target system does not declare', () => {
    const [problem] = problemsOf([
      smugglersCove,
      {
        ...minimalistTiki,
        nodes: minimalistTiki.nodes.map((node) =>
          node.name === 'Unaged cane juice rum'
            ? { ...node, mapsTo: { "Smuggler's Cove": ['Unaged cachaça'] } }
            : node,
        ),
      },
    ]);

    expect(problem).toMatchInlineSnapshot(
      `"Node "Unaged cane juice rum" in minimalist-tiki.json maps to "Unaged cachaça", which is not a node of smugglers-cove.json: fix the name"`,
    );
  });

  it('fails on a node mapping to its own system', () => {
    const [problem] = problemsOf([
      smugglersCove,
      {
        ...minimalistTiki,
        nodes: minimalistTiki.nodes.map((node) =>
          node.name === 'Unaged cane juice rum'
            ? {
                ...node,
                mapsTo: { ...node.mapsTo, 'Minimalist Tiki': [] },
              }
            : node,
        ),
      },
    ]);

    expect(problem).toMatchInlineSnapshot(
      `"Node "Unaged cane juice rum" in minimalist-tiki.json maps to its own system: a mapping names another system"`,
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
