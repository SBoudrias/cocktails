import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import type { RootIngredient } from '../types/Ingredient.ts';
import type { Recipe } from '../types/Recipe.ts';
import type { Source } from '../types/Source.ts';
import { CATEGORY_ROOT, INGREDIENT_ROOT, TAXONOMY_ROOT } from './constants';
import {
  getIngredient,
  getIngredientRecipeCounts,
  getIngredientRefs,
  getSubstitutesForIngredient,
} from './ingredients';
import { getAllRecipes } from './recipes';

vi.mock(import('./recipes'), () => ({ getAllRecipes: vi.fn() }));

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

vi.mock(import('./fs'), () => ({
  // The fake corpus keeps each parsed file under the type its loader asks for.
  readJSONFile: async <T>(filepath: string): Promise<T | undefined> =>
    catalogue.files.get(filepath) as T | undefined,
}));

vi.mock(import('node:fs/promises'), async (importOriginal) => {
  const actual = await importOriginal();
  // The fake corpus lists its own directories; every other fs call stays real.
  const readdir = vi.fn(
    async (directory: string) => catalogue.directories.get(directory) ?? [],
  );
  return {
    ...actual,
    default: {
      ...actual.default,
      readdir: readdir as unknown as typeof actual.default.readdir,
    },
  };
});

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
  // A broad class holding a narrow style and a sibling style, for the
  // specificity ordering.
  'white-rum': { name: 'White rum', parents: ['Rum'] },
  'white-rum-jamaica': { name: 'White rum (Jamaica)', parents: ['White rum'] },
  'white-rum-trinidad': { name: 'White rum (Trinidad)', parents: ['White rum'] },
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
    // The specificity case: a bottle declaring a narrow style and the broad
    // class above it, its sibling style bottle, and a bottle of the broad
    // class only.
    'white-jamaica-light': {
      name: 'White Jamaica Light',
      categories: ['White rum (Jamaica)', 'White rum'],
    },
    'white-jamaica-gold': {
      name: 'White Jamaica Gold',
      categories: ['White rum (Jamaica)', 'White rum'],
    },
    'white-trinidad-light': {
      name: 'White Trinidad Light',
      categories: ['White rum (Trinidad)', 'White rum'],
    },
    'white-rum-mixed': { name: 'White rum Mixed', categories: ['White rum'] },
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
  // The broader-class bottle is the more used one: two recipes against the
  // narrow sibling's one.
  {
    name: 'White rum Mixed drink',
    slug: 'white-rum-mixed-drink',
    preparation: 'shaken',
    served_on: 'up',
    glassware: 'coupe',
    ingredients: [
      {
        ...wholeMilk,
        name: 'White rum Mixed',
        slug: 'white-rum-mixed',
        type: 'spirit',
        quantity: { amount: 1, unit: 'oz' },
      },
    ],
    source,
    attributions: [],
    refs: [],
  },
  {
    name: 'Another White rum Mixed drink',
    slug: 'another-white-rum-mixed-drink',
    preparation: 'shaken',
    served_on: 'up',
    glassware: 'coupe',
    ingredients: [
      {
        ...wholeMilk,
        name: 'White rum Mixed',
        slug: 'white-rum-mixed',
        type: 'spirit',
        quantity: { amount: 1, unit: 'oz' },
      },
    ],
    source,
    attributions: [],
    refs: [],
  },
  {
    name: 'White Trinidad Light drink',
    slug: 'white-trinidad-light-drink',
    preparation: 'stirred',
    served_on: 'up',
    glassware: 'coupe',
    ingredients: [
      {
        ...wholeMilk,
        name: 'White Trinidad Light',
        slug: 'white-trinidad-light',
        type: 'spirit',
        quantity: { amount: 1, unit: 'oz' },
      },
    ],
    source,
    attributions: [],
    refs: [],
  },
];

/** Hand the ingredient lookups the fixture recipes the test reads. */
function mockRecipes(list: Recipe[]): void {
  vi.mocked(getAllRecipes).mockResolvedValue(list);
  clearDataCaches();
}

