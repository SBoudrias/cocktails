import { describe, expect, it } from 'vitest';
import { getCategorizationSystems } from './categorization-systems';

// The shipped definitions: these are the systems the app and the data checks
// read, so the tests assert the shape of the real files rather than a fixture.
const systems = await getCategorizationSystems();

const system = (slug: string) => {
  const found = systems.find((candidate) => candidate.slug === slug);
  if (!found) throw new Error(`No categorization system ${slug}`);
  return found;
};

/** This system's node names, each mapped to the target system's node names. */
const mappingOf = (slug: string, targetName: string) =>
  system(slug).mapsTo?.[targetName] ?? {};

describe('getCategorizationSystems', () => {
  it('loads one system per file, slugged, each covering Rum', () => {
    expect(systems.map(({ slug, name, covers }) => ({ slug, name, covers }))).toEqual([
      { slug: 'minimalist-tiki', name: 'Minimalist Tiki', covers: ['Rum'] },
      { slug: 'smugglers-cove', name: "Smuggler's Cove", covers: ['Rum'] },
    ]);
  });

  it('gives every node a slug of its name', () => {
    expect(system('smugglers-cove').nodes[0]).toMatchObject({
      name: 'Aged cachaça',
      slug: 'aged-cachaca',
    });
  });

  it('nests every node under its own system, down to a cover', () => {
    for (const { slug, covers = [], nodes } of systems) {
      const byName = new Map(nodes.map((node) => [node.name, node]));

      for (const node of nodes) {
        // A parent names a node of the system or one of its covers, which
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

  it('maps every node into every other system covering the same spirit', () => {
    for (const { slug, mapsTo = {}, nodes } of systems) {
      const others = systems.filter(
        (other) => other.slug !== slug && other.covers?.some((cover) => cover === 'Rum'),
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

  it('names only nodes the target system declares', () => {
    for (const { slug, mapsTo = {} } of systems) {
      for (const [targetName, mapping] of Object.entries(mapsTo)) {
        const target = systems.find((candidate) => candidate.name === targetName);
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

  it("marks the Smuggler's Cove nodes the book has no category for as extensions", () => {
    const extensions = system('smugglers-cove')
      .nodes.filter((node) => node.extension)
      .map((node) => node.name);

    // The book's own categories need no mark; the catalog's substitution
    // additions do.
    expect(system('smugglers-cove').nodes.length - extensions.length).toBe(14);
    expect(system('minimalist-tiki').nodes.some((node) => node.extension)).toBe(false);
    expect(extensions).toMatchInlineSnapshot(`
      [
        "Aged rum",
        "Barbados rum",
        "Black blended rum (Demerara)",
        "Black blended rum (Jamaica)",
        "Black pot still unaged rum",
        "Blended aged rum (Barbados)",
        "Blended aged rum (Demerara)",
        "Blended aged rum (Jamaica)",
        "Blended lightly aged rum (Barbados)",
        "Blended lightly aged rum (Demerara)",
        "Blended lightly aged rum (Jamaica)",
        "Charanda",
        "Coconut rum",
        "Flavored rum",
        "Jamaican overproof rum",
        "Jamaican rum",
        "Navy strength Jamaican rum",
        "Navy style rum",
        "Overproof rum",
        "Pineapple rum",
        "Pot still lightly aged overproof rum",
        "Pot still lightly aged rum (New England)",
        "Pot still unaged overproof rum",
        "Rum",
        "Spiced rum",
      ]
    `);
  });

  it("maps each Minimalist Tiki style into its Smuggler's Cove node", () => {
    expect(mappingOf('minimalist-tiki', "Smuggler's Cove")).toMatchInlineSnapshot(`
      {
        "Aged Demerara rum": [
          "Blended aged rum (Demerara)",
        ],
        "Aged Jamaican rum": [
          "Black blended rum (Jamaica)",
          "Blended aged rum (Jamaica)",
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
          "Jamaican overproof rum",
          "Pot still lightly aged overproof rum",
          "Pot still unaged overproof rum",
        ],
        "Unaged cane juice rum": [
          "Rhum agricole blanc",
          "Unaged cachaça",
        ],
      }
    `);
  });
});
