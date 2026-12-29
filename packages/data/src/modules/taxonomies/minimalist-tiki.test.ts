import { describe, expect, it } from 'vitest';
import { getIngredientsForTaxonomy, getTaxonomyNodeCounts } from '../ingredients';
import { getTaxonomy } from '../taxonomies';

// Minimalist Tiki: the ten rum styles the book names, each mapped into the
// Smuggler's Cove classes holding the same spirit.
const tiki = await getTaxonomy('minimalist-tiki');

describe('the Minimalist Tiki taxonomy', () => {
  it('keeps the taxonomy-level refs the file declares', () => {
    expect(tiki.refs).toMatchInlineSnapshot(`
      [
        {
          "name": "Cocktail Wonk",
          "type": "website",
          "url": "https://cocktailwonk.com/2023/06/nine-essential-tiki-rum-styles.html",
        },
      ]
    `);
  });

  it("keeps the Minimalist Tiki styles in the book's order, unaged before aged cane juice", () => {
    expect(tiki.nodes.map((node) => node.name)).toMatchInlineSnapshot(`
      [
        "Jamaican rum (moderately aged)",
        "Jamaican rum (caramel forward)",
        "Lightly aged and filtered rum",
        "Moderately aged rum",
        "Demerara rum (moderately aged)",
        "Demerara rum (151 proof)",
        "Jamaican overproof rum (unaged)",
        "Cane juice rum (unaged)",
        "Aged cane juice rum",
        "Blended multi-region rum (clear)",
      ]
    `);
  });

  it("maps each Minimalist Tiki style into its Smuggler's Cove node", () => {
    expect(tiki.mapsTo?.["Smuggler's Cove"] ?? {}).toMatchInlineSnapshot(`
      {
        "Aged cane juice rum": [
          "Aged cachaça",
          "Cane coffey still aged rum",
          "Cane pot still aged rum",
          "Rhum agricole vieux",
        ],
        "Blended multi-region rum (clear)": [
          "Blended lightly aged rum",
        ],
        "Cane juice rum (unaged)": [
          "Cane pot still unaged rum",
          "Rhum agricole blanc",
          "Unaged cachaça",
        ],
        "Demerara rum (151 proof)": [
          "Black blended overproof rum",
        ],
        "Demerara rum (moderately aged)": [
          "Blended aged rum (Demerara)",
        ],
        "Jamaican overproof rum (unaged)": [
          "Pot still lightly aged rum",
          "Pot still lightly aged overproof rum",
        ],
        "Jamaican rum (caramel forward)": [
          "Black pot still rum",
        ],
        "Jamaican rum (moderately aged)": [
          "Blended aged rum (Jamaica)",
        ],
        "Lightly aged and filtered rum": [
          "Blended lightly aged rum",
        ],
        "Moderately aged rum": [
          "Blended aged rum",
          "Blended aged rum (Barbados)",
          "Column still aged rum",
        ],
      }
    `);
  });

  it('counts the bottles filed under each node, not the classes it maps to', async () => {
    const counts = await getTaxonomyNodeCounts(tiki);

    // The bottles tagged with a Minimalist Tiki class, matching what the
    // category's own page lists: Smuggler's Cove's bottles never count here.
    expect(counts.size).toBe(10);
    expect(counts.get('moderately-aged-rum')).toBe(58);
    expect(counts.get('demerara-rum-151-proof')).toBe(4);
    expect(counts.get('jamaican-rum-moderately-aged')).toBe(16);
    expect(counts.get('jamaican-overproof-rum-unaged')).toBe(5);
  });

  it('gathers the bottles of the classes its nodes map to', async () => {
    // No bottle declares a Minimalist Tiki node: every bottle the taxonomy
    // lists comes from the Smuggler's Cove classes its nodes map to.
    const bottles = await getIngredientsForTaxonomy(tiki);
    const bottleSlugs = bottles.map(({ slug }) => slug);

    expect(bottleSlugs).toContain('wray-and-nephew-white-overproof');
    expect(bottleSlugs).toContain('appleton-12');
    expect(bottleSlugs).toContain('avua-amburana');
    expect(new Set(bottleSlugs).size).toBe(bottleSlugs.length);
  });
});