/** Drop the memoized data reads a previous test's mocks filled. */
function clearDataCaches(): void {
  for (const cache of globalThis.__cocktailsDataCaches ?? []) cache.clear();
}

describe('getRecipesForIngredient', () => {
  it('includes recipes that use an ingredient as a clarification material', async () => {
    mockRecipes(recipes);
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

    mockRecipes([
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

  it('includes the fat a category ingredient is fat-washed with', async () => {
    const { getRecipesForIngredient } = await import('./ingredients');

    const brownButter = {
      name: 'brown butter',
      slug: 'brown-butter',
      type: 'other',
      categories: [],
      refs: [],
      ingredients: [],
    } satisfies RootIngredient;

    mockRecipes([
      ...recipes,
      {
        ...recipes[0]!,
        name: 'Brown Butter Daiquiri',
        slug: 'brown-butter-daiquiri',
        ingredients: [
          {
            name: 'Blended lightly aged rum',
            slug: 'blended-lightly-aged-rum',
            type: 'category',
            parents: [],
            refs: [],
            quantity: { amount: 2, unit: 'oz' },
            technique: {
              technique: 'fat-wash',
              fat: 'brown butter',
              method: 'room-temp',
            },
          },
        ],
      },
    ]);

    for (const cache of globalThis.__cocktailsDataCaches ?? []) {
      cache.clear();
    }

    const relatedRecipes = await getRecipesForIngredient(brownButter);
    expect(relatedRecipes.map((recipe) => recipe.name)).toEqual([
      'Brown Butter Daiquiri',
    ]);

    for (const cache of globalThis.__cocktailsDataCaches ?? []) {
      cache.clear();
    }
  });
});

describe('getSubstitutesForIngredient', () => {
  /** Serve the fixture catalogue to every lookup the substitution path makes:
   * they memoize module-wide, so each test clears the caches first. */
  function setupCatalogue(): void {
    mockRecipes(catalogueRecipes);
    clearDataCaches();
  }

  it("lists every bottle sharing any of the ingredient's categories", async () => {
    setupCatalogue();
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
    setupCatalogue();
    // Aged rum (Jamaica) sits under Aged rum: its neighbors are the parent
    // itself and its other children, minus the bottle's own categories.
    const substitution = await getSubstitutesForIngredient(
      await getIngredient('spirit', 'blended-jamaica-12'),
    );

    const relatedSlugs = substitution?.relatedCategories.map(({ slug }) => slug);

    expect(relatedSlugs).toEqual(['aged-rum', 'aged-rum-barbados']);
    // The bottle's own categories never appear as related ones — not even
    // its broader declared category, already linked in the page header.
    expect(relatedSlugs).not.toContain('aged-rum-jamaica');
    expect(relatedSlugs).not.toContain('jamaican-rum');
    // Distant branches of the rum tree stay out: only the most specific
    // declared category's own neighbors are related.
    expect(relatedSlugs).not.toContain('rum');
    expect(relatedSlugs).not.toContain('overproof-jamaican-rum');

    // A non-substituting parent keeps its children out: the flavors under
    // Vodka cannot stand in for one another, though the plain parent can.
    const vodkaSubstitution = await getSubstitutesForIngredient(
      await getIngredient('spirit', 'clear-lemon-vodka'),
    );

    expect(vodkaSubstitution?.relatedCategories.map(({ slug }) => slug)).toEqual([
      'vodka',
    ]);
  });

  it('unions across a sparse category and a populated one', async () => {
    setupCatalogue();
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
    setupCatalogue();
    const substitution = await getSubstitutesForIngredient(
      await getIngredient('juice', 'pineapple-juice'),
    );

    expect(substitution).toBeUndefined();
  });

  it('orders substitutes by recipe count, most-used first', async () => {
    setupCatalogue();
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

  it('runs the same-style bottles, then the siblings, then the broader-class matches', async () => {
    setupCatalogue();
    // White Jamaica Light declares a narrow style (White rum (Jamaica), two
    // levels deep) and the broad class above it (White rum, one level deep).
    // Its neighbors fall in the three tiers: White Jamaica Gold shares the
    // narrow style itself (no recipe uses it yet); White Trinidad Light is
    // its sibling style — just as deep, but sharing only the broad class, with
    // one recipe; White rum Mixed stands in the broad class alone and is the
    // most used, with two. The recipe count alone would order them the other
    // way round, and the name would put the gold bottle second.
    const substitution = await getSubstitutesForIngredient(
      await getIngredient('spirit', 'white-jamaica-light'),
    );
    const recipeCounts = await getIngredientRecipeCounts();

    expect(recipeCounts.get('white-jamaica-gold') ?? 0).toBe(0);
    expect(recipeCounts.get('white-rum-mixed')).toBeGreaterThan(
      recipeCounts.get('white-trinidad-light') ?? 0,
    );
    expect(substitution?.substitutes.map(({ slug }) => slug)).toEqual([
      'white-jamaica-gold',
      'white-trinidad-light',
      'white-rum-mixed',
    ]);
  });

  it('returns undefined for a solitary bottle of a parentless category', async () => {
    setupCatalogue();
    // Cream liqueur Original is the only Cream liqueur and the category sits
    // nowhere in the tree: no sibling bottles, no related categories. An
    // empty drawer is worse than no drawer, so the page gets nothing to
    // render — not a truthy pair of empty lists.
    const substitution = await getSubstitutesForIngredient(
      await getIngredient('liqueur', 'cream-liqueur-original'),
    );

    expect(substitution).toBeUndefined();
  });

  it('lists the other bottles of a shared canonical category', async () => {
    setupCatalogue();
    // All three plum liqueurs share the single Plum liqueur category — the
    // unified canonical home for the family — so each one's primary list
    // holds the other two, whatever its own bottle name says, and the
    // parentless category leaves the secondary list empty.
    const substitution = await getSubstitutesForIngredient(
      await getIngredient('liqueur', 'akashi-plum-liqueur'),
    );

    expect(substitution?.substitutes.map(({ slug }) => slug)).toEqual([
      'haru-plum-liqueur',
      'miyo-plum-liqueur',
    ]);
    expect(substitution?.relatedCategories).toEqual([]);
  });
});

describe('getIngredientRefs', () => {
  it("merges the ingredient's refs with its categories', each video and website once", () => {
    const ingredient = {
      ...wholeMilk,
      refs: [
        { type: 'youtube', videoId: 'bottle-video', channel: 'test-channel' },
        { type: 'website', name: 'Bottle review', url: 'https://example.com/review' },
        { type: 'book', title: 'Test book', page: 12 },
      ],
      categories: [
        {
          name: 'Test category',
          slug: 'test-category',
          parents: [],
          type: 'category' as const,
          refs: [
            // The same video and website the bottle already cites.
            { type: 'youtube', videoId: 'bottle-video', channel: 'test-channel' },
            { type: 'website', name: 'Bottle review', url: 'https://example.com/review' },
            { type: 'youtube', videoId: 'category-video', channel: 'test-channel' },
            { type: 'website', name: 'Category list', url: 'https://example.com/list' },
          ],
        },
      ],
    } satisfies RootIngredient;

    const refs = getIngredientRefs(ingredient);

    // The bottle's own refs lead, then its categories'; book refs are neither
    // a video nor a website.
    expect(refs.videos.map((video) => video.videoId)).toEqual([
      'bottle-video',
      'category-video',
    ]);
    expect(refs.websites.map((website) => website.url)).toEqual([
      'https://example.com/review',
      'https://example.com/list',
    ]);
  });

  it('gives empty lists for an ingredient whose categories carry no refs', () => {
    expect(getIngredientRefs(wholeMilk)).toEqual({ videos: [], websites: [] });
  });
});

describe('getIngredientRecipeCounts', () => {
  it('counts each recipe once per ingredient, including clarification materials', async () => {
    mockRecipes(recipes);
    // The counts are memoized from the recipes a previous test mocked.
    clearDataCaches();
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
