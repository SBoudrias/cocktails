import { describe, expect, it } from 'vitest';
import { getCategory, getMappedCategories } from './categories';
import {
  getCategoryBottleCounts,
  getIngredient,
  getIngredientPerCategories,
  getIngredientRecipeCounts,
  getIngredientsForCategory,
  getIngredientsForTaxonomy,
  getSubstitutesForIngredient,
  getTaxonomyNodeCounts,
  getTaxonomySubstitutes,
  getTechniqueIngredient,
} from './ingredients';
import { getTaxonomy } from './taxonomies';

/**
 * What the real catalogue currently answers for substitution lists. These are
 * data expectations, not the substitution rules: `ingredients.test.ts` guards
 * the rules on a fixture catalogue, and these follow whatever the data says —
 * a rework of the rum tree or the umeshu family changes them, and nothing in
 * `.ael/` locks them.
 */
describe('getSubstitutesForIngredient on the real catalogue', () => {
  it("lists every bottle sharing Appleton 12's categories", async () => {
    // Appleton 12 declares Blended aged rum (Jamaica) alone: substitution is
    // bottle-level, so the primary list holds the other members of that
    // class — the aged Jamaican blends.
    const substitution = await getSubstitutesForIngredient(
      await getIngredient('spirit', 'appleton-12'),
    );

    const substituteSlugs = substitution?.substitutes.map(({ slug }) => slug);

    expect(substituteSlugs).toEqual(
      expect.arrayContaining([
        'appleton-21',
        'appleton-8',
        'hampden-estate-46',
        'planteray-2000-jamaican-rum',
        'worthy-park-single-estate',
      ]),
    );
    // Each bottle appears once, and the bottle itself never does.
    expect(new Set(substituteSlugs).size).toBe(substituteSlugs?.length);
    expect(substituteSlugs).not.toContain('appleton-12');
  });

  it("lists Appleton 12's related categories", async () => {
    // Blended aged rum (Jamaica) sits under Blended aged rum in Smuggler's
    // Cove: its neighbors are its parent and the other island splits under it,
    // minus the bottle's own categories.
    const substitution = await getSubstitutesForIngredient(
      await getIngredient('spirit', 'appleton-12'),
    );

    const relatedSlugs = substitution?.relatedCategories.map(({ slug }) => slug);

    expect(relatedSlugs).toEqual(
      expect.arrayContaining([
        'blended-aged-rum',
        'blended-aged-rum-barbados',
        'blended-aged-rum-demerara',
      ]),
    );
    // The bottle's own categories never appear as related ones.
    expect(relatedSlugs).not.toContain('blended-aged-rum-jamaica');
    // Distant branches of the Rum tree stay out.
    expect(relatedSlugs).not.toContain('rhum-agricole-vieux');
    expect(relatedSlugs).not.toContain('black-blended-rum');
  });

  it('shows the pot still lightly aged overproof and aged Jamaican shelves for Smith & Cross', async () => {
    // Smith & Cross declares Pot still lightly aged overproof rum (7 other
    // members) and Jamaican rum (moderately aged) (14 additional members):
    // every member of both supplies the primary list (21 bottles total).
    const substitution = await getSubstitutesForIngredient(
      await getIngredient('spirit', 'smith-and-cross'),
    );

    const potStillOverproofMembers = [
      'hampden-estate-rum-fire',
      'hampden-hlcf-classic',
      'maggies-farm-queens-share-rum',
      'monymusk-overproof-white-rum',
      'rum-bar-overproof',
      'worthy-park-overproof',
      'wray-and-nephew-white-overproof',
    ];
    const substituteSlugs = substitution?.substitutes.map(({ slug }) => slug);
    expect(substituteSlugs).toEqual(expect.arrayContaining(potStillOverproofMembers));
    expect(substituteSlugs).toContain('appleton-signature');
    expect(substituteSlugs).toContain('two-james-doctor-bird-rum');
    expect(substitution?.substitutes).toHaveLength(21);
  });

  it('keeps the overproof bottles off the plain pot still lightly aged shelf', async () => {
    // The Funk shares Pot still lightly aged rum with the other pot still
    // rums that are only lightly aged (Maggie's Farm White, Hamilton Jamaican
    // Pot Still Gold, Kōloa Kauaʻi White); Doctor Bird sits in Pot still aged
    // rum and the high-strength ones sit in Pot still lightly aged overproof
    // rum.
    const substitution = await getSubstitutesForIngredient(
      await getIngredient('spirit', 'the-funk-jamaican-rum'),
    );

    expect(substitution?.substitutes.map(({ slug }) => slug)).toEqual([
      'hamilton-jamaican-pot-still-gold',
      'koloa-kauai-white-rum',
      'maggies-farm-white-rum',
    ]);
  });

  it('lists the other umeshu bottles for every umeshu bottle', async () => {
    // All umeshu bottles share the single Umeshu category — the unified
    // canonical home for Japanese plum liqueur — so each one's primary
    // list holds the other three, whatever its own bottle name says.
    const substitution = await getSubstitutesForIngredient(
      await getIngredient('liqueur', 'umenoyado-umeshu'),
    );

    expect(substitution?.substitutes.map(({ slug }) => slug)).toEqual(
      expect.arrayContaining([
        'kamiozumi-umeshu',
        'choya-kokuto-umeshu',
        'tozai-blossom-of-peace',
      ]),
    );
    expect(substitution?.substitutes).toHaveLength(3);
  });
});

