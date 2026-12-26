import { describe, expect, it } from 'vitest';
import { getIngredient, getSubstitutesForIngredient } from './ingredients';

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
    // Pot Still Gold); Doctor Bird sits in Pot still aged rum and the
    // high-strength ones sit in Pot still lightly aged overproof rum.
    const substitution = await getSubstitutesForIngredient(
      await getIngredient('spirit', 'the-funk-jamaican-rum'),
    );

    expect(substitution?.substitutes.map(({ slug }) => slug)).toEqual([
      'hamilton-jamaican-pot-still-gold',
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
    expect(new Set(memberSlugs).size).toBe(memberSlugs.length);
    expect(memberSlugs).toHaveLength(200);
  });

  it('adds the bottles of the classes a taxonomy node maps to in the other taxonomies', async () => {
    // Lightly aged and filtered rum is a Minimalist Tiki node no bottle
    // declares: its class is the one its mapping names in Smuggler's Cove,
    // whose bottles its page therefore lists.
    const category = await getCategory('lightly-aged-and-filtered-rum');
    const members = await getIngredientsForCategory(category);
    const mappedSlugs = (
      await Promise.all(
        (await getMappedCategories(category)).flatMap(({ categories }) =>
          categories.map((mapped) => getIngredientsForCategory(mapped)),
        ),
      )
    )
      .flat()
      .map(({ slug: bottleSlug }) => bottleSlug);
    const memberSlugs = members.map(({ slug }) => slug);

    // Blended lightly aged rum's bottles, each once.
    expect(memberSlugs).toContain('probitas-rum');
    expect(new Set(memberSlugs)).toEqual(new Set(mappedSlugs));
    expect(memberSlugs).toHaveLength(mappedSlugs.length);

    // Most-used first, the mapped bottles ranked with the rest.
    const recipeCounts = await getIngredientRecipeCounts();
    const counts = memberSlugs.map((slug) => recipeCounts.get(slug) ?? 0);
    expect(counts).toEqual(counts.toSorted((a, b) => b - a));
  });

  it('counts a bottle its own class and a mapped class both hold once', async () => {
    // Coruba declares Black blended rum twice over in its history — as the
    // Jamaican class and the blended one it folds into: its page lists it
    // once, whatever the classes it reaches it through.
    const members = await getIngredientsForCategory(
      await getCategory('black-blended-rum'),
    );
    const memberSlugs = members.map(({ slug }) => slug);

    expect(memberSlugs.filter((slug) => slug === 'coruba')).toHaveLength(1);
    expect(memberSlugs).toHaveLength(11);
  });
});

describe('getCategoryBottleCounts', () => {
  it('counts each category its whole subtree, keyed by slug', async () => {
    const counts = await getCategoryBottleCounts([
      await getCategory('molasses-and-evaporated-cane-rums'),
      await getCategory('fresh-cane-juice-rums'),
      await getCategory('cane-coffey-still-aged-rum'),
    ]);

    // The same numbers the categories' pages show: the whole subtree, the
    // meta-category included, the bottles its classes map to as well, and 0
    // for a category holding no bottle. (The meta-categories map to nothing:
    // a group heading is no other taxonomy's class.)
    expect(counts.get('molasses-and-evaporated-cane-rums')).toBe(126);
    expect(counts.get('fresh-cane-juice-rums')).toBe(45);
    expect(counts.get('cane-coffey-still-aged-rum')).toBe(0);
  });
});

