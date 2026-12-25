import { describe, expect, it } from 'vitest';
import { getTaxonomies } from './taxonomies';

// The shipped definitions: these are the taxonomies the app and the data
// checks read, so the tests assert the shape of the real files rather than a
// fixture.
const taxonomies = await getTaxonomies();

const taxonomy = (slug: string) => {
  const found = taxonomies.find((candidate) => candidate.slug === slug);
  if (!found) throw new Error(`No taxonomy ${slug}`);
  return found;
};

/** This taxonomy's node names, each mapped to the target taxonomy's node names. */
const mappingOf = (slug: string, targetName: string) =>
  taxonomy(slug).mapsTo?.[targetName] ?? {};

/** Every parent a taxonomy's nodes declare, each listing its children in file order. */
const childrenByParent = (slug: string) => {
  const byParent: Record<string, string[]> = {};
  for (const node of taxonomy(slug).nodes) {
    for (const parent of node.parents ?? []) {
      byParent[parent] = [...(byParent[parent] ?? []), node.name];
    }
  }
  return byParent;
};

describe('getTaxonomies', () => {
  it('loads one taxonomy per file, slugged, each covering its spirit', () => {
    expect(taxonomies.map(({ slug, name, covers }) => ({ slug, name, covers }))).toEqual([
      { slug: 'gin', name: 'Gin', covers: ['Gin'] },
      { slug: 'minimalist-tiki', name: 'Minimalist Tiki', covers: ['Rum'] },
      { slug: 'smugglers-cove', name: "Smuggler's Cove", covers: ['Rum'] },
      { slug: 'whiskey', name: 'Whiskey', covers: ['Whiskey'] },
    ]);
  });

  it('gives every node a slug of its name', () => {
    expect(taxonomy('smugglers-cove').nodes[0]).toMatchObject({
      name: 'Aged cachaça',
      slug: 'aged-cachaca',
    });
  });

  it('keeps the taxonomy-level refs each file declares', () => {
    expect(taxonomy('gin').refs).toMatchInlineSnapshot(`
      [
        {
          "channel": "anders-erickson",
          "type": "youtube",
          "videoId": "6SlljhQsjDY",
        },
      ]
    `);
    expect(taxonomy('whiskey').refs).toMatchInlineSnapshot(`
      [
        {
          "channel": "anders-erickson",
          "type": "youtube",
          "videoId": "yqniYWLN6PE",
        },
        {
          "channel": "anders-erickson",
          "type": "youtube",
          "videoId": "uGGDZgPHSas",
        },
      ]
    `);
    expect(taxonomy('minimalist-tiki').refs).toEqual([]);
  });

  it('nests every node under its own taxonomy, down to a cover', () => {
    for (const { slug, covers = [], nodes } of taxonomies) {
      const byName = new Map(nodes.map((node) => [node.name, node]));

      // Every parent a node declares must ground it: a node reaches a cover
      // when each of its parents does, so a second parent is walked as well
      // as the first — Whisky (Islay Scotch) names both its single malt
      // class and Whisky (peated), and both hang off Whiskey.
      const reachesCover = (name: string, lineage: Set<string>): boolean => {
        if (covers.includes(name)) return true;
        if (lineage.has(name)) return false;
        const node = byName.get(name);
        if (!node) return false;
        // A node with no parents is the taxonomy's own root, which is only
        // grounded when it is a cover — checked above.
        const parents = node.parents ?? [];
        if (parents.length === 0) return false;

        const nextLineage = new Set([...lineage, name]);
        return parents.every((parent) => reachesCover(parent, nextLineage));
      };

      for (const node of nodes) {
        expect(
          reachesCover(node.name, new Set()),
          `${slug}:${node.name} reaches a cover`,
        ).toBe(true);
      }
    }
  });

  it('maps every node into every other taxonomy covering the same spirit', () => {
    for (const { slug, covers = [], mapsTo = {}, nodes } of taxonomies) {
      const others = taxonomies.filter(
        (other) =>
          other.slug !== slug && other.covers?.some((cover) => covers.includes(cover)),
      );

      expect(Object.keys(mapsTo).toSorted(), slug).toEqual(
        others.map((other) => other.name).toSorted(),
      );
      for (const other of others) {
        expect(
          Object.keys(mapsTo[other.name] ?? {}).toSorted(),
          `${slug} → ${other.name}`,
        ).toEqual(nodes.map((node) => node.name).toSorted());
      }
    }
  });

  it('names only nodes the target taxonomy declares', () => {
    for (const { slug, mapsTo = {} } of taxonomies) {
      for (const [targetName, mapping] of Object.entries(mapsTo)) {
        const target = taxonomies.find((candidate) => candidate.name === targetName);
        const targetNodeNames = new Set(target?.nodes.map((node) => node.name));

        for (const [ownNode, targetNodes] of Object.entries(mapping)) {
          for (const targetNode of targetNodes) {
            expect(
              targetNodeNames.has(targetNode),
              `${slug}:${ownNode} → ${targetNode}`,
            ).toBe(true);
          }
        }
      }
    }
  });

  it('holds every gin style flat under the Gin cover', () => {
    expect(childrenByParent('gin')).toMatchInlineSnapshot(`
      {
        "Gin": [
          "Old Tom gin",
          "London dry gin",
          "Dry gin",
          "Gin (Plymouth)",
          "Gin (navy strength)",
          "Gin (New American)",
          "Gin (barrel aged)",
        ],
      }
    `);
  });

  it('hangs the Scotch types under Whisky (Scotch) and the localities under single malt', () => {
    expect(childrenByParent('whiskey')).toMatchInlineSnapshot(`
      {
        "Whiskey": [
          "Whiskey (Bourbon)",
          "Whiskey (rye)",
          "Whiskey (straight corn)",
          "Whiskey (double oaked)",
          "Whiskey (Irish)",
          "Whiskey (Japanese)",
          "Whisky (peated)",
          "Whisky (Scotch)",
        ],
        "Whisky (Scotch)": [
          "Whisky (single malt Scotch)",
          "Whisky (single grain Scotch)",
          "Whisky (blended malt Scotch)",
          "Whisky (blended grain Scotch)",
          "Whisky (blended Scotch)",
        ],
        "Whisky (peated)": [
          "Whisky (Islay Scotch)",
        ],
        "Whisky (single malt Scotch)": [
          "Whisky (Islay Scotch)",
          "Whisky (Speyside)",
          "Whisky (Highland)",
          "Whisky (Lowland)",
          "Whisky (Campbeltown)",
        ],
      }
    `);
  });

  it('grounds Whisky (Islay Scotch) on its single malt and its peated parents', () => {
    const islay = taxonomy('whiskey').nodes.find(
      (node) => node.name === 'Whisky (Islay Scotch)',
    );

    expect(islay?.parents).toEqual(['Whisky (single malt Scotch)', 'Whisky (peated)']);
  });

  it("holds the book's 21 categories under its two meta-categories", () => {
    expect(childrenByParent('smugglers-cove')).toMatchInlineSnapshot(`
      {
        "Fresh cane juice rums": [
          "Aged cachaça",
          "Cane coffey still aged rum",
          "Cane pot still aged rum",
          "Cane pot still unaged rum",
          "Rhum agricole blanc",
          "Rhum agricole long aged",
          "Rhum agricole vieux",
          "Unaged cachaça",
        ],
        "Molasses and evaporated cane rums": [
          "Black blended overproof rum",
          "Black blended rum",
          "Black pot still rum",
          "Blended aged rum",
          "Blended lightly aged rum",
          "Blended long aged rum",
          "Column still aged rum",
          "Column still lightly aged rum",
          "Column still long aged rum",
          "Pot still aged rum",
          "Pot still lightly aged rum",
          "Pot still long aged rum",
          "Pot still unaged rum",
        ],
        "Rum": [
          "Fresh cane juice rums",
          "Molasses and evaporated cane rums",
        ],
      }
    `);
  });

  it("maps each Minimalist Tiki style into its Smuggler's Cove node", () => {
    expect(mappingOf('minimalist-tiki', "Smuggler's Cove")).toMatchInlineSnapshot(`
      {
        "Aged Demerara rum": [
          "Blended aged rum",
        ],
        "Aged Jamaican rum": [
          "Black blended rum",
          "Blended aged rum",
        ],
        "Aged cane juice rum": [
          "Aged cachaça",
          "Cane coffey still aged rum",
          "Rhum agricole vieux",
        ],
        "Lightly aged/filtered rum": [
          "Blended lightly aged rum",
          "Pot still lightly aged rum",
        ],
        "Moderately aged rum": [
          "Blended aged rum",
          "Column still aged rum",
        ],
        "Overproof Demerara rum": [
          "Black blended overproof rum",
        ],
        "Unaged Jamaican overproof rum": [
          "Pot still unaged rum",
        ],
        "Unaged cane juice rum": [
          "Rhum agricole blanc",
          "Unaged cachaça",
        ],
      }
    `);
  });
});
