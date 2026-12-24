import { describe, expect, it } from 'vitest';
import { getCategory, getChildCategories, getRelatedCategories } from './categories';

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

describe('categories defined by a categorization system', () => {
  it('resolves a category whose definition is a system node', async () => {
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
    // list is the catalog's substitution wiring, not the system hierarchy.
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
