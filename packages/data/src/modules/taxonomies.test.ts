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
    expect(taxonomy('minimalist-tiki').refs).toBeUndefined();
  });

  it('nests every node under its own taxonomy, down to a cover', () => {
    for (const { slug, covers = [], nodes } of taxonomies) {
      const byName = new Map(nodes.map((node) => [node.name, node]));

      for (const node of nodes) {
        // A parent names a node of the taxonomy or one of its covers, which
        // ends the walk: Minimalist Tiki's styles hang straight off Rum.
        const lineage = new Set<string>();
        let current = node;
        let reachedCover = false;
        while (!reachedCover) {
          const parent = current.parents?.[0];
          if (!parent || lineage.has(parent)) break;
          lineage.add(current.name);
          if (covers.includes(parent)) {
            reachedCover = true;
            break;
          }
          const next = byName.get(parent);
          if (!next) break;
          current = next;
        }
        expect(
          reachedCover || covers.includes(current.name),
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

  it("holds the book's 21 categories under its two meta-categories", () => {
    const byParent: Record<string, string[]> = {};
    for (const node of taxonomy('smugglers-cove').nodes) {
      for (const parent of node.parents ?? []) {
        byParent[parent] = [...(byParent[parent] ?? []), node.name];
      }
    }

    expect(byParent).toMatchInlineSnapshot(`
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
