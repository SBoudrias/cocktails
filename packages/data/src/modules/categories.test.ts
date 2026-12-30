import { describe, expect, it } from 'vitest';
import {
  getCategory,
  getCategoryTaxonomies,
  getCategoryTaxonomy,
  getChildCategories,
  getClassifyingTaxonomyNodes,
  getCoveredCategories,
  getDirectChildCategories,
  getMappedCategories,
  getRelatedCategories,
  getSiblingGroups,
} from './categories';
import { getTaxonomy } from './taxonomies';

describe('getChildCategories', () => {
  it('returns nested child categories once', async () => {
    const childCategories = await getChildCategories(await getCategory('rum'));
    const slugs = childCategories.map(({ slug }) => slug);

    expect(slugs).toEqual(
      expect.arrayContaining([
        'blended-aged-rum',
        'blended-aged-rum-jamaica',
        'black-blended-overproof-rum',
        'flavored-rum',
      ]),
    );
    expect(slugs).not.toContain('rum');
    expect(new Set(slugs).size).toBe(slugs.length);
  });
});

describe('categories defined by a taxonomy', () => {
  it('resolves a category whose definition is a taxonomy node', async () => {
    // No loose file: Smuggler's Cove defines Blended aged rum.
    const category = await getCategory('blended-aged-rum');

    expect(category.name).toBe('Blended aged rum');
    expect(category.categoryType).toBe('spirit');
    expect(category.parents.map(({ name }) => name)).toEqual([
      'Molasses and evaporated cane rums',
    ]);
  });

  it('takes a node-defined category parents from its taxonomy file', async () => {
    // Column still aged rum is a node of Smuggler's Cove: its parent is
    // Molasses and evaporated cane rums, and its siblings are the other
    // molasses classes.
    const columnStill = await getCategory('column-still-aged-rum');

    expect(columnStill.parents.map(({ slug }) => slug)).toEqual([
      'molasses-and-evaporated-cane-rums',
    ]);
    expect((await getRelatedCategories(columnStill)).map(({ slug }) => slug))
      .toMatchInlineSnapshot(`
        [
          "black-blended-overproof-rum",
          "black-blended-rum",
          "blended-aged-rum",
          "blended-lightly-aged-rum",
          "column-still-lightly-aged-rum",
          "molasses-and-evaporated-cane-rums",
          "pot-still-aged-rum",
          "pot-still-lightly-aged-overproof-rum",
          "pot-still-lightly-aged-rum",
        ]
      `);
  });
});

describe('getRelatedCategories', () => {
  it('keeps the parent of a non-substituting family and drops its siblings', async () => {
    // Vodka is a flavor island: chili pepper, chocolate and citrus vodkas
    // each keep their own flavor, so they cannot stand in for one another.
    // Only the plain Vodka parent remains a substitution option.
    const related = await getRelatedCategories(await getCategory('chocolate-vodka'));

    expect(related.map(({ name }) => name)).toEqual(['Vodka']);
  });

  it('lists the aged grape brandies as siblings, not the unaged ones', async () => {
    // Armagnac sits under Aged grape brandy in the Brandy taxonomy: Cognac,
    // Spanish brandy and Brandy (grapes) are the same aged group, while the
    // unaged piscos and the grape marc hang off other branches.
    const related = await getRelatedCategories(await getCategory('armagnac'));

    expect(related.map(({ name }) => name)).toEqual([
      'Aged grape brandy',
      'Brandy (grapes)',
      'Cognac',
      'Spanish brandy',
    ]);
  });

  it('lists the unaged grape brandies as siblings, not the aged ones', async () => {
    // Pisco sits under Unaged grape brandy: Blanche Armagnac substitutes, the
    // aged brandies and the grape marc do not.
    const related = await getRelatedCategories(await getCategory('pisco'));

    expect(related.map(({ name }) => name)).toEqual([
      'Blanche Armagnac',
      'Unaged grape brandy',
    ]);
  });
});

