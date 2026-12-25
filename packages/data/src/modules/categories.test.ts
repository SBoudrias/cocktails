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
        'aged-rum',
        'blended-aged-rum',
        'blended-aged-rum-jamaica',
        'black-blended-overproof-rum',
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
    // Blended aged rum (Jamaica) is a node of Indexotica rum classes: its
    // parent is Jamaican rum, and its siblings are the island's other classes.
    const jamaica = await getCategory('blended-aged-rum-jamaica');

    expect(jamaica.parents.map(({ slug }) => slug)).toEqual(['jamaican-rum']);
    expect((await getRelatedCategories(jamaica)).map(({ slug }) => slug))
      .toMatchInlineSnapshot(`
      [
        "black-blended-rum-jamaica",
        "blended-lightly-aged-rum-jamaica",
        "jamaican-overproof-rum",
        "jamaican-rum",
        "navy-strength-jamaican-rum",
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

  it('lists the aged grape-brandies as siblings, not the unaged ones', async () => {
    // Armagnac sits under Aged brandy (grapes) inside the non-substituting
    // Brandy (grapes) family: Cognac substitutes (same aged group), Grappa
    // and Pisco don't (unaged group).
    const related = await getRelatedCategories(await getCategory('armagnac'));

    expect(related.map(({ name }) => name)).toEqual(['Aged brandy (grapes)', 'Cognac']);
  });

  it('lists the unaged grape-brandies as siblings, not the aged ones', async () => {
    // Pisco sits under Unaged brandy (grapes): Grappa substitutes (same
    // unaged group), Armagnac and Cognac don't (aged group).
    const related = await getRelatedCategories(await getCategory('pisco'));

    expect(related.map(({ name }) => name)).toEqual(['Grappa', 'Unaged brandy (grapes)']);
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
    // Aged rum is a catalog category no taxonomy defines.
    expect(await getCategoryTaxonomy(await getCategory('aged-rum'))).toBeUndefined();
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
        taxonomy: { name: 'Indexotica rum classes', slug: 'indexotica-rum-classes' },
        categories: [
          'blended-aged-rum-barbados',
          'blended-aged-rum-demerara',
          'blended-aged-rum-jamaica',
        ],
      },
      {
        taxonomy: { name: 'Minimalist Tiki', slug: 'minimalist-tiki' },
        categories: ['aged-demerara-rum', 'aged-jamaican-rum', 'moderately-aged-rum'],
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

  it('maps an Indexotica rum class into both other taxonomies', async () => {
    // Blended aged rum (Jamaica) is a node of Indexotica rum classes: the
    // file's own block names Minimalist Tiki's Jamaican style and the
    // Smuggler's Cove node.
    const mappings = await getMappedCategories(
      await getCategory('blended-aged-rum-jamaica'),
    );

    expect(
      mappings.map(({ taxonomy, categories }) => ({
        taxonomy,
        categories: categories.map(({ slug }) => slug),
      })),
    ).toEqual([
      {
        taxonomy: { name: 'Minimalist Tiki', slug: 'minimalist-tiki' },
        categories: ['aged-jamaican-rum'],
      },
      {
        taxonomy: { name: "Smuggler's Cove", slug: 'smugglers-cove' },
        categories: ['blended-aged-rum'],
      },
    ]);
  });

  it('maps a loose category into no taxonomy', async () => {
    // Aged rum belongs to no taxonomy's nodes, so its page lists no mapping.
    expect(await getMappedCategories(await getCategory('aged-rum'))).toEqual([]);
  });
});

describe('getClassifyingTaxonomyNodes', () => {
  it('walks a loose category up to the taxonomy nodes that classify it', async () => {
    // Jamaican overproof rum is no node: the Overproof rum and Jamaican rum
    // nodes of Indexotica rum classes classify it, one per parent.
    const nodes = await getClassifyingTaxonomyNodes(
      await getCategory('jamaican-overproof-rum'),
    );

    expect(nodes.map(({ slug }) => slug)).toEqual(['overproof-rum', 'jamaican-rum']);
  });

  it('stops at the node itself for a node-defined category', async () => {
    const nodes = await getClassifyingTaxonomyNodes(
      await getCategory('column-still-aged-rum'),
    );

    expect(nodes.map(({ slug }) => slug)).toEqual(['column-still-aged-rum']);
  });

  it('returns nothing for a category no taxonomy classifies', async () => {
    expect(await getClassifyingTaxonomyNodes(await getCategory('aged-rum'))).toEqual([]);
  });
});

describe('getDirectChildCategories', () => {
  it('lists one level down, alphabetical, never the grandchildren', async () => {
    const children = await getDirectChildCategories(
      await getCategory('molasses-and-evaporated-cane-rums'),
    );
    const slugs = children.map(({ slug }) => slug);

    // The meta-category's 13 direct categories; Rum's own children (and the
    // classes hanging under them) are another branch and stay out.
    expect(slugs).toHaveLength(13);
    expect(slugs).not.toContain('jamaican-rum');
    expect(slugs).toEqual(slugs.toSorted());
  });
});

describe('getSiblingGroups', () => {
  it('groups the siblings under each parent of a multi-parent category', async () => {
    const groups = await getSiblingGroups(await getCategory('jamaican-overproof-rum'));

    expect(
      groups.map(({ parent, siblings }) => ({
        parent: parent.slug,
        siblings: siblings.map(({ slug }) => slug).toSorted(),
      })),
    ).toEqual([
      {
        parent: 'overproof-rum',
        siblings: [
          'navy-strength-jamaican-rum',
          'navy-style-rum',
          'pot-still-lightly-aged-overproof-rum',
          'pot-still-unaged-overproof-rum',
        ],
      },
      {
        parent: 'jamaican-rum',
        siblings: [
          'black-blended-rum-jamaica',
          'blended-aged-rum-jamaica',
          'blended-lightly-aged-rum-jamaica',
          'navy-strength-jamaican-rum',
        ],
      },
    ]);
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
    // Navy style rum is no node: its Overproof rum node parent classifies it.
    expect(
      (await getCategoryTaxonomies(await getCategory('navy-style-rum'))).map(
        ({ slug }) => slug,
      ),
    ).toEqual(['indexotica-rum-classes']);
  });

  it('names every taxonomy covering a root category', async () => {
    // Rum is the cover of every rum taxonomy: all link from its page.
    expect(
      (await getCategoryTaxonomies(await getCategory('rum'))).map(({ slug }) => slug),
    ).toEqual(['indexotica-rum-classes', 'minimalist-tiki', 'smugglers-cove']);
  });

  it('returns nothing for a category no taxonomy covers or classifies', async () => {
    expect(await getCategoryTaxonomies(await getCategory('aged-rum'))).toEqual([]);
  });
});