describe('getIngredientsForCategory', () => {
  it('includes the bottles of every descendant category, not only direct children', async () => {
    // Rum reaches its bottles through the taxonomy meta-categories (Molasses
    // and evaporated cane rums, Fresh cane juice rums) and the classes below
    // them: every rum bottle is its member, each once.
    const members = await getIngredientsForCategory(await getCategory('rum'));

    const memberSlugs = members.map(({ slug }) => slug);
    // Appleton 12 declares Blended aged rum (Jamaica), two levels down.
    expect(memberSlugs).toContain('appleton-12');
    // Don Q 151 carries no rum class, so no rum category holds it.
    expect(memberSlugs).not.toContain('don-q-151');
    expect(new Set(memberSlugs).size).toBe(memberSlugs.length);
    expect(memberSlugs).toHaveLength(204);
  });

  it('lists the bottles filed in the category, not the classes it maps to', async () => {
    // Blended lightly aged rum (Jamaica) declares its own class and maps to
    // Minimalist Tiki's Lightly aged and filtered rum, whose tags include
    // non-Jamaican bottles: the category page's examples hold the Jamaican
    // bottles only, the mapped class belongs to its equivalents.
    const category = await getCategory('blended-lightly-aged-rum-jamaica');
    const members = await getIngredientsForCategory(category);
    const memberSlugs = members.map(({ slug }) => slug);

    expect(memberSlugs).toHaveLength(6);
    expect(memberSlugs).toEqual(
      expect.arrayContaining([
        'appleton-signature',
        'rum-bar-gold',
        'worthy-park-select',
      ]),
    );
    // A bottle of the mapped Minimalist Tiki class stays out.
    expect(memberSlugs).not.toContain('probitas-rum');
    expect(memberSlugs).not.toContain('flor-de-cana-4-year');

    // Most-used first.
    const recipeCounts = await getIngredientRecipeCounts();
    const counts = memberSlugs.map((slug) => recipeCounts.get(slug) ?? 0);
    expect(counts).toEqual(counts.toSorted((a, b) => b - a));
  });
});