describe('getCategoryTaxonomy', () => {
  it('names the taxonomy whose node defines the category', async () => {
    // Blended aged rum has no loose file: Smuggler's Cove defines it.
    expect(await getCategoryTaxonomy(await getCategory('blended-aged-rum'))).toEqual({
      name: "Smuggler's Cove",
      slug: 'smugglers-cove',
    });
  });

  it('returns undefined for a loose category file', async () => {
    // Flavored rum is a catalog category no taxonomy defines.
    expect(await getCategoryTaxonomy(await getCategory('flavored-rum'))).toBeUndefined();
  });
});

describe('getMappedCategories', () => {
  it("lists what the other taxonomies call a node's category", async () => {
    const mappings = await getMappedCategories(await getCategory('blended-aged-rum'));

    expect(
      mappings.map(({ taxonomy, categories }) => ({
        taxonomy,
        categories: categories.map(({ slug }) => slug),
      })),
    ).toEqual([
      {
        taxonomy: { name: 'Minimalist Tiki', slug: 'minimalist-tiki' },
        categories: [
          'demerara-rum-moderately-aged',
          'jamaican-rum-moderately-aged',
          'moderately-aged-rum',
        ],
      },
    ]);
  });

  it('leaves out a taxonomy the node deliberately maps to nothing in', async () => {
    // Aged cachaça maps to no Indexotica rum class: an empty list leaves
    // that taxonomy out of the mapping.
    const mappings = await getMappedCategories(await getCategory('aged-cachaca'));

    expect(
      mappings.map(({ taxonomy, categories }) => ({
        taxonomy,
        categories: categories.map(({ slug }) => slug),
      })),
    ).toEqual([
      {
        taxonomy: { name: 'Minimalist Tiki', slug: 'minimalist-tiki' },
        categories: ['aged-cane-juice-rum'],
      },
    ]);
  });

  it('maps a loose category into no taxonomy', async () => {
    // Flavored rum belongs to no taxonomy's nodes, so its page lists no mapping.
    expect(await getMappedCategories(await getCategory('flavored-rum'))).toEqual([]);
  });
});

describe('getClassifyingTaxonomyNodes', () => {
  it('walks a loose category up to the taxonomy nodes that classify it', async () => {
    // A loose category hanging under the Smuggler's Cove node Blended lightly
    // aged rum: the walk finds the node that classifies it. (No shipped loose
    // category hangs under a node today — the rum splits were promoted into
    // the taxonomies — so the test builds one.)
    const node = await getCategory('blended-lightly-aged-rum');
    const nodes = await getClassifyingTaxonomyNodes({
      ...(await getCategory('charanda')),
      slug: 'test-charanda-under-node',
      parents: [node],
    });

    expect(nodes.map(({ slug }) => slug)).toEqual(['blended-lightly-aged-rum']);
  });

  it('returns nothing for a loose category hanging under the cover only', async () => {
    // Charanda is no node and its only parent is Rum, the cover: no taxonomy
    // classifies it.
    expect(await getClassifyingTaxonomyNodes(await getCategory('charanda'))).toEqual([]);
  });

  it('stops at the node itself for a node-defined category', async () => {
    const nodes = await getClassifyingTaxonomyNodes(
      await getCategory('column-still-aged-rum'),
    );

    expect(nodes.map(({ slug }) => slug)).toEqual(['column-still-aged-rum']);
  });

  it('returns nothing for a category no taxonomy classifies', async () => {
    expect(await getClassifyingTaxonomyNodes(await getCategory('flavored-rum'))).toEqual(
      [],
    );
  });
});

