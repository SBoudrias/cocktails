import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { RootIngredient } from '../types/Ingredient.ts';
import type { Recipe } from '../types/Recipe.ts';
import type { Source } from '../types/Source.ts';
import { getCategory } from './categories';
import {
  getCategoryBottleCounts,
  getIngredient,
  getIngredientRecipeCounts,
  getIngredientsForCategory,
  getSubstitutesForIngredient,
  getIngredientsForTaxonomy,
  getTaxonomyNodeCounts,
  getTaxonomySubstitutes,
} from './ingredients';
import { getAllRecipes } from './recipes';
import { getTaxonomy } from './taxonomies';

vi.mock('./recipes', () => ({ getAllRecipes: vi.fn() }));

const source = {
  type: 'book',
  name: 'Test Book',
  slug: 'test-book',
  link: 'https://example.com',
  description: 'Test recipes',
  recipeAmount: 3,
} satisfies Source;

const wholeMilk = {
  name: 'Whole milk',
  slug: 'whole-milk',
  type: 'other',
  categories: [],
  refs: [],
  ingredients: [],
} satisfies RootIngredient;

const recipes: Recipe[] = [
  {
    name: 'Ordinary Milk Drink',
    slug: 'ordinary-milk-drink',
    preparation: 'shaken',
    served_on: 'up',
    glassware: 'coupe',
    ingredients: [{ ...wholeMilk, quantity: { amount: 1, unit: 'oz' } }],
    source,
    attributions: [],
    refs: [],
  },
  {
    name: 'Clarified Drink',
    slug: 'clarified-drink',
    preparation: 'stirred',
    techniques: [
      {
        technique: 'clarification',
        method: 'milk',
        milk_type: 'Whole milk',
        quantity: { amount: 4, unit: 'oz' },
      },
    ],
    served_on: 'up',
    glassware: 'coupe',
    ingredients: [],
    source,
    attributions: [],
    refs: [],
  },
  {
    name: 'Coconut Clarified Drink',
    slug: 'coconut-clarified-drink',
    preparation: 'stirred',
    techniques: [
      {
        technique: 'clarification',
        method: 'milk',
        milk_type: 'Coconut milk',
        quantity: { amount: 4, unit: 'oz' },
      },
    ],
    served_on: 'up',
    glassware: 'coupe',
    ingredients: [],
    source,
    attributions: [],
    refs: [],
  },
];

describe('getRecipesForIngredient', () => {
  beforeEach(() => {
    vi.mocked(getAllRecipes).mockResolvedValue(recipes);
  });

  it('includes recipes that use an ingredient as a clarification material', async () => {
    const { getRecipesForIngredient } = await import('./ingredients');

    const relatedRecipes = await getRecipesForIngredient(wholeMilk);

    expect(relatedRecipes.map((recipe) => recipe.name)).toEqual([
      'Clarified Drink',
      'Ordinary Milk Drink',
    ]);
  });

  it('includes recipes that use an ingredient as a fat-wash fat', async () => {
    const { getRecipesForIngredient } = await import('./ingredients');

    const baconFat = {
      name: 'bacon fat',
      slug: 'bacon-fat',
      type: 'other',
      categories: [],
      refs: [],
      ingredients: [],
    } satisfies RootIngredient;

    vi.mocked(getAllRecipes).mockResolvedValue([
      ...recipes,
      {
        name: "Benton's Old Fashioned",
        slug: 'bentons-old-fashioned',
        preparation: 'stirred',
        served_on: 'big rock',
        glassware: 'old fashioned',
        ingredients: [
          {
            ...wholeMilk,
            name: 'Four Roses Bourbon',
            slug: 'four-roses-bourbon',
            type: 'spirit',
            technique: {
              technique: 'fat-wash',
              fat: 'bacon fat',
              method: 'room-temp',
              percentage: 6,
            },
            quantity: { amount: 2, unit: 'oz' },
          },
        ],
        source,
        attributions: [],
        refs: [],
      },
    ]);

    for (const cache of globalThis.__cocktailsDataCaches ?? []) {
      cache.clear();
    }

    const relatedRecipes = await getRecipesForIngredient(baconFat);
    expect(relatedRecipes.map((recipe) => recipe.name)).toEqual([
      "Benton's Old Fashioned",
    ]);

    for (const cache of globalThis.__cocktailsDataCaches ?? []) {
      cache.clear();
    }
  });
});

