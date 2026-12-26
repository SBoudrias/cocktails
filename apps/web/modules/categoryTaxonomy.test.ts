import type { Taxonomy } from '@cocktails/data';
import { getTaxonomies, getTaxonomyNodes } from '@cocktails/data/taxonomies';
import type * as TaxonomiesModule from '@cocktails/data/taxonomies';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { category } from '#/testing/mockIngredient';
import { getBottleCategoryGroups } from './categoryTaxonomy';

vi.mock('@cocktails/data/taxonomies', async (importOriginal) => ({
  ...(await importOriginal<typeof TaxonomiesModule>()),
  getTaxonomies: vi.fn(),
  getTaxonomyNodes: vi.fn(),
}));

/**
 * Two taxonomies, each defining one node — a node is a category whose
 * definition lives in the taxonomy file, so the data layer's walk recognises
 * it by its slug alone. Every category, taxonomy and slug below is synthetic;
 * nothing here reads the real corpus.
 */
const cove = { name: "Test Smuggler's Cove", slug: 'test-smugglers-cove' } as const;
const tiki = { name: 'Test Minimalist Tiki', slug: 'test-minimalist-tiki' } as const;

const coveNode = category('Test blended aged rum');
const coveColumnStillNode = category('Test column still rum');
const tikiNode = category('Test aged thunder');

const taxonomies: Taxonomy[] = [
  {
    name: cove.name,
    slug: cove.slug,
    refs: [],
    nodes: [
      { name: coveNode.name, slug: coveNode.slug, categoryType: 'spirit' },
      {
        name: coveColumnStillNode.name,
        slug: coveColumnStillNode.slug,
        categoryType: 'spirit',
      },
    ],
  },
  {
    name: tiki.name,
    slug: tiki.slug,
    refs: [],
    nodes: [{ name: tikiNode.name, slug: tikiNode.slug, categoryType: 'spirit' }],
  },
];

beforeEach(() => {
  vi.mocked(getTaxonomies).mockResolvedValue(taxonomies);
  vi.mocked(getTaxonomyNodes).mockResolvedValue(
    new Map([
      [
        coveNode.slug,
        {
          name: coveNode.name,
          slug: coveNode.slug,
          categoryType: 'spirit',
          taxonomySlug: cove.slug,
        },
      ],
      [
        coveColumnStillNode.slug,
        {
          name: coveColumnStillNode.name,
          slug: coveColumnStillNode.slug,
          categoryType: 'spirit',
          taxonomySlug: cove.slug,
        },
      ],
      [
        tikiNode.slug,
        {
          name: tikiNode.name,
          slug: tikiNode.slug,
          categoryType: 'spirit',
          taxonomySlug: tiki.slug,
        },
      ],
    ]),
  );
});

describe('getBottleCategoryGroups', () => {
  it('chips a category a taxonomy node defines in that taxonomy group', async () => {
    expect(await getBottleCategoryGroups([coveNode])).toEqual([
      {
        label: `Categories from ${cove.name}`,
        categories: [coveNode],
        taxonomies: [cove],
      },
    ]);
  });

  it('chips a category under two nodes of one taxonomy once', async () => {
    // Both chains of the shelf's parents end at a Smuggler's Cove node: the
    // taxonomy classifies it once, so one chip and one group.
    const twoNodeShelf = category('Test two-node shelf', {
      parents: [coveNode, coveColumnStillNode],
    });

    expect(await getBottleCategoryGroups([twoNodeShelf])).toEqual([
      {
        label: `Categories from ${cove.name}`,
        categories: [twoNodeShelf],
        taxonomies: [cove],
      },
    ]);
  });

  it('groups the categories of one taxonomy once, in the bottle order', async () => {
    // Two shelves hanging under the same node: one group holds both, in the
    // order the bottle files them, and the taxonomy closes it.
    const firstShelf = category('Test first cove shelf', { parents: [coveNode] });
    const secondShelf = category('Test second cove shelf', { parents: [coveNode] });

    expect(await getBottleCategoryGroups([firstShelf, secondShelf])).toEqual([
      {
        label: `Categories from ${cove.name}`,
        categories: [firstShelf, secondShelf],
        taxonomies: [cove],
      },
    ]);
  });

  it('orders groups by the first category of each taxonomy, then the loose ones', async () => {
    const looseFirst = category('Test loose apéritif');
    const coveShelf = category('Test cove shelf', { parents: [coveNode] });
    const tikiShelf = category('Test tiki shelf', { parents: [tikiNode] });
    const looseLast = category('Test loose amaro');

    expect(
      await getBottleCategoryGroups([looseFirst, tikiShelf, coveShelf, looseLast]),
    ).toEqual([
      {
        label: `Categories from ${tiki.name}`,
        categories: [tikiShelf],
        taxonomies: [tiki],
      },
      {
        label: `Categories from ${cove.name}`,
        categories: [coveShelf],
        taxonomies: [cove],
      },
      { label: 'Categories', categories: [looseFirst, looseLast] },
    ]);
  });

  it('gathers the categories no taxonomy classifies in one plain group', async () => {
    const looseCategory = category('Test loose category');
    const looseChild = category('Test loose shelf', { parents: [looseCategory] });

    expect(await getBottleCategoryGroups([looseChild, looseCategory])).toEqual([
      { label: 'Categories', categories: [looseChild, looseCategory] },
    ]);
  });

  it('chips nothing for a bottle without categories', async () => {
    expect(await getBottleCategoryGroups([])).toEqual([]);
  });
});