describe('getDirectChildCategories', () => {
  it('lists one level down, alphabetical, never the grandchildren', async () => {
    const children = await getDirectChildCategories(
      await getCategory('molasses-and-evaporated-cane-rums'),
    );
    const slugs = children.map(({ slug }) => slug);

    // The meta-category's 9 direct categories; Rum's own children (and the
    // classes hanging under them) are another branch and stay out.
    expect(slugs).toHaveLength(9);
    expect(slugs).not.toContain('jamaican-rum');
    expect(slugs).toEqual(slugs.toSorted());
  });
});

describe('getSiblingGroups', () => {
  it('counts the siblings under the parent of a category', async () => {
    const groups = await getSiblingGroups(await getCategory('blended-aged-rum-jamaica'));

    expect(groups.map(({ parent, siblingCount }) => [parent.slug, siblingCount])).toEqual(
      [['blended-aged-rum', 2]],
    );
  });

  it('keeps a multi-parent node under the parent that has siblings for it', async () => {
    // Scotch (Islay) hangs under Scotch (single malt) and Whisky (peated);
    // only the single malt parent holds other children to count.
    const groups = await getSiblingGroups(await getCategory('scotch-islay'));

    expect(groups.map(({ parent, siblingCount }) => [parent.slug, siblingCount])).toEqual(
      [['scotch-single-malt', 4]],
    );
  });

  it('counts only the siblings the taxonomy covering the parent lists', async () => {
    // Jamaican rum (moderately aged) hangs under Rum, whose page draws the
    // taxonomy covering it: the box counts the siblings that taxonomy lists,
    // a subset of every category the file tree puts under Rum.
    const groups = await getSiblingGroups(
      await getCategory('jamaican-rum-moderately-aged'),
    );
    const rumChildren = await getDirectChildCategories(await getCategory('rum'));

    expect(groups.map(({ parent, siblingCount }) => [parent.slug, siblingCount])).toEqual(
      [['rum', 9]],
    );
    const otherRumChildren = rumChildren.filter(
      ({ slug }) => slug !== 'jamaican-rum-moderately-aged',
    );
    expect(otherRumChildren.length).toBeGreaterThan(9);
  });

  it('leaves out a parent whose children do not substitute for each other', async () => {
    // Vodka is a flavor island: its children cannot stand in for one
    // another, so Chocolate vodka has no sibling group under it.
    expect(await getSiblingGroups(await getCategory('chocolate-vodka'))).toEqual([]);
  });
});

describe('getCoveredCategories', () => {
  it('resolves the categories a taxonomy covers', async () => {
    const covered = await getCoveredCategories(await getTaxonomy('smugglers-cove'));

    expect(covered.map(({ slug }) => slug)).toEqual(['rum']);
  });
});

describe('getCategoryTaxonomies', () => {
  it('names the taxonomy whose node defines the category', async () => {
    // Blended aged rum has no loose file: Smuggler's Cove defines it.
    expect(
      (await getCategoryTaxonomies(await getCategory('blended-aged-rum'))).map(
        ({ slug }) => slug,
      ),
    ).toEqual(['smugglers-cove']);
  });

  it('names the taxonomy classifying a loose category below a node', async () => {
    // A loose category hanging under the Smuggler's Cove node Blended lightly
    // aged rum: that taxonomy classifies it.
    const node = await getCategory('blended-lightly-aged-rum');

    expect(
      (
        await getCategoryTaxonomies({
          ...(await getCategory('charanda')),
          slug: 'test-charanda-under-node-taxonomies',
          parents: [node],
        })
      ).map(({ slug }) => slug),
    ).toEqual(['smugglers-cove']);
  });

  it('names every taxonomy covering a root category', async () => {
    // Rum is the cover of every rum taxonomy: all link from its page.
    expect(
      (await getCategoryTaxonomies(await getCategory('rum'))).map(({ slug }) => slug),
    ).toEqual(['minimalist-tiki', 'smugglers-cove']);
  });

  it('returns nothing for a category no taxonomy covers or classifies', async () => {
    expect(await getCategoryTaxonomies(await getCategory('flavored-rum'))).toEqual([]);
  });
});
