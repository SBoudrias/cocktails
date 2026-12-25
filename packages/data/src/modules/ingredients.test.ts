import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { RootIngredient } from '../types/Ingredient.ts';
import type { Recipe } from '../types/Recipe.ts';
import type { Source } from '../types/Source.ts';
import { getCategory, getMappedCategories } from './categories';
import {
  getCategoryBottleCounts,
  getIngredient,
  getIngredientPerCategories,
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

/**
 * The substitution rules are what the ael spec binds to this file, so their
 * tests run on the fixture catalogue below instead of the real data files: a
 * data or taxonomy rework then leaves the bound tests, and their locks, alone.
 * The real catalogue's substitution lists are asserted in
 * `ingredients-catalogue.test.ts`.
 *
 * These maps hold the virtual files and directories the mocked loaders serve.
 */
const catalogue = vi.hoisted(() => ({
  files: new Map<string, unknown>(),
  directories: new Map<string, string[]>(),
}));

vi.mock('./fs', () => ({
  readJSONFile: vi.fn(async (filepath: string) => catalogue.files.get(filepath)),
}));

vi.mock('node:fs/promises', () => ({
  default: {
    readdir: vi.fn(
      async (directory: string) => catalogue.directories.get(directory) ?? [],
    ),
  },
}));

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

type FixtureCategoryFile = {
  name: string;
  parents?: string[];
  substitutable?: boolean;
};

type FixtureIngredientFile = {
  name: string;
  categories?: string[];
};

/** A miniature rum tree, plus the families the edge cases need. */
const categoryFiles: Record<string, FixtureCategoryFile> = {
  rum: { name: 'Rum' },
  'aged-rum': { name: 'Aged rum', parents: ['Rum'] },
  'aged-rum-jamaica': { name: 'Aged rum (Jamaica)', parents: ['Aged rum'] },
  'aged-rum-barbados': { name: 'Aged rum (Barbados)', parents: ['Aged rum'] },
  'jamaican-rum': { name: 'Jamaican rum', parents: ['Rum'] },
  'overproof-jamaican-rum': {
    name: 'Overproof Jamaican rum',
    parents: ['Jamaican rum'],
  },
  'pot-still-overproof-rum': { name: 'Pot still overproof rum', parents: ['Rum'] },
  // A parentless category holding a canonical family of plum liqueurs.
  'plum-liqueur': { name: 'Plum liqueur' },
  // A parentless category holding a single bottle.
  'cream-liqueur': { name: 'Cream liqueur' },
  // Flavor islands: its children cannot stand in for one another.
  vodka: { name: 'Vodka', substitutable: false },
  'lemon-vodka': { name: 'Lemon vodka', parents: ['Vodka'] },
  'raspberry-vodka': { name: 'Raspberry vodka', parents: ['Vodka'] },
};

const ingredientFiles = {
  spirit: {
    'blended-jamaica-12': {
      name: 'Blended Jamaica 12',
      categories: ['Aged rum (Jamaica)', 'Jamaican rum'],
    },
    'blended-jamaica-8': {
      name: 'Blended Jamaica 8',
      categories: ['Aged rum (Jamaica)', 'Jamaican rum'],
    },
    'blended-jamaica-21': {
      name: 'Blended Jamaica 21',
      categories: ['Aged rum (Jamaica)', 'Jamaican rum'],
    },
    'blended-barbados-5': {
      name: 'Blended Barbados 5',
      categories: ['Aged rum (Barbados)'],
    },
    // Lighter cuts: they declare only the broader category, not the aged one.
    'light-jamaica-gold': { name: 'Light Jamaica Gold', categories: ['Jamaican rum'] },
    'light-jamaica-silver': {
      name: 'Light Jamaica Silver',
      categories: ['Jamaican rum'],
    },
    // The only member of the sparse category, and a Jamaican rum besides.
    'pot-still-overproof-white': {
      name: 'Pot still overproof white',
      categories: ['Pot still overproof rum', 'Jamaican rum'],
    },
    'overproof-jamaica-gold': {
      name: 'Overproof Jamaica Gold',
      categories: ['Overproof Jamaican rum'],
    },
    'clear-lemon-vodka': { name: 'Clear lemon vodka', categories: ['Lemon vodka'] },
    'red-raspberry-vodka': {
      name: 'Red raspberry vodka',
      categories: ['Raspberry vodka'],
    },
  },
  liqueur: {
    'akashi-plum-liqueur': {
      name: 'Akashi plum liqueur',
      categories: ['Plum liqueur'],
    },
    'haru-plum-liqueur': { name: 'Haru plum liqueur', categories: ['Plum liqueur'] },
    'miyo-plum-liqueur': { name: 'Miyo plum liqueur', categories: ['Plum liqueur'] },
    'cream-liqueur-original': {
      name: 'Cream liqueur Original',
      categories: ['Cream liqueur'],
    },
  },
  juice: {
    'pineapple-juice': { name: 'Pineapple juice' },
  },
} satisfies Record<string, Record<string, FixtureIngredientFile>>;

/** Serves the fixture catalogue through the mocked loaders. */
function serveCatalogue() {
  for (const [slug, file] of Object.entries(categoryFiles)) {
    catalogue.files.set(path.join(CATEGORY_ROOT, `${slug}.json`), file);
  }
  catalogue.directories.set(
    CATEGORY_ROOT,
    Object.keys(categoryFiles).map((slug) => `${slug}.json`),
  );
  catalogue.directories.set(TAXONOMY_ROOT, []);
  catalogue.directories.set(INGREDIENT_ROOT, Object.keys(ingredientFiles));

  for (const [type, files] of Object.entries(ingredientFiles)) {
    catalogue.directories.set(
      path.join(INGREDIENT_ROOT, type),
      Object.keys(files).map((slug) => `${slug}.json`),
    );
    for (const [slug, file] of Object.entries(files)) {
      catalogue.files.set(path.join(INGREDIENT_ROOT, type, `${slug}.json`), {
        type,
        ...file,
      });
    }
  }
}

serveCatalogue();

/** Two recipes reference Blended Jamaica 8, one Blended Jamaica 21. */
const catalogueRecipes: Recipe[] = [
  {
    name: 'Blended Jamaica 8 drink',
    slug: 'blended-jamaica-8-drink',
    preparation: 'shaken',
    served_on: 'up',
    glassware: 'coupe',
    ingredients: [
      {
        ...wholeMilk,
        name: 'Blended Jamaica 8',
        slug: 'blended-jamaica-8',
        type: 'spirit',
        quantity: { amount: 1, unit: 'oz' },
      },
    ],
    source,
    attributions: [],
    refs: [],
  },
  {
    name: 'Another Blended Jamaica 8 drink',
    slug: 'another-blended-jamaica-8-drink',
    preparation: 'shaken',
    served_on: 'up',
    glassware: 'coupe',
    ingredients: [
      {
        ...wholeMilk,
        name: 'Blended Jamaica 8',
        slug: 'blended-jamaica-8',
        type: 'spirit',
        quantity: { amount: 1, unit: 'oz' },
      },
    ],
    source,
    attributions: [],
    refs: [],
  },
  {
    // Counted through its milk-clarification material, not its ingredients.
    name: 'Blended Jamaica 21 drink',
    slug: 'blended-jamaica-21-drink',
    preparation: 'stirred',
    techniques: [
      {
        technique: 'clarification',
        method: 'milk',
        milk_type: 'Blended Jamaica 21',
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
  beforeEach(() => {
    vi.mocked(getAllRecipes).mockResolvedValue(catalogueRecipes);
    // Every lookup the substitution path memoizes is shared by the whole
    // module, so clear them all before serving the fixture catalogue.
    for (const cache of globalThis.__cocktailsDataCaches ?? []) {
      cache.clear();
    }
  });

  it("lists every bottle sharing any of the ingredient's categories", async () => {
    // Blended Jamaica 12 declares Aged rum (Jamaica) and Jamaican rum:
    // substitution is bottle-level, so the primary list holds the other
    // members of both — the aged blends and the lighter cuts alike.
    const substitution = await getSubstitutesForIngredient(
      await getIngredient('spirit', 'blended-jamaica-12'),
    );

    const substituteSlugs = substitution?.substitutes.map(({ slug }) => slug);

    expect(substituteSlugs).toEqual(
      expect.arrayContaining([
        'blended-jamaica-8',
        'blended-jamaica-21',
        // Lighter cuts share only the broader category.
        'light-jamaica-gold',
        'light-jamaica-silver',
      ]),
    );
    // Each bottle appears once, the bottle itself never does, and a bottle
    // sharing none of its categories stays out.
    expect(new Set(substituteSlugs).size).toBe(substituteSlugs?.length);
    expect(substituteSlugs).not.toContain('blended-jamaica-12');
    expect(substituteSlugs).not.toContain('blended-barbados-5');
  });

  it('lists substitution-friendly sibling categories for the secondary list', async () => {
    // Blended aged rum (Jamaica) sits under Jamaican rum in Indexotica rum
    // classes: its neighbors are the parent and the island's other classes,
    // minus the bottle's own categories.
    const substitution = await getSubstitutesForIngredient(
      await getIngredient('spirit', 'blended-jamaica-12'),
    );

    const relatedSlugs = substitution?.relatedCategories.map(({ slug }) => slug);

    expect(relatedSlugs).toEqual(
      expect.arrayContaining([
        'black-blended-rum-jamaica',
        'blended-lightly-aged-rum-jamaica',
        'jamaican-overproof-rum',
        'navy-strength-jamaican-rum',
      ]),
    );
    // The bottle's own categories never appear as related ones — not even
    // its broader declared category, already linked in the page header.
    expect(relatedSlugs).not.toContain('aged-rum-jamaica');
    expect(relatedSlugs).not.toContain('jamaican-rum');
    // Distant branches of the Rum tree stay out.
    expect(relatedSlugs).not.toContain('rhum-agricole-vieux');
    expect(relatedSlugs).not.toContain('blended-aged-rum');
  });

  it('unions across a sparse category and a populated one', async () => {
    // Pot still overproof white declares Pot still overproof rum (no other
    // member) and Jamaican rum (five other members): every member of both
    // supplies the primary list, so the populated shelf shows up.
    const substitution = await getSubstitutesForIngredient(
      await getIngredient('spirit', 'pot-still-overproof-white'),
    );

    expect(substitution?.substitutes.map(({ slug }) => slug)).toEqual(
      expect.arrayContaining(['blended-jamaica-8', 'light-jamaica-silver']),
    );
    // The whole populated shelf shows up, beside the empty one's nothing.
    expect(substitution?.substitutes).toHaveLength(5);
  });

  it('returns undefined for an ingredient without categories', async () => {
    const substitution = await getSubstitutesForIngredient(
      await getIngredient('juice', 'pineapple-juice'),
    );

    expect(substitution).toBeUndefined();
  });

  it('orders substitutes by recipe count, most-used first', async () => {
    const substitution = await getSubstitutesForIngredient(
      await getIngredient('spirit', 'blended-jamaica-12'),
    );

    // Blended Jamaica 8 is the most-used, then Blended Jamaica 21 (counted
    // through its milk-clarification material); the unused bottles tie and
    // break alphabetically.
    expect(substitution?.substitutes.map(({ slug }) => slug)).toEqual([
      'blended-jamaica-8',
      'blended-jamaica-21',
      'light-jamaica-gold',
      'light-jamaica-silver',
      'pot-still-overproof-white',
    ]);
  });

  it('returns undefined for a solitary bottle of a parentless category', async () => {
    // Cream liqueur Original is the only Cream liqueur and the category sits
    // nowhere in the tree: no sibling bottles, no related categories. An
    // empty drawer is worse than no drawer, so the page gets nothing to
    // render — not a truthy pair of empty lists.
    const substitution = await getSubstitutesForIngredient(
      await getIngredient('liqueur', 'cream-liqueur-original'),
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
    // Lightly aged/filtered rum is a Minimalist Tiki node no bottle declares:
    // its class is the one its mapping names in Smuggler's Cove, whose
    // bottles its page therefore lists.
    const category = await getCategory('lightly-aged-filtered-rum');
    const members = await getIngredientsForCategory(category);
    const ingredientsByCategory = await getIngredientPerCategories();
    const mappedSlugs = (await getMappedCategories(category)).flatMap(({ categories }) =>
      categories.flatMap(({ slug }) =>
        (ingredientsByCategory[slug] ?? []).map(({ slug: bottleSlug }) => bottleSlug),
      ),
    );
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
    // Smuggler's Cove's Black blended rum and Indexotica rum classes' Black
    // blended rum (Jamaica) share bottles: Coruba is both, and its page
    // lists it once.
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
      await getCategory('black-pot-still-rum'),
    ]);

    // The same numbers the categories' pages show: the whole subtree, the
    // meta-category included, the bottles its classes map to as well, and 0
    // for a category holding no bottle. (The meta-categories map to nothing:
    // a group heading is no other taxonomy's class.)
    expect(counts.get('molasses-and-evaporated-cane-rums')).toBe(101);
    expect(counts.get('fresh-cane-juice-rums')).toBe(45);
    expect(counts.get('black-pot-still-rum')).toBe(0);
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
    // A bottle declaring Smuggler's Cove's Blended long aged rum takes the
    // node's mapping from the taxonomy file — two Minimalist Tiki styles,
    // which hold no bottle of their own.
    const ingredient = await getIngredient('spirit', 'el-dorado-15-year');
    const longAged = await getCategory('blended-long-aged-rum');

    const options = await getTaxonomySubstitutes({
      ...ingredient,
      slug: 'test-blended-long-aged-rum',
      categories: [longAged],
    });

    expect(options).toEqual([
      {
        taxonomy: { name: 'Minimalist Tiki', slug: 'minimalist-tiki' },
        options: [
          {
            type: 'category',
            category: expect.objectContaining({ slug: 'aged-demerara-rum' }),
            bottleCount: 20,
          },
          {
            type: 'category',
            category: expect.objectContaining({ slug: 'aged-jamaican-rum' }),
            bottleCount: 38,
          },
        ],
      },
    ]);
  });

  it('maps an Indexotica rum class into both other taxonomies', async () => {
    // Blended aged rum (Jamaica) is a node of Indexotica rum classes: its
    // mapping names Minimalist Tiki's Aged Jamaican rum (which holds no
    // bottle of its own, so the category is the option) and Smuggler's Cove's
    // Blended aged rum (whose own bottles are the options).
    const ingredient = await getIngredient('spirit', 'appleton-12');
    const jamaica = await getCategory('blended-aged-rum-jamaica');
    const ingredientsByCategory = await getIngredientPerCategories();
    const blendedAgedOwn = ingredientsByCategory['blended-aged-rum'] ?? [];

    const options = await getTaxonomySubstitutes({
      ...ingredient,
      slug: 'test-jamaican-aged-rum',
      categories: [jamaica],
    });

    const [tiki, coves] = options;
    expect(tiki).toEqual({
      taxonomy: { name: 'Minimalist Tiki', slug: 'minimalist-tiki' },
      options: [
        {
          type: 'category',
          category: expect.objectContaining({ slug: 'aged-jamaican-rum' }),
          bottleCount: 38,
        },
      ],
    });
    expect(coves?.taxonomy).toEqual({
      name: "Smuggler's Cove",
      slug: 'smugglers-cove',
    });
    expect(coves?.options).toHaveLength(blendedAgedOwn.length);
    expect(coves?.options.every((option) => option.type === 'bottle')).toBe(true);
  });

  it('offers the bottles of a mapped node that holds some, and the category of one that holds none', async () => {
    // A synthetic bottle of Minimalist Tiki's Aged Demerara rum maps into two
    // Indexotica rum classes: Blended aged rum (Demerara) holds one bottle,
    // Black blended rum (Demerara) holds none of its own — the option is the
    // category, its count the Smuggler's Cove bottles its page lists.
    const ingredient = await getIngredient('spirit', 'el-dorado-15-year');
    const demerara = await getCategory('aged-demerara-rum');

    const options = await getTaxonomySubstitutes({
      ...ingredient,
      slug: 'test-aged-demerara-rum',
      categories: [demerara],
    });

    const [classes] = options;
    expect(classes?.taxonomy).toEqual({
      name: 'Indexotica rum classes',
      slug: 'indexotica-rum-classes',
    });
    expect(classes?.options).toEqual([
      {
        type: 'category',
        category: expect.objectContaining({ slug: 'black-blended-rum-demerara' }),
        bottleCount: 10,
      },
      {
        type: 'bottle',
        bottle: expect.objectContaining({ slug: 'el-dorado-lbi-dhe' }),
      },
    ]);
  });

  it('merges the bottles of two mapped nodes, most-used first, each once', async () => {
    // A bottle declaring Minimalist Tiki's Aged Jamaican rum maps into two
    // Smuggler's Cove nodes (Black blended rum and Blended aged rum): the
    // options are both nodes' own bottles, merged by recipe count, each once.
    const ingredient = await getIngredient('spirit', 'appleton-12');
    const agedJamaicanRum = await getCategory('aged-jamaican-rum');
    // Both Smuggler's Cove classes are leaf nodes: the bottles declaring
    // them are the members they hold themselves.
    const ingredientsByCategory = await getIngredientPerCategories();
    const blackBlendedRum = ingredientsByCategory['black-blended-rum'] ?? [];
    const blendedAgedRum = ingredientsByCategory['blended-aged-rum'] ?? [];

    const options = await getTaxonomySubstitutes({
      ...ingredient,
      slug: 'test-aged-jamaican-rum',
      categories: [agedJamaicanRum],
    });

    const mapping = options.find(({ taxonomy }) => taxonomy.slug === 'smugglers-cove');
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
    // children — the same number its category page shows. It maps to nothing
    // in the other taxonomies: a group heading names no spirit class there.
    expect(counts.get('molasses-and-evaporated-cane-rums')).toBe(101);
    expect(counts.get('fresh-cane-juice-rums')).toBe(45);
    // Blended aged rum adds the bottles of the three Indexotica rum classes
    // its mapping names to its own 19.
    expect(counts.get('blended-aged-rum')).toBe(30);
    expect(counts.get('black-pot-still-rum')).toBe(0);
  });

  it('counts the bottles of the classes a node maps to in the other taxonomies', async () => {
    const counts = await getTaxonomyNodeCounts(await getTaxonomy('minimalist-tiki'));

    // Minimalist Tiki holds no bottle of its own: every number counts the
    // Smuggler's Cove and Indexotica rum classes its node maps to.
    expect(counts.size).toBe(8);
    expect(counts.get('moderately-aged-rum')).toBe(51);
    expect(counts.get('aged-jamaican-rum')).toBe(38);
    expect(counts.get('unaged-jamaican-overproof-rum')).toBe(6);
  });
});

describe('getIngredientsForTaxonomy', () => {
  it("unions its nodes' members, most-used first, each bottle once", async () => {
    const bottles = await getIngredientsForTaxonomy(await getTaxonomy('smugglers-cove'));
    const bottleSlugs = bottles.map(({ slug }) => slug);

    // Every bottle of the taxonomy's nodes, each once.
    expect(bottleSlugs).toContain('angostura-1919-rum');
    expect(bottleSlugs).toHaveLength(168);
    // Most-used first: the recipe counts descend.
    const recipeCounts = await getIngredientRecipeCounts();
    const counts = bottleSlugs.map((slug) => recipeCounts.get(slug) ?? 0);
    expect(counts).toEqual(counts.toSorted((a, b) => b - a));
  });

  it('counts a bottle living in several nodes of the taxonomy once', async () => {
    const taxonomy = await getTaxonomy('indexotica-rum-classes');
    const bottles = await getIngredientsForTaxonomy(taxonomy);

    // Appleton 12 declares two nodes of Indexotica rum classes: its own
    // class, Blended aged rum (Jamaica), and Jamaican rum above it.
    const nodes = await getTaxonomyNodeCounts(taxonomy);
    expect(nodes.get('jamaican-rum')).toBeGreaterThanOrEqual(
      nodes.get('blended-aged-rum-jamaica') ?? 0,
    );
    const nodesHoldingIt = await Promise.all(
      ['blended-aged-rum-jamaica', 'jamaican-rum'].map(async (slug) =>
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
    // lists comes from the Smuggler's Cove and Indexotica rum classes its
    // nodes map to.
    const bottles = await getIngredientsForTaxonomy(await getTaxonomy('minimalist-tiki'));
    const bottleSlugs = bottles.map(({ slug }) => slug);

    expect(bottleSlugs).toContain('smith-and-cross');
    expect(bottleSlugs).toContain('appleton-12');
    expect(bottleSlugs).toContain('avua-amburana');
    expect(new Set(bottleSlugs).size).toBe(bottleSlugs.length);
  });
});

describe('getIngredientRecipeCounts', () => {
  beforeEach(() => {
    vi.mocked(getAllRecipes).mockResolvedValue(recipes);
    // The counts are memoized from the recipes a previous test mocked.
    for (const cache of globalThis.__cocktailsDataCaches ?? []) {
      cache.clear();
    }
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
