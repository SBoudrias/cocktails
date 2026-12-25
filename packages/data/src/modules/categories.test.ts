import { describe, expect, it } from 'vitest';
import {
  getCategory,
  getCategoryTaxonomy,
  getChildCategories,
  getClassifyingTaxonomyNodes,
  getMappedCategories,
  getRelatedCategories,
} from './categories';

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