describe('getTaxonomySubstitutes', () => {
  it('offers the mapped categories of the taxonomy mapping as options', async () => {
    // Avua Amburana declares Smuggler's Cove's Aged cachaça: its mapping
    // names Minimalist Tiki's Aged cane juice rum, which holds no bottle of
    // its own, so the mapped category itself is the option — its count the
    // bottles its page lists, the Smuggler's Cove classes it maps to.
    const options = await getTaxonomySubstitutes(
      await getIngredient('spirit', 'avua-amburana'),
    );

    expect(options).toEqual([
      {
        taxonomy: { name: 'Minimalist Tiki', slug: 'minimalist-tiki' },
        options: [
          {
            type: 'category',
            category: expect.objectContaining({ slug: 'aged-cane-juice-rum' }),
            bottleCount: 18,
          },
        ],
      },
    ]);
  });

  it('maps a node-defined category through its taxonomy file', async () => {
    // A bottle declaring Smuggler's Cove's Black blended rum takes the node's
    // mapping from the taxonomy file — two Minimalist Tiki styles, which hold
    // no bottle of their own.
    const ingredient = await getIngredient('spirit', 'el-dorado-15-year');
    const blackBlended = await getCategory('black-blended-rum');

    const options = await getTaxonomySubstitutes({
      ...ingredient,
      slug: 'test-black-blended-rum',
      categories: [blackBlended],
    });

    expect(options).toEqual([
      {
        taxonomy: { name: 'Minimalist Tiki', slug: 'minimalist-tiki' },
        options: [
          {
            type: 'category',
            category: expect.objectContaining({
              slug: 'demerara-rum-moderately-aged',
            }),
            bottleCount: 1,
          },
          {
            type: 'category',
            category: expect.objectContaining({
              slug: 'jamaican-rum-caramel-forward',
            }),
            bottleCount: 3,
          },
        ],
      },
    ]);
  });

  it('offers the bottles of a mapped node that holds some, and the category of one that holds none', async () => {
    // Minimalist Tiki's Aged cane juice rum maps into three Smuggler's Cove
    // classes: Aged cachaça and Rhum agricole vieux hold bottles (the options
    // are those bottles), Cane coffey still aged rum holds none — the option
    // is the category, its count the bottles its page lists.
    const ingredient = await getIngredient('spirit', 'avua-oak-cachaca');
    const caneJuice = await getCategory('aged-cane-juice-rum');

    const options = await getTaxonomySubstitutes({
      ...ingredient,
      slug: 'test-aged-cane-juice-rum',
      categories: [caneJuice],
    });

    const [coves] = options;
    expect(coves?.taxonomy).toEqual({ name: "Smuggler's Cove", slug: 'smugglers-cove' });
    const byKind = (coves?.options ?? []).map((option) =>
      option.type === 'category'
        ? `category/${option.category.slug}`
        : option.bottle.slug,
    );
    expect(byKind).toContain('category/cane-coffey-still-aged-rum');
    const emptyClass = (coves?.options ?? []).find(
      (option) =>
        option.type === 'category' &&
        option.category.slug === 'cane-coffey-still-aged-rum',
    );
    expect(emptyClass).toMatchObject({ type: 'category', bottleCount: 0 });
    // Both populated classes' bottles are offered one by one.
    expect(byKind).toContain('avua-amburana');
    expect(byKind).toContain('rhum-jm-vsop');
  });

  it('merges the bottles of two mapped nodes, most-used first, each once', async () => {
    // A bottle declaring Minimalist Tiki's Cane juice rum (unaged) maps into
    // two Smuggler's Cove nodes (Rhum agricole blanc and Unaged cachaça): the
    // options are both nodes' own bottles, merged by recipe count, each once.
    const ingredient = await getIngredient('spirit', 'appleton-12');
    const caneJuiceRum = await getCategory('cane-juice-rum-unaged');
    // Both Smuggler's Cove classes are leaf nodes: the bottles declaring
    // them are the members they hold themselves.
    const ingredientsByCategory = await getIngredientPerCategories();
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

    // Both mapped nodes' bottles, no bottle twice.
    const union = new Set(
      [...rhumAgricoleBlanc, ...unagedCachaca].map(({ slug }) => slug),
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

    // The meta-category counts its 8 child categories and their own
    // children — the same number its category page shows. It maps to nothing
    // in the other taxonomies: a group heading names no spirit class there.
    expect(counts.get('molasses-and-evaporated-cane-rums')).toBe(126);
    expect(counts.get('fresh-cane-juice-rums')).toBe(45);
    expect(counts.get('blended-aged-rum')).toBe(32);
    expect(counts.get('blended-aged-rum-jamaica')).toBe(9);
    expect(counts.get('blended-aged-rum-demerara')).toBe(1);
    expect(counts.get('cane-coffey-still-aged-rum')).toBe(0);
  });

  it('counts the bottles of the classes a node maps to in the other taxonomies', async () => {
    const counts = await getTaxonomyNodeCounts(await getTaxonomy('minimalist-tiki'));

    // Minimalist Tiki holds no bottle of its own: every number counts the
    // Smuggler's Cove classes its node maps to.
    expect(counts.size).toBe(10);
    expect(counts.get('moderately-aged-rum')).toBe(62);
    expect(counts.get('demerara-rum-151-proof')).toBe(9);
    expect(counts.get('jamaican-rum-moderately-aged')).toBe(9);
    expect(counts.get('jamaican-overproof-rum-unaged')).toBe(8);
  });
});

describe('getIngredientsForTaxonomy', () => {
  it("unions its nodes' members, most-used first, each bottle once", async () => {
    const bottles = await getIngredientsForTaxonomy(await getTaxonomy('smugglers-cove'));
    const bottleSlugs = bottles.map(({ slug }) => slug);

    // Every bottle of the taxonomy's nodes, each once.
    expect(bottleSlugs).toContain('angostura-1919-rum');
    expect(bottleSlugs).toHaveLength(171);
    // Most-used first: the recipe counts descend.
    const recipeCounts = await getIngredientRecipeCounts();
    const counts = bottleSlugs.map((slug) => recipeCounts.get(slug) ?? 0);
    expect(counts).toEqual(counts.toSorted((a, b) => b - a));
  });

  it('counts a bottle living in several nodes of the taxonomy once', async () => {
    const taxonomy = await getTaxonomy('smugglers-cove');
    const bottles = await getIngredientsForTaxonomy(taxonomy);

    // Hampden Estate Rum Fire declares two Smuggler's Cove classes: Pot still
    // lightly aged rum and Pot still lightly aged overproof rum.
    const nodesHoldingIt = await Promise.all(
      ['pot-still-lightly-aged-rum', 'pot-still-lightly-aged-overproof-rum'].map(
        async (slug) =>
          (await getIngredientsForCategory(await getCategory(slug))).some(
            ({ slug: bottleSlug }) => bottleSlug === 'hampden-estate-rum-fire',
          ),
      ),
    );
    expect(nodesHoldingIt).toEqual([true, true]);
    expect(bottles.filter(({ slug }) => slug === 'hampden-estate-rum-fire')).toHaveLength(
      1,
    );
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