describe('getCategoryBottleCounts', () => {
  it('counts each category its whole subtree, keyed by slug', async () => {
    const counts = await getCategoryBottleCounts([
      await getCategory('molasses-and-evaporated-cane-rums'),
      await getCategory('fresh-cane-juice-rums'),
      await getCategory('sotol'),
    ]);

    // The same numbers the categories' pages show: the bottles filed under
    // each category's whole subtree, the meta-category included, and 0 for a
    // category holding no bottle. (The meta-categories map to nothing: a
    // group heading is no other taxonomy's class.) Don Q 151, unclassed,
    // counts under none of them.
    expect(counts.get('molasses-and-evaporated-cane-rums')).toBe(137);
    expect(counts.get('fresh-cane-juice-rums')).toBe(48);
    expect(counts.get('sotol')).toBe(0);
  });
});

describe('getTaxonomySubstitutes', () => {
  it('offers the mapped bottles of the taxonomy mapping as options', async () => {
    // Avua Amburana declares Minimalist Tiki's Aged cane juice rum as well as
    // Smuggler's Cove's Aged cachaça: the Minimalist Tiki node maps into four
    // Smuggler's Cove classes, each holding bottles of its own, so the options
    // are their bottles.
    const options = await getTaxonomySubstitutes(
      await getIngredient('spirit', 'avua-amburana'),
    );

    expect(options).toHaveLength(1);
    expect(options[0]?.taxonomy).toEqual({
      name: "Smuggler's Cove",
      slug: 'smugglers-cove',
    });
    const slugs = (options[0]?.options ?? []).map((option) =>
      option.type === 'bottle' ? option.bottle.slug : `category/${option.category.slug}`,
    );
    expect(slugs).toHaveLength(16);
    expect(slugs).toEqual(
      expect.arrayContaining([
        'barbancourt-5-star',
        'la-favorite-coeur-d-ambre',
        'rhum-jm-vsop',
      ]),
    );
    expect(slugs.every((slug) => !slug.startsWith('category/'))).toBe(true);
  });

  it('maps a node-defined category through its taxonomy file', async () => {
    // A bottle declaring Smuggler's Cove's Black blended rum takes the node's
    // mapping from the taxonomy file — two Minimalist Tiki styles, each
    // holding bottles from its own tagging.
    const ingredient = await getIngredient('spirit', 'el-dorado-15-year');
    const blackBlended = await getCategory('black-blended-rum');

    const options = await getTaxonomySubstitutes({
      ...ingredient,
      slug: 'test-black-blended-rum',
      categories: [blackBlended],
    });

    expect(options).toHaveLength(1);
    expect(options[0]?.taxonomy).toEqual({
      name: 'Minimalist Tiki',
      slug: 'minimalist-tiki',
    });
    const slugs = (options[0]?.options ?? []).map((option) =>
      option.type === 'bottle' ? option.bottle.slug : `category/${option.category.slug}`,
    );
    expect(slugs).toHaveLength(18);
    expect(slugs).toEqual(
      expect.arrayContaining(['coruba', 'hamilton-jamaican-pot-still-black']),
    );
    expect(slugs.every((slug) => !slug.startsWith('category/'))).toBe(true);
  });

  it("merges the bottles of every mapped node a Smuggler's Cove class names", async () => {
    // Smuggler's Cove's Blended lightly aged rum maps into two Minimalist
    // Tiki styles (Blended multi-region rum (clear), Lightly aged and
    // filtered rum): their bottles merge into one list, each once.
    const ingredient = await getIngredient('spirit', 'avua-oak-cachaca');
    const blended = await getCategory('blended-lightly-aged-rum');

    const options = await getTaxonomySubstitutes({
      ...ingredient,
      slug: 'test-blended-lightly-aged-rum',
      categories: [blended],
    });

    expect(options).toHaveLength(1);
    expect(options[0]?.taxonomy).toEqual({
      name: 'Minimalist Tiki',
      slug: 'minimalist-tiki',
    });
    const slugs = (options[0]?.options ?? []).map((option) =>
      option.type === 'bottle' ? option.bottle.slug : `category/${option.category.slug}`,
    );
    expect(slugs).toHaveLength(27);
    expect(slugs).toEqual(
      expect.arrayContaining(['flor-de-cana-4-year', 'the-real-mc-coy-3-year']),
    );
    expect(new Set(slugs).size).toBe(slugs.length);
  });

  it('merges the bottles of the mapped nodes, most-used first, each once', async () => {
    // A bottle declaring Minimalist Tiki's Cane juice rum (unaged) maps into
    // three Smuggler's Cove nodes (Cane pot still unaged rum, Rhum agricole
    // blanc and Unaged cachaça): the options are all three nodes' own
    // bottles, merged by recipe count, each once.
    const ingredient = await getIngredient('spirit', 'appleton-12');
    const caneJuiceRum = await getCategory('cane-juice-rum-unaged');
    // All three Smuggler's Cove classes are leaf nodes: the bottles declaring
    // them are the members they hold themselves.
    const ingredientsByCategory = await getIngredientPerCategories();
    const canePotStillUnaged = ingredientsByCategory['cane-pot-still-unaged-rum'] ?? [];
    const rhumAgricoleBlanc = ingredientsByCategory['rhum-agricole-blanc'] ?? [];
    const unagedCachaca = ingredientsByCategory['unaged-cachaca'] ?? [];

    const options = await getTaxonomySubstitutes({
      ...ingredient,
      slug: 'test-cane-juice-rum-unaged',
      categories: [caneJuiceRum],
    });

    const mapping = options.find(({ taxonomy }) => taxonomy.slug === 'smugglers-cove');
    const bottleSlugs = (mapping?.options ?? []).map((option) =>
      option.type === 'bottle' ? option.bottle.slug : `category/${option.category.slug}`,
    );
    expect(bottleSlugs.every((slug) => !slug.startsWith('category/'))).toBe(true);

    // Every mapped node's bottles, no bottle twice.
    const union = new Set(
      [...canePotStillUnaged, ...rhumAgricoleBlanc, ...unagedCachaca].map(
        ({ slug }) => slug,
      ),
    );
    expect(new Set(bottleSlugs)).toEqual(union);
    expect(bottleSlugs).toHaveLength(union.size);

    // Most-used first: the recipe counts descend.
    const recipeCounts = await getIngredientRecipeCounts();
    const counts = bottleSlugs.map((slug) => recipeCounts.get(slug) ?? 0);
    expect(counts).toEqual(counts.toSorted((a, b) => b - a));
  });

  it('offers no taxonomy options for a category no taxonomy classifies', async () => {
    // Baileys is an Irish cream: no taxonomy node classifies it.
    const options = await getTaxonomySubstitutes(
      await getIngredient('liqueur', 'baileys'),
    );

    expect(options).toEqual([]);
  });
});

