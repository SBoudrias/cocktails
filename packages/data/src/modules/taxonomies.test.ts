import { describe, expect, it } from 'vitest';
import { getCategory } from './categories';
import { getTaxonomies, getTaxonomy } from './taxonomies';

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

describe('getTaxonomy', () => {
  it('returns a taxonomy by its page slug', async () => {
    const coves = await getTaxonomy('smugglers-cove');

    expect(coves.name).toBe("Smuggler's Cove");
    expect(coves.nodes).toHaveLength(23);
  });

  it('throws for an unknown slug', async () => {
    await expect(getTaxonomy('no-such-taxonomy')).rejects.toThrow(
      'Taxonomy not found: no-such-taxonomy',
    );
  });
});

describe('getTaxonomies', () => {
  it('loads one taxonomy per file, slugged, each covering its spirit', () => {
    expect(taxonomies.map(({ slug, name, covers }) => ({ slug, name, covers }))).toEqual([
      { slug: 'agave', name: 'Agave', covers: ['Tequila', 'Mezcal'] },
      { slug: 'amaro', name: 'Amaro', covers: ['Amaro', 'Bitter apéritif'] },
      { slug: 'anise', name: 'Anise', covers: ['Anise'] },
      { slug: 'brandy', name: 'Brandy', covers: ['Brandy'] },
      {
        slug: 'fortified-and-aromatized-wines',
        name: 'Fortified & aromatized wines',
        covers: ['Fortified & aromatized wines'],
      },
      { slug: 'gin', name: 'Gin', covers: ['Gin'] },
      { slug: 'minimalist-tiki', name: 'Minimalist Tiki', covers: ['Rum'] },
      { slug: 'orange-liqueur', name: 'Orange liqueur', covers: ['Orange liqueur'] },
      { slug: 'smugglers-cove', name: "Smuggler's Cove", covers: ['Rum'] },
      { slug: 'whiskey', name: 'Whiskey', covers: ['Whiskey'] },
    ]);
  });

  it('gives every node a slug of its name', () => {
    expect(taxonomy('smugglers-cove').nodes[0]).toMatchObject({
      name: 'Molasses and evaporated cane rums',
      slug: 'molasses-and-evaporated-cane-rums',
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
    expect(taxonomy('minimalist-tiki').refs).toMatchInlineSnapshot(`
      [
        {
          "name": "Cocktail Wonk",
          "type": "website",
          "url": "https://cocktailwonk.com/2023/06/nine-essential-tiki-rum-styles.html",
        },
      ]
    `);
  });

  it('nests every node under its own taxonomy, down to a cover', () => {
    for (const { slug, covers = [], nodes } of taxonomies) {
      const byName = new Map(nodes.map((node) => [node.name, node]));

      // Every parent a node declares must ground it: a node reaches a cover
      // when each of its parents does, so a second parent is walked as well
      // as the first — Scotch (Islay) names both its single malt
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
          "Genever",
          "Sloe gin",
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

  it('hangs the Scotch types under Scotch and the localities under single malt', () => {
    expect(childrenByParent('whiskey')).toMatchInlineSnapshot(`
      {
        "Scotch": [
          "Scotch (single malt)",
          "Scotch (single grain)",
          "Scotch (blended malt)",
          "Scotch (blended grain)",
          "Scotch (blended)",
        ],
        "Scotch (single malt)": [
          "Scotch (Islay)",
          "Scotch (Speyside)",
          "Scotch (Highland)",
          "Scotch (Lowland)",
          "Scotch (Campbeltown)",
        ],
        "Whiskey": [
          "Whiskey (Bourbon)",
          "Whiskey (rye)",
          "Whiskey (straight corn)",
          "Whiskey (Irish)",
          "Whiskey (Japanese)",
          "Whisky (peated)",
          "Scotch",
        ],
        "Whiskey (Bourbon)": [
          "Whiskey (double oaked)",
        ],
        "Whisky (peated)": [
          "Scotch (Islay)",
        ],
      }
    `);
  });

  it('grounds Scotch (Islay) on its single malt and its peated parents', () => {
    const islay = taxonomy('whiskey').nodes.find(
      (node) => node.name === 'Scotch (Islay)',
    );

    expect(islay?.parents).toEqual(['Scotch (single malt)', 'Whisky (peated)']);
  });

  it("holds the book's categories and regional splits under its two meta-categories", () => {
    expect(childrenByParent('smugglers-cove')).toMatchInlineSnapshot(`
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

  it("keeps the Minimalist Tiki styles in the book's order, unaged before aged cane juice", () => {
    expect(taxonomy('minimalist-tiki').nodes.map((node) => node.name))
      .toMatchInlineSnapshot(`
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
    expect(mappingOf('minimalist-tiki', "Smuggler's Cove")).toMatchInlineSnapshot(`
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
});

// The agave taxonomy: one file covering two spirits, tequila from
// NOM-006-SCFI-2012 and mezcal from NOM-070-SCFI-2016, each hanging off its
// own cover. Its own block so the agave nodes are read apart from the rum
// ones.
describe('the agave taxonomy', () => {
  const agave = taxonomy('agave');
  const nodesOf = (cover: string) => {
    const nodes = agave.nodes.filter((node) => node.parents?.[0] === cover);
    return nodes.map((node) => node.name).toSorted();
  };

  it('covers Tequila and Mezcal, both of which stay root categories', () => {
    expect(agave.covers).toEqual(['Tequila', 'Mezcal']);
  });

  it('hangs the tequila classes off the Tequila cover', () => {
    expect(nodesOf('Tequila')).toMatchInlineSnapshot(`
      [
        "Tequila (blanco)",
        "Tequila añejo",
        "Tequila extra añejo",
        "Tequila joven (oro)",
        "Tequila reposado",
      ]
    `);
  });

  it('hangs the mezcal classes off the Mezcal cover', () => {
    expect(nodesOf('Mezcal')).toMatchInlineSnapshot(`
      [
        "Mezcal abocado",
        "Mezcal ancestral",
        "Mezcal artesanal",
        "Mezcal añejo",
        "Mezcal destilado con",
        "Mezcal joven (blanco)",
        "Mezcal madurado en vidrio",
        "Mezcal reposado",
      ]
    `);
  });

  it('holds the 16 NOM nodes, every one under a cover or another node of its cover', () => {
    expect(agave.nodes.map((node) => `${node.parents?.[0]} › ${node.name}`).toSorted())
      .toMatchInlineSnapshot(`
      [
        "Mezcal › Mezcal abocado",
        "Mezcal › Mezcal ancestral",
        "Mezcal › Mezcal artesanal",
        "Mezcal › Mezcal añejo",
        "Mezcal › Mezcal destilado con",
        "Mezcal › Mezcal joven (blanco)",
        "Mezcal › Mezcal madurado en vidrio",
        "Mezcal › Mezcal reposado",
        "Tequila (blanco) › High-proof tequila (blanco)",
        "Tequila (blanco) › Tequila ancestral",
        "Tequila añejo › Tequila cristalino",
        "Tequila › Tequila (blanco)",
        "Tequila › Tequila añejo",
        "Tequila › Tequila extra añejo",
        "Tequila › Tequila joven (oro)",
        "Tequila › Tequila reposado",
      ]
    `);
  });

  it('grounds both covers through the nodes hanging off them', () => {
    for (const cover of agave.covers ?? []) {
      expect(nodesOf(cover).length, cover).toBeGreaterThan(0);
    }
  });

  it('nests the bar-side tequila classes under the class they come from', () => {
    const parentOf = (name: string) =>
      agave.nodes.find((node) => node.name === name)?.parents?.[0];

    expect(parentOf('Tequila cristalino')).toBe('Tequila añejo');
    expect(parentOf('Tequila ancestral')).toBe('Tequila (blanco)');
    expect(parentOf('High-proof tequila (blanco)')).toBe('Tequila (blanco)');
  });
});

// The brandy taxonomy: the grape spine, its own family for the grape marc,
// and the fruit and botanical eau-de-vie hung off the Brandy cover.
describe('the brandy taxonomy', () => {
  const brandy = taxonomy('brandy');
  const parentOf = (name: string) =>
    brandy.nodes.find((node) => node.name === name)?.parents?.[0];
  const substitutable = (name: string) =>
    brandy.nodes.find((node) => node.name === name)?.substitutable;

  it('covers Brandy, a root category of its own', () => {
    expect(brandy.covers).toEqual(['Brandy']);
  });

  it('keeps the authored order: the grape spine first, then the fruit branch', () => {
    expect(brandy.nodes.map((node) => node.name)).toMatchInlineSnapshot(`
      [
        "Grape brandy",
        "Aged grape brandy",
        "Cognac",
        "Armagnac",
        "Spanish brandy",
        "Brandy (grapes)",
        "Unaged grape brandy",
        "Pisco",
        "Peruvian pisco",
        "Chilean pisco",
        "Aged pisco",
        "Blanche Armagnac",
        "Grape marc brandy",
        "Grappa",
        "Fruit brandy",
        "Apple brandy",
        "Calvados",
        "Applejack",
        "Pear brandy",
        "Plum brandy",
        "Cherry brandy",
        "Raspberry brandy",
        "Apricot brandy",
        "Peach brandy",
        "Mango brandy",
        "Guava brandy",
        "Botanical brandy",
        "Basil eau-de-vie",
        "Douglas fir eau-de-vie",
        "Carrot eau-de-vie",
        "Hazelnut eau-de-vie",
        "Shiso eau-de-vie",
        "Tomato brandy",
      ]
    `);
  });

  it('hangs the grape, marc, fruit and botanical classes off the Brandy cover', () => {
    expect(childrenByParent('brandy')).toMatchInlineSnapshot(`
      {
        "Aged grape brandy": [
          "Cognac",
          "Armagnac",
          "Spanish brandy",
          "Brandy (grapes)",
        ],
        "Apple brandy": [
          "Calvados",
          "Applejack",
        ],
        "Botanical brandy": [
          "Basil eau-de-vie",
          "Douglas fir eau-de-vie",
          "Carrot eau-de-vie",
          "Hazelnut eau-de-vie",
          "Shiso eau-de-vie",
          "Tomato brandy",
        ],
        "Brandy": [
          "Grape brandy",
          "Grape marc brandy",
          "Fruit brandy",
          "Botanical brandy",
        ],
        "Fruit brandy": [
          "Apple brandy",
          "Pear brandy",
          "Plum brandy",
          "Cherry brandy",
          "Raspberry brandy",
          "Apricot brandy",
          "Peach brandy",
          "Mango brandy",
          "Guava brandy",
        ],
        "Grape brandy": [
          "Aged grape brandy",
          "Unaged grape brandy",
        ],
        "Grape marc brandy": [
          "Grappa",
        ],
        "Pisco": [
          "Peruvian pisco",
          "Chilean pisco",
          "Aged pisco",
        ],
        "Unaged grape brandy": [
          "Pisco",
          "Blanche Armagnac",
        ],
      }
    `);
  });

  it('keeps the aged and unaged grape brandies apart and the marc in its own family', () => {
    expect(parentOf('Unaged grape brandy')).toBe('Grape brandy');
    expect(parentOf('Grappa')).toBe('Grape marc brandy');
    expect(parentOf('Applejack')).toBe('Apple brandy');
    expect(parentOf('Tomato brandy')).toBe('Botanical brandy');
  });

  it('carries the pisco country splits as nodes under Pisco', () => {
    expect(parentOf('Peruvian pisco')).toBe('Pisco');
    expect(parentOf('Chilean pisco')).toBe('Pisco');
    expect(parentOf('Aged pisco')).toBe('Pisco');
  });

  it('marks the branches that do not substitute for each other', () => {
    expect(substitutable('Grape brandy')).toBe(false);
    expect(substitutable('Fruit brandy')).toBe(false);
    expect(substitutable('Botanical brandy')).toBe(false);
    expect(substitutable('Apple brandy')).toBeUndefined();
  });
});

// The anise taxonomy: the EU aniseed spirit classes plus absinthe, hung off a
// new Anise root the four anise families previously lacked.
describe('the anise taxonomy', () => {
  const anise = taxonomy('anise');
  const parentOf = (name: string) =>
    anise.nodes.find((node) => node.name === name)?.parents?.[0];

  it('covers Anise, a root category of its own', () => {
    expect(anise.covers).toEqual(['Anise']);
  });

  it('hangs the anise styles flat under the Anise cover, absinthe blanche under absinthe', () => {
    expect(childrenByParent('anise')).toMatchInlineSnapshot(`
      {
        "Absinthe": [
          "Absinthe blanche",
        ],
        "Anise": [
          "Absinthe",
          "Pastis",
          "Ouzo",
          "Sambuca",
        ],
        "Pastis": [
          "Pastis de Marseille",
        ],
      }
    `);
  });

  it('keeps the authored order: absinthe, then pastis, ouzo and the sambuca liqueur', () => {
    expect(anise.nodes.map((node) => node.name)).toMatchInlineSnapshot(`
      [
        "Absinthe",
        "Absinthe blanche",
        "Pastis",
        "Pastis de Marseille",
        "Ouzo",
        "Sambuca",
      ]
    `);
  });

  it('types Sambuca, the sweet one, as the only liqueur of the family', () => {
    expect(anise.nodes.find((node) => node.categoryType === 'liqueur')?.name).toBe(
      'Sambuca',
    );
  });

  it('leaves the caraway, dill and fennel drinks outside the taxonomy', () => {
    const names = anise.nodes.map((node) => node.name);

    expect(names).not.toContain('Aquavit');
    expect(names).not.toContain('Kümmel');
    expect(names).not.toContain('Fennel liqueur');
  });

  it('hangs the Marseille pastis standard under pastis', () => {
    expect(parentOf('Pastis de Marseille')).toBe('Pastis');
    expect(parentOf('Absinthe blanche')).toBe('Absinthe');
  });
});

// The orange liqueur taxonomy: the orange peel liqueurs, hung off the Orange
// liqueur cover the family already had, with the dry curaçao split out of the
// curaçao class and no style or form flagged as non-substituting.
describe('the orange liqueur taxonomy', () => {
  const orange = taxonomy('orange-liqueur');
  const parentOf = (name: string) =>
    orange.nodes.find((node) => node.name === name)?.parents?.[0];
  const substitutable = (name: string) =>
    orange.nodes.find((node) => node.name === name)?.substitutable;

  it('covers Orange liqueur, the root the family already hangs from', () => {
    expect(orange.covers).toEqual(['Orange liqueur']);
  });

  it('keeps the authored order: triple sec, the curaçao and its two forms, the shrubb', () => {
    expect(orange.nodes.map((node) => node.name)).toMatchInlineSnapshot(`
      [
        "Triple Sec",
        "Orange curaçao",
        "Dry curaçao",
        "Blue curaçao",
        "Orange shrubb",
      ]
    `);
  });

  it('hangs the dry and blue curaçao under Orange curaçao and the styles off the cover', () => {
    expect(childrenByParent('orange-liqueur')).toMatchInlineSnapshot(`
      {
        "Orange curaçao": [
          "Dry curaçao",
          "Blue curaçao",
        ],
        "Orange liqueur": [
          "Triple Sec",
          "Orange curaçao",
          "Orange shrubb",
        ],
      }
    `);
  });

  it('splits the dry curaçao out of the curaçao class the way the trade names it', () => {
    expect(parentOf('Dry curaçao')).toBe('Orange curaçao');
    expect(parentOf('Blue curaçao')).toBe('Orange curaçao');
    expect(parentOf('Triple Sec')).toBe('Orange liqueur');
    expect(parentOf('Orange shrubb')).toBe('Orange liqueur');
  });

  it('leaves the family substitution-friendly: no style or form keeps the others out', async () => {
    expect(substitutable('Triple Sec')).toBeUndefined();
    expect(substitutable('Orange curaçao')).toBeUndefined();

    const cover = await getCategory('orange-liqueur');
    expect(cover.substitutable).toBeUndefined();
  });
});

// The fortified shelf: the three appellations a bar keeps beside the
// aromatized wines and mistelles — one cover over classes from four different
// authorities, so each branch hangs off its own parent.
describe('the fortified & aromatized wines taxonomy', () => {
  const shelf = taxonomy('fortified-and-aromatized-wines');
  const parentOf = (name: string) =>
    shelf.nodes.find((node) => node.name === name)?.parents?.[0];
  const substitutable = (name: string) =>
    shelf.nodes.find((node) => node.name === name)?.substitutable;

  it('covers Fortified & aromatized wines, a root category of its own', () => {
    expect(shelf.covers).toEqual(['Fortified & aromatized wines']);
  });

  it('keeps the authored order: sherry, port, madeira, vermouth, quinquina, mistelle', () => {
    expect(shelf.nodes.map((node) => node.name)).toMatchInlineSnapshot(`
      [
        "Sherry",
        "Dry sherry",
        "Sherry (Fino)",
        "Sherry (Manzanilla)",
        "Sherry (Amontillado)",
        "Sherry (Oloroso)",
        "Palo cortado",
        "Sweet sherry",
        "Pale cream",
        "Medium",
        "Sherry (cream)",
        "Naturally sweet sherry",
        "Pedro Ximénez",
        "Moscatel",
        "Port",
        "Ruby port",
        "Tawny port",
        "White port",
        "Madeira wine",
        "Vermouth",
        "Sweet vermouth",
        "Blanc vermouth",
        "Dry vermouth",
        "Amber vermouth",
        "Rosé vermouth",
        "Quinquina",
        "Mistelle",
        "Pineau des Charentes",
        "Pommeau",
      ]
    `);
  });

  it('hangs the three appellations, the aromatized wines and the mistelles off the cover', () => {
    expect(childrenByParent('fortified-and-aromatized-wines')).toMatchInlineSnapshot(`
      {
        "Dry sherry": [
          "Sherry (Fino)",
          "Sherry (Manzanilla)",
          "Sherry (Amontillado)",
          "Sherry (Oloroso)",
          "Palo cortado",
        ],
        "Fortified & aromatized wines": [
          "Sherry",
          "Port",
          "Madeira wine",
          "Vermouth",
          "Quinquina",
          "Mistelle",
        ],
        "Mistelle": [
          "Pineau des Charentes",
          "Pommeau",
        ],
        "Naturally sweet sherry": [
          "Pedro Ximénez",
          "Moscatel",
        ],
        "Port": [
          "Ruby port",
          "Tawny port",
          "White port",
        ],
        "Sherry": [
          "Dry sherry",
          "Sweet sherry",
          "Naturally sweet sherry",
        ],
        "Sweet sherry": [
          "Pale cream",
          "Medium",
          "Sherry (cream)",
        ],
        "Vermouth": [
          "Sweet vermouth",
          "Blanc vermouth",
          "Dry vermouth",
          "Amber vermouth",
          "Rosé vermouth",
        ],
      }
    `);
  });

  it('splits dry, sweet and naturally sweet sherry under Sherry', () => {
    expect(parentOf('Dry sherry')).toBe('Sherry');
    expect(parentOf('Sweet sherry')).toBe('Sherry');
    expect(parentOf('Naturally sweet sherry')).toBe('Sherry');
  });

  it('files the styles under their family, not under Sherry', () => {
    expect(parentOf('Sherry (Fino)')).toBe('Dry sherry');
    expect(parentOf('Sherry (Oloroso)')).toBe('Dry sherry');
    expect(parentOf('Palo cortado')).toBe('Dry sherry');
    expect(parentOf('Pale cream')).toBe('Sweet sherry');
    expect(parentOf('Medium')).toBe('Sweet sherry');
    expect(parentOf('Pedro Ximénez')).toBe('Naturally sweet sherry');
    expect(parentOf('Moscatel')).toBe('Naturally sweet sherry');
  });

  it('keeps the vermouth styles under Vermouth and the mistelles under Mistelle', () => {
    expect(parentOf('Sweet vermouth')).toBe('Vermouth');
    expect(parentOf('Rosé vermouth')).toBe('Vermouth');
    expect(parentOf('Pineau des Charentes')).toBe('Mistelle');
    expect(parentOf('Pommeau')).toBe('Mistelle');
  });

  it('leaves madeira one flat node, its styles in the bottle names', () => {
    expect(parentOf('Madeira wine')).toBe('Fortified & aromatized wines');
  });

  it('keeps the swaps that change the drink apart: Vermouth and Mistelle, not Sherry and Port', () => {
    expect(substitutable('Vermouth')).toBe(false);
    expect(substitutable('Mistelle')).toBe(false);
    expect(substitutable('Sherry')).toBeUndefined();
    expect(substitutable('Port')).toBeUndefined();
  });
});

// The amaro taxonomy: a tasting shelf, not a standard. Six flavour families
// over the amari plus the Italian bitter apéritifs, the two covers kept apart
// because a fernet is no stand-in for an alpine.
describe('the amaro taxonomy', () => {
  const amaro = taxonomy('amaro');
  const parentOf = (name: string) =>
    amaro.nodes.find((node) => node.name === name)?.parents?.[0];

  it('covers Amaro and Bitter apéritif, the two shelf covers', () => {
    expect(amaro.covers).toEqual(['Amaro', 'Bitter apéritif']);
  });

  it('hangs the six amaro families under Amaro and the apéritifs under Bitter apéritif', () => {
    expect(childrenByParent('amaro')).toMatchInlineSnapshot(`
      {
        "Amaro": [
          "Amaro (bittersweet)",
          "Amaro (alpine)",
          "Amaro (carciofo and rabarbaro)",
          "Amaro (vino amaro)",
          "Amaro (Fernet)",
          "Amaro (citrus and spice)",
        ],
        "Bitter apéritif": [
          "Italian bitter apéritif",
        ],
      }
    `);
  });

  it('keeps the shelf in flavour order, the sweet families before the bracing ones', () => {
    expect(amaro.nodes.map((node) => node.name)).toMatchInlineSnapshot(`
      [
        "Amaro (bittersweet)",
        "Amaro (alpine)",
        "Amaro (carciofo and rabarbaro)",
        "Amaro (vino amaro)",
        "Amaro (Fernet)",
        "Amaro (citrus and spice)",
        "Italian bitter apéritif",
      ]
    `);
  });

  it('hangs every node off one of its two covers', () => {
    expect(parentOf('Amaro (Fernet)')).toBe('Amaro');
    expect(parentOf('Amaro (vino amaro)')).toBe('Amaro');
    expect(parentOf('Italian bitter apéritif')).toBe('Bitter apéritif');
  });

  it('keeps every family substitutable, the families being the closest swap and not a fence', () => {
    // No family is flagged non-substitutable: the shelf's families group the
    // closest swaps, and a bottle from another one can still stand in at a
    // pinch.
    for (const node of amaro.nodes) {
      expect(node.substitutable, node.name).toBeUndefined();
    }
  });

  it('leaves the bottles who fit no family outside the tree', () => {
    const names = amaro.nodes.map((node) => node.name);

    expect(names).not.toContain('Amaro');
    expect(names).not.toContain('Pineapple amaro');
    expect(names).not.toContain('Strega');
    expect(names).not.toContain('Jägermeister');
  });
});
