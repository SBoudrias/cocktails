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
        'navy-strength-jamaican-rum',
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

  it('keeps the catalog substitution tree around a node-defined category', async () => {
    // The island variant is still a loose file under Aged rum; its parent
    // list is the catalog's substitution wiring, not the taxonomy hierarchy.
    const jamaica = await getCategory('blended-aged-rum-jamaica');

    expect(jamaica.parents.map(({ slug }) => slug)).toEqual([
      'blended-aged-rum',
      'jamaican-rum',
    ]);
    expect((await getRelatedCategories(jamaica)).map(({ slug }) => slug))
      .toMatchInlineSnapshot(`
      [
        "blended-aged-rum",
        "blended-aged-rum-barbados",
        "blended-aged-rum-demerara",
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
    // The island variant is a catalog category no taxonomy defines.
    expect(
      await getCategoryTaxonomy(await getCategory('blended-aged-rum-jamaica')),
    ).toBeUndefined();
  });
});

describe('getMappedCategories', () => {
  it("lists what the other taxonomy calls a node's category", async () => {
    const mappings = await getMappedCategories(await getCategory('blended-aged-rum'));

    expect(
      mappings.map(({ taxonomy, categories }) => ({
        taxonomy,
        categories: categories.map(({ slug }) => slug),
      })),
    ).toEqual([
      {
        taxonomy: { name: 'Minimalist Tiki', slug: 'minimalist-tiki' },
        categories: ['aged-demerara-rum', 'aged-jamaican-rum', 'moderately-aged-rum'],
      },
    ]);
  });

  it('leaves out a taxonomy the node deliberately maps to nothing in', async () => {
    // Black pot still rum maps to Minimalist Tiki as an empty list.
    expect(await getMappedCategories(await getCategory('black-pot-still-rum'))).toEqual(
      [],
    );
  });

  it('maps a loose island variant by its own block, not its node', async () => {
    // Blended aged rum (Jamaica) is not a node: its own mapsTo narrows the
    // three styles of its parent node down to Minimalist Tiki's Jamaican one.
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
    ]);
  });

  it('keeps a loose category mapping to an empty list out of every taxonomy', async () => {
    // Black pot still unaged rum mirrors its node, which maps to nothing.
    expect(
      await getMappedCategories(await getCategory('black-pot-still-unaged-rum')),
    ).toEqual([]);
  });
});

describe('getClassifyingTaxonomyNodes', () => {
  it('walks a loose category up to the taxonomy node that classifies it', async () => {
    // Blended aged rum (Jamaica) hangs under the Smuggler's Cove node and a
    // loose island variant: only the node classifies it, and the
    // meta-category above the node stays out.
    const nodes = await getClassifyingTaxonomyNodes(
      await getCategory('blended-aged-rum-jamaica'),
    );

    expect(nodes.map(({ slug }) => slug)).toEqual(['blended-aged-rum']);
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

    // The meta-category's 13 direct categories; the island variants under
    // Blended aged rum are grandchildren and stay out.
    expect(slugs).toHaveLength(13);
    expect(slugs).not.toContain('blended-aged-rum-jamaica');
    expect(slugs).toEqual(slugs.toSorted());
  });
});

describe('getSiblingGroups', () => {
  it('groups the siblings under each parent of a multi-parent category', async () => {
    const groups = await getSiblingGroups(await getCategory('blended-aged-rum-jamaica'));

    expect(
      groups.map(({ parent, siblings }) => ({
        parent: parent.slug,
        siblings: siblings.map(({ slug }) => slug).toSorted(),
      })),
    ).toEqual([
      {
        parent: 'blended-aged-rum',
        siblings: ['blended-aged-rum-barbados', 'blended-aged-rum-demerara'],
      },
      {
        parent: 'jamaican-rum',
        siblings: [
          'blended-lightly-aged-rum-jamaica',
          'jamaican-overproof-rum',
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
    // Blended aged rum (Jamaica) is no node: its node parent classifies it.
    expect(
      (await getCategoryTaxonomies(await getCategory('blended-aged-rum-jamaica'))).map(
        ({ slug }) => slug,
      ),
    ).toEqual(['smugglers-cove']);
  });

  it('names every taxonomy covering a root category', async () => {
    // Rum is the cover of both taxonomies: both link from its page.
    expect(
      (await getCategoryTaxonomies(await getCategory('rum'))).map(({ slug }) => slug),
    ).toEqual(['minimalist-tiki', 'smugglers-cove']);
  });

  it('returns nothing for a category no taxonomy covers or classifies', async () => {
    expect(await getCategoryTaxonomies(await getCategory('aged-rum'))).toEqual([]);
  });
});