describe('getSubstitutesForIngredient', () => {
  it("lists every bottle sharing any of the ingredient's categories", async () => {
    // Appleton 12 declares Blended aged rum (Jamaica) and Jamaican rum:
    // substitution is bottle-level, so the primary list holds the other
    // members of both — the aged blends and the lighter cuts alike.
    const substitution = await getSubstitutesForIngredient(
      await getIngredient('spirit', 'appleton-12'),
    );

    const substituteSlugs = substitution?.substitutes.map(({ slug }) => slug);

    expect(substituteSlugs).toEqual(
      expect.arrayContaining([
        'appleton-21',
        'appleton-8',
        'hamilton-jamaican-pot-still-gold',
        'hampden-estate-46',
        'planteray-2000-jamaican-rum',
        'worthy-park-single-estate',
        // Lighter-aged Jamaican rums share only the broader category.
        'rum-bar-silver',
        'smith-and-cross',
      ]),
    );
    // Each bottle appears once, and the bottle itself never does.
    expect(new Set(substituteSlugs).size).toBe(substituteSlugs?.length);
    expect(substituteSlugs).not.toContain('appleton-12');
  });

  it('lists substitution-friendly sibling categories for the secondary list', async () => {
    // Blended aged rum (Jamaica) sits under Blended aged rum and Jamaican
    // rum: its neighbors are the parents themselves and their other
    // children, minus the bottle's own categories.
    const substitution = await getSubstitutesForIngredient(
      await getIngredient('spirit', 'appleton-12'),
    );

    const relatedSlugs = substitution?.relatedCategories.map(({ slug }) => slug);

    expect(relatedSlugs).toEqual(
      expect.arrayContaining([
        'blended-aged-rum',
        'blended-aged-rum-barbados',
        'blended-aged-rum-demerara',
        'blended-lightly-aged-rum-jamaica',
        'jamaican-overproof-rum',
        'navy-strength-jamaican-rum',
      ]),
    );
    // The bottle's own categories never appear as related ones — not even
    // its broader declared category, already linked in the page header.
    expect(relatedSlugs).not.toContain('blended-aged-rum-jamaica');
    expect(relatedSlugs).not.toContain('jamaican-rum');
    // Distant branches of the Rum tree stay out.
    expect(relatedSlugs).not.toContain('rhum-agricole-vieux');
    expect(relatedSlugs).not.toContain('black-blended-rum');
  });

  it('unions across a sparse category and a populated one', async () => {
    // Wray & Nephew white overproof declares Pot still unaged overproof rum
    // (no other member) and Jamaican rum (13 other members): every member
    // of both supplies the primary list, so the populated shelf shows up.
    const substitution = await getSubstitutesForIngredient(
      await getIngredient('spirit', 'wray-and-nephew-white-overproof'),
    );

    expect(substitution?.substitutes.map(({ slug }) => slug)).toContain('rum-bar-silver');
    // The whole populated Jamaican rum shelf shows up, 13 bottles.
    expect(substitution?.substitutes).toHaveLength(13);
  });

  it('returns undefined for an ingredient without categories', async () => {
    const substitution = await getSubstitutesForIngredient(
      await getIngredient('juice', 'pineapple-juice'),
    );

    expect(substitution).toBeUndefined();
  });

  it('orders substitutes by recipe count, most-used first', async () => {
    // Spreading recipes[0] directly would carry noUncheckedIndexedAccess's
    // `| undefined` into every property, so pin it to a definite object.
    const [milkDrink] = recipes;
    if (milkDrink === undefined) throw new Error('fixture recipe missing');

    const appleton8Drink: Recipe = {
      ...milkDrink,
      name: 'Appleton 8 drink',
      slug: 'appleton-8-drink',
      ingredients: [
        {
          ...wholeMilk,
          name: 'Appleton 8',
          slug: 'appleton-8',
          type: 'spirit',
          quantity: { amount: 1, unit: 'oz' },
        },
      ],
    };

    // Two recipes reference Appleton 8, one references Appleton 21 (as a
    // milk-clarification material): the more-used bottle leads the
    // substitution list of Appleton 12.
    vi.mocked(getAllRecipes).mockResolvedValue([
      appleton8Drink,
      {
        ...appleton8Drink,
        name: 'Another Appleton 8 drink',
        slug: 'another-appleton-8-drink',
      },
      {
        ...milkDrink,
        name: 'Appleton 21 drink',
        slug: 'appleton-21-drink',
        ingredients: [],
        techniques: [
          {
            technique: 'clarification',
            method: 'milk',
            milk_type: 'Appleton 21',
            quantity: { amount: 4, unit: 'oz' },
          },
        ],
      },
    ]);

    // The substitution result and the recipe counts are both memoized from
    // the earlier tests: clear the shared data caches so this mock takes.
    for (const cache of globalThis.__cocktailsDataCaches ?? []) {
      cache.clear();
    }

    const substitution = await getSubstitutesForIngredient(
      await getIngredient('spirit', 'appleton-12'),
    );

    expect(substitution?.substitutes.map(({ slug }) => slug).at(0)).toBe('appleton-8');

    for (const cache of globalThis.__cocktailsDataCaches ?? []) {
      cache.clear();
    }
    vi.mocked(getAllRecipes).mockResolvedValue(recipes);
  });

  it('returns undefined for a solitary bottle of a parentless category', async () => {
    // Baileys is the only Irish cream and the category sits nowhere in
    // the tree: no sibling bottles, no related categories. An empty
    // drawer is worse than no drawer, so the page gets nothing to
    // render — not a truthy pair of empty lists.
    const substitution = await getSubstitutesForIngredient(
      await getIngredient('liqueur', 'baileys'),
    );

    expect(substitution).toBeUndefined();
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
    // Molasses and evaporated cane rums has 13 child categories, some of
    // which carry child categories of their own (Blended aged rum (Jamaica)
    // and its siblings): the meta-category counts every one of them.
    const members = await getIngredientsForCategory(
      await getCategory('molasses-and-evaporated-cane-rums'),
    );

    const memberSlugs = members.map(({ slug }) => slug);
    // Appleton 12 declares Blended aged rum (Jamaica), a grandchild.
    expect(memberSlugs).toContain('appleton-12');
    expect(new Set(memberSlugs).size).toBe(memberSlugs.length);
    expect(memberSlugs).toHaveLength(123);
  });
});