describe('getTaxonomyNodeCounts', () => {
  it("counts each node's whole subtree, a meta-category included", async () => {
    const counts = await getTaxonomyNodeCounts(await getTaxonomy('smugglers-cove'));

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

  it('counts the bottles filed under each node, not the classes it maps to', async () => {
    const counts = await getTaxonomyNodeCounts(await getTaxonomy('minimalist-tiki'));

    // The bottles tagged with a Minimalist Tiki class, matching what the
    // category's own page lists: Smuggler's Cove's bottles never count here.
    expect(counts.size).toBe(10);
    expect(counts.get('moderately-aged-rum')).toBe(58);
    expect(counts.get('demerara-rum-151-proof')).toBe(4);
    expect(counts.get('jamaican-rum-moderately-aged')).toBe(16);
    expect(counts.get('jamaican-overproof-rum-unaged')).toBe(5);
  });

  it('leaves out the bottles of the classes a node maps to', async () => {
    // Coruba declares Black blended rum's own class and Minimalist Tiki's
    // Jamaican rum (caramel forward), one of the classes it maps to: the row
    // counts the 13 bottles filed under Black blended rum, so it says the
    // same number the category's page lists.
    const counts = await getTaxonomyNodeCounts(await getTaxonomy('smugglers-cove'));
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

  it('counts the ouzo bottles the Anise taxonomy now files under Ouzo', async () => {
    const counts = await getTaxonomyNodeCounts(await getTaxonomy('anise'));

    // Ouzo was empty until the shelf cleanup; the three bottles the catalog
    // bought carry it, and Absinthe and Pastis each count the bottles of
    // their child class as well.
    expect(counts.get('ouzo')).toBe(3);
    expect(counts.get('absinthe')).toBe(5);
    expect(counts.get('pastis')).toBe(4);
    expect(counts.get('sambuca')).toBe(1);
  });

  it('counts the bottles the fortified shelf re-files, each branch up to the cover', async () => {
    const counts = await getTaxonomyNodeCounts(
      await getTaxonomy('fortified-and-aromatized-wines'),
    );

    // The bottle moves give the classes that were empty or mixed their own
    // bottles: the last of the bare Sherry bottles land in Pedro Ximénez,
    // Moscatel and Medium, and Alvear's pale cream leaves cream.
    expect(counts.get('pedro-ximenez')).toBe(5);
    expect(counts.get('moscatel')).toBe(1);
    expect(counts.get('medium')).toBe(1);
    expect(counts.get('pale-cream')).toBe(1);
    expect(counts.get('sherry-cream')).toBe(4);
    // The two classes the shelf left empty get a typical bottle each: a
    // Lustau palo cortado and a Lustau rosé vermouth.
    expect(counts.get('palo-cortado')).toBe(1);
    expect(counts.get('rose-vermouth')).toBe(1);
    // The meta-categories sum their subtree, each branch once.
    expect(counts.get('dry-sherry')).toBe(18);
    expect(counts.get('sherry')).toBe(30);
    expect(counts.get('port')).toBe(8);
    expect(counts.get('vermouth')).toBe(22);
    expect(counts.get('mistelle')).toBe(6);
  });
});

describe('getIngredientsForTaxonomy', () => {
  it("unions its nodes' members, most-used first, each bottle once", async () => {
    const bottles = await getIngredientsForTaxonomy(await getTaxonomy('smugglers-cove'));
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
    const taxonomy = await getTaxonomy('smugglers-cove');
    const bottles = await getIngredientsForTaxonomy(taxonomy);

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

  it('gathers the bottles of the classes its nodes map to', async () => {
    // No bottle declares a Minimalist Tiki node: every bottle the taxonomy
    // lists comes from the Smuggler's Cove classes its nodes map to.
    const bottles = await getIngredientsForTaxonomy(await getTaxonomy('minimalist-tiki'));
    const bottleSlugs = bottles.map(({ slug }) => slug);

    expect(bottleSlugs).toContain('wray-and-nephew-white-overproof');
    expect(bottleSlugs).toContain('appleton-12');
    expect(bottleSlugs).toContain('avua-amburana');
    expect(new Set(bottleSlugs).size).toBe(bottleSlugs.length);
  });
});

describe('getTechniqueIngredient', () => {
  it('resolves the ingredient a fat-wash names', async () => {
    // A fat-wash names its fat by ingredient name ("bacon fat"), a canonical
    // reference check-data keeps resolving to an ingredient file.
    const fat = await getTechniqueIngredient('bacon fat');

    expect(fat?.name).toBe('bacon fat');
    expect(fat?.type).toBe('other');
    expect(fat?.slug).toBe('bacon-fat');
  });

  it('resolves a brand used as a fat', async () => {
    const baileys = await getTechniqueIngredient('Baileys');

    expect(baileys?.slug).toBe('baileys');
    expect(baileys?.type).toBe('liqueur');
  });

  it('is undefined for a name no ingredient file carries', async () => {
    expect(await getTechniqueIngredient('unicorn tears')).toBeUndefined();
  });
});
