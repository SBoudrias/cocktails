import { describe, expect, it } from 'vitest';
import { getCategory, getMappedCategories } from '../categories';
import {
  getIngredientRecipeCounts,
  getIngredientsForCategory,
  getIngredientsForTaxonomy,
  getTaxonomyNodeCounts,
} from '../ingredients';
import { getTaxonomy } from '../taxonomies';
import { childrenByParent } from './helpers';

// Smuggler's Cove, the book taxonomy the app's rum classification follows.
const coves = await getTaxonomy('smugglers-cove');

describe("the Smuggler's Cove taxonomy", () => {
  it('loads by its page slug, the book and its 23 classes', () => {
    expect(coves.name).toBe("Smuggler's Cove");
    expect(coves.nodes).toHaveLength(23);
  });

  it("holds the book's categories and regional splits under its two meta-categories", () => {
    expect(childrenByParent(coves)).toMatchInlineSnapshot(`
      {
        "Black blended rum": [
          "Black pot still rum",
        ],
        "Blended aged rum": [
          "Blended aged rum (Barbados)",
          "Blended aged rum (Demerara)",
          "Blended aged rum (Jamaica)",
        ],
        "Blended lightly aged rum": [
          "Blended lightly aged rum (Jamaica)",
        ],
        "Fresh cane juice rums": [
          "Cane coffey still aged rum",
          "Cane pot still unaged rum",
          "Cane pot still aged rum",
          "Rhum agricole blanc",
          "Rhum agricole vieux",
          "Unaged cachaça",
          "Aged cachaça",
        ],
        "Molasses and evaporated cane rums": [
          "Pot still lightly aged rum",
          "Pot still lightly aged overproof rum",
          "Pot still aged rum",
          "Blended lightly aged rum",
          "Blended aged rum",
          "Column still lightly aged rum",
          "Column still aged rum",
          "Black blended rum",
          "Black blended overproof rum",
        ],
        "Rum": [
          "Molasses and evaporated cane rums",
          "Fresh cane juice rums",
        ],
      }
    `);
  });

  it("counts each node's whole subtree, a meta-category included", async () => {
    const counts = await getTaxonomyNodeCounts(coves);

    // The meta-category counts its 9 child categories and their own
    // children — the same number its category page shows.
    expect(counts.get('molasses-and-evaporated-cane-rums')).toBe(137);
    expect(counts.get('fresh-cane-juice-rums')).toBe(48);
    expect(counts.get('blended-aged-rum')).toBe(39);
    expect(counts.get('blended-aged-rum-jamaica')).toBe(7);
    expect(counts.get('blended-aged-rum-demerara')).toBe(4);
    expect(counts.get('pot-still-lightly-aged-overproof-rum')).toBe(8);
    // Kōloa Kauaʻi White filed under Pot still lightly aged rum, Don Q 151
    // left Black blended overproof rum: the light column-still 151 fits no
    // Smuggler's Cove class, so the node keeps its 7 bottles.
    expect(counts.get('pot-still-lightly-aged-rum')).toBe(4);
    expect(counts.get('black-blended-overproof-rum')).toBe(7);
  });

  it('leaves out the bottles of the classes a node maps to', async () => {
    // Coruba declares Black blended rum's own class and Minimalist Tiki's
    // Jamaican rum (caramel forward), one of the classes it maps to: the row
    // counts the 13 bottles filed under Black blended rum, so it says the
    // same number the category's page lists.
    const counts = await getTaxonomyNodeCounts(coves);
    const own = await getIngredientsForCategory(await getCategory('black-blended-rum'));
    const mappedLists = await Promise.all(
      (await getMappedCategories(await getCategory('black-blended-rum'))).flatMap(
        ({ categories }) =>
          categories.map((mappedCategory) => getIngredientsForCategory(mappedCategory)),
      ),
    );

    expect(own.map(({ slug }) => slug)).toContain('coruba');
    expect(mappedLists.flat().map(({ slug }) => slug)).toContain('el-dorado-12-year');
    expect(counts.get('black-blended-rum')).toBe(own.length);
    expect(counts.get('black-blended-rum')).toBe(13);
  });

  it("unions its nodes' members, most-used first, each bottle once", async () => {
    const bottles = await getIngredientsForTaxonomy(coves);
    const bottleSlugs = bottles.map(({ slug }) => slug);

    // Every bottle of the taxonomy's nodes, each once — Don Q 151 carries no
    // Smuggler's Cove class, so it is of none of them.
    expect(bottleSlugs).toContain('angostura-1919-rum');
    expect(bottleSlugs).not.toContain('don-q-151');
    expect(bottleSlugs).toHaveLength(185);
    // Most-used first: the recipe counts descend.
    const recipeCounts = await getIngredientRecipeCounts();
    const counts = bottleSlugs.map((slug) => recipeCounts.get(slug) ?? 0);
    expect(counts).toEqual(counts.toSorted((a, b) => b - a));
  });

  it('counts a bottle living in several nodes of the taxonomy once', async () => {
    const bottles = await getIngredientsForTaxonomy(coves);

    // Appleton 12 declares Blended aged rum (Jamaica), a child node: it sits
    // under that node's subtree and under its parent's alike.
    const nodesHoldingIt = await Promise.all(
      ['blended-aged-rum-jamaica', 'blended-aged-rum'].map(async (slug) =>
        (await getIngredientsForCategory(await getCategory(slug))).some(
          ({ slug: bottleSlug }) => bottleSlug === 'appleton-12',
        ),
      ),
    );
    expect(nodesHoldingIt).toEqual([true, true]);
    expect(bottles.filter(({ slug }) => slug === 'appleton-12')).toHaveLength(1);
    expect(new Set(bottles.map(({ slug }) => slug)).size).toBe(bottles.length);
  });
});