describe('getCategoryBottleCounts', () => {
  it('counts each category its whole subtree, keyed by slug', async () => {
    const counts = await getCategoryBottleCounts([
      await getCategory('molasses-and-evaporated-cane-rums'),
      await getCategory('fresh-cane-juice-rums'),
      await getCategory('black-pot-still-rum'),
    ]);

    // The same numbers the categories' pages show: the whole subtree, the
    // meta-category included, and 0 for a category holding no bottle.
    expect(counts.get('molasses-and-evaporated-cane-rums')).toBe(123);
    expect(counts.get('fresh-cane-juice-rums')).toBe(45);
    expect(counts.get('black-pot-still-rum')).toBe(0);
  });
});

describe('getTaxonomySubstitutes', () => {
  it('offers the mapped categories of the taxonomy mapping as options', async () => {
    // Appleton 12 declares Blended aged rum (Jamaica): its own mapsTo names
    // Minimalist Tiki's Aged Jamaican rum, which holds no bottle, so the
    // mapped category itself is the option.
    const options = await getTaxonomySubstitutes(
      await getIngredient('spirit', 'appleton-12'),
    );

    expect(options).toEqual([
      {
        taxonomy: { name: 'Minimalist Tiki', slug: 'minimalist-tiki' },
        options: [
          {
            type: 'category',
            category: expect.objectContaining({ slug: 'aged-jamaican-rum' }),
            bottleCount: 0,
          },
        ],
      },
    ]);
  });

  it('maps a node-defined category through its taxonomy file', async () => {
    // A bottle declaring Smuggler's Cove's Blended aged rum takes the node's
    // mapping from the taxonomy file — three Minimalist Tiki styles.
    const ingredient = await getIngredient('spirit', 'el-dorado-15-year');
    const blendedAged = await getCategory('blended-aged-rum');

    const options = await getTaxonomySubstitutes({
      ...ingredient,
      slug: 'test-blended-aged-rum',
      categories: [blendedAged],
    });

    expect(options).toEqual([
      {
        taxonomy: { name: 'Minimalist Tiki', slug: 'minimalist-tiki' },
        options: [
          {
            type: 'category',
            category: expect.objectContaining({ slug: 'aged-demerara-rum' }),
            bottleCount: 0,
          },
          {
            type: 'category',
            category: expect.objectContaining({ slug: 'aged-jamaican-rum' }),
            bottleCount: 0,
          },
          {
            type: 'category',
            category: expect.objectContaining({ slug: 'moderately-aged-rum' }),
            bottleCount: 0,
          },
        ],
      },
    ]);
  });

  it("prefers a loose category's own mapsTo over its node's", async () => {
    // Blended aged rum (Jamaica) sits under the Blended aged rum node (three
    // Minimalist Tiki styles); its own block keeps the Jamaican one only.
    const ingredient = await getIngredient('spirit', 'appleton-12');
    const jamaica = await getCategory('blended-aged-rum-jamaica');

    const options = await getTaxonomySubstitutes({
      ...ingredient,
      slug: 'test-jamaican-aged-rum',
      categories: [jamaica],
    });

    expect(options).toHaveLength(1);
    expect(
      options[0]?.options.map((option) =>
        option.type === 'category' ? option.category.slug : option.bottle.slug,
      ),
    ).toEqual(['aged-jamaican-rum']);
  });

  it('offers the bottles of a mapped node that holds some', async () => {
    // No bottle declares a Minimalist Tiki node yet: a synthetic bottle of
    // Aged Demerara rum maps into Smuggler's Cove's Blended aged rum, which
    // holds bottles (its loose child categories included) — the options are
    // those bottles, not the category.
    const ingredient = await getIngredient('spirit', 'el-dorado-15-year');
    const demerara = await getCategory('aged-demerara-rum');
    const blendedAged = await getCategory('blended-aged-rum');
    const blendedAgedMembers = await getIngredientsForCategory(blendedAged);

    const options = await getTaxonomySubstitutes({
      ...ingredient,
      slug: 'test-aged-demerara-rum',
      categories: [demerara],
    });

    const [mapping] = options;
    expect(mapping?.taxonomy).toEqual({
      name: "Smuggler's Cove",
      slug: 'smugglers-cove',
    });
    expect(mapping?.options).toHaveLength(blendedAgedMembers.length);
    expect(mapping?.options.every((option) => option.type === 'bottle')).toBe(true);
    expect(mapping?.options[0]).toEqual({
      type: 'bottle',
      bottle: expect.objectContaining({ name: expect.any(String) }),
    });
  });

  it('merges the bottles of two mapped nodes, most-used first, each once', async () => {
    // A bottle declaring Minimalist Tiki's Aged Jamaican rum maps into two
    // Smuggler's Cove nodes (Black blended rum and Blended aged rum): the
    // options are both nodes' bottles, merged by recipe count, each once.
    const ingredient = await getIngredient('spirit', 'appleton-12');
    const agedJamaicanRum = await getCategory('aged-jamaican-rum');
    const blackBlendedRum = await getIngredientsForCategory(
      await getCategory('black-blended-rum'),
    );
    const blendedAgedRum = await getIngredientsForCategory(
      await getCategory('blended-aged-rum'),
    );

    const options = await getTaxonomySubstitutes({
      ...ingredient,
      slug: 'test-aged-jamaican-rum',
      categories: [agedJamaicanRum],
    });

    const [mapping] = options;
    expect(mapping?.taxonomy).toEqual({
      name: "Smuggler's Cove",
      slug: 'smugglers-cove',
    });
    const bottleSlugs = (mapping?.options ?? []).map((option) =>
      option.type === 'bottle' ? option.bottle.slug : `category/${option.category.slug}`,
    );
    expect(bottleSlugs.every((slug) => !slug.startsWith('category/'))).toBe(true);

    // Both mapped nodes' bottles, no bottle twice.
    const union = new Set(
      [...blackBlendedRum, ...blendedAgedRum].map(({ slug }) => slug),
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

    // The meta-category counts its 13 child categories and their own
    // children: grandchild categories like Blended aged rum (Jamaica) and
    // Appleton 12 included — the same number its category page shows.
    expect(counts.get('molasses-and-evaporated-cane-rums')).toBe(123);
    expect(counts.get('fresh-cane-juice-rums')).toBe(45);
    // Blended aged rum counts its 19 direct bottles and the 11 of its loose
    // child categories (Blended aged rum (Jamaica) and its siblings).
    expect(counts.get('blended-aged-rum')).toBe(30);
    expect(counts.get('black-pot-still-rum')).toBe(0);
  });

  it('counts zero for nodes of a taxonomy holding no bottle', async () => {
    const counts = await getTaxonomyNodeCounts(await getTaxonomy('minimalist-tiki'));

    expect(counts.size).toBe(8);
    expect([...counts.values()].every((count) => count === 0)).toBe(true);
  });
});

describe('getIngredientsForTaxonomy', () => {
  it("unions its nodes' members, most-used first, each bottle once", async () => {
    const bottles = await getIngredientsForTaxonomy(await getTaxonomy('smugglers-cove'));
    const bottleSlugs = bottles.map(({ slug }) => slug);

    // Every bottle of the taxonomy's nodes, whether it declares a leaf node
    // or a grandchild category of one.
    expect(bottleSlugs).toContain('appleton-12');
    expect(bottleSlugs).toHaveLength(168);
    // Most-used first: the recipe counts descend.
    const recipeCounts = await getIngredientRecipeCounts();
    const counts = bottleSlugs.map((slug) => recipeCounts.get(slug) ?? 0);
    expect(counts).toEqual(counts.toSorted((a, b) => b - a));
  });

  it('counts a bottle living in several nodes of the taxonomy once', async () => {
    const taxonomy = await getTaxonomy('smugglers-cove');
    const bottles = await getIngredientsForTaxonomy(taxonomy);

    // Appleton 12 sits in its leaf category, in the Blended aged rum node
    // and in the Molasses meta-category: three nodes of the same taxonomy,
    // one entry in the union.
    const nodes = await getTaxonomyNodeCounts(taxonomy);
    expect(nodes.get('molasses-and-evaporated-cane-rums')).toBeGreaterThanOrEqual(
      nodes.get('blended-aged-rum') ?? 0,
    );
    const nodesHoldingIt = await Promise.all(
      [
        'blended-aged-rum-jamaica',
        'blended-aged-rum',
        'molasses-and-evaporated-cane-rums',
      ].map(async (slug) =>
        (await getIngredientsForCategory(await getCategory(slug))).some(
          ({ slug: bottleSlug }) => bottleSlug === 'appleton-12',
        ),
      ),
    );
    expect(nodesHoldingIt).toEqual([true, true, true]);
    expect(bottles.filter(({ slug }) => slug === 'appleton-12')).toHaveLength(1);
    expect(new Set(bottles.map(({ slug }) => slug)).size).toBe(bottles.length);
  });

  it('returns no bottle for a taxonomy whose nodes hold none', async () => {
    expect(await getIngredientsForTaxonomy(await getTaxonomy('minimalist-tiki'))).toEqual(
      [],
    );
  });
});

describe('getIngredientRecipeCounts', () => {
  beforeEach(() => {
    vi.mocked(getAllRecipes).mockResolvedValue(recipes);
  });

  it('counts each recipe once per ingredient, including clarification materials', async () => {
    const counts = await getIngredientRecipeCounts();

    // Whole milk: the direct reference in Ordinary Milk Drink plus the
    // milk-clarification material in Clarified Drink — two recipes, one
    // count each.
    expect(counts.get('whole-milk')).toBe(2);
    expect(counts.get('coconut-milk')).toBe(1);
    // Recipes with no reference to an ingredient never zero it out.
    expect(counts.get('unheard-of-bottle')).toBeUndefined();
  });
});
