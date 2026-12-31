import type {
  Category,
  RootIngredient,
  TaxonomySubstitutionOptions,
} from '@cocktails/data';
import {
  getIngredient,
  getIngredientRecipeCounts,
  getRecipesForIngredient,
  getSubstitutesForIngredient,
  getTaxonomySubstitutes,
} from '@cocktails/data/ingredients';
import type * as IngredientsModule from '@cocktails/data/ingredients';
import { getTaxonomies, getTaxonomyNodes } from '@cocktails/data/taxonomies';
import type * as TaxonomiesModule from '@cocktails/data/taxonomies';
import { screen, waitFor, within } from '@testing-library/react';
import mockRouter from 'next-router-mock';
import { describe, expect, it, onTestFinished, vi } from 'vitest';
import { buildCatalog } from '#/modules/catalog/buildCatalog';
import {
  getCategoryUrl,
  getIngredientEditUrl,
  getIngredientUrl,
  getRecipeUrl,
} from '#/modules/url';
import { getJsonLdDocument, getJsonLdDocuments } from '#/testing/jsonLd';
import { bottle, byFixtureCount, category, shelf } from '#/testing/mockIngredient';
import { mockRecipe } from '#/testing/mockRecipe';
import { searchNoMatches } from '#/testing/searchNoMatches';
import { serveJson, sharedJsonServer } from '#/testing/sharedJsonServer';
import { setupApp } from '#/vitest.setup';
import IngredientPage from './page';

vi.mock(import('@cocktails/data/ingredients'), async (importOriginal) => ({
  ...(await importOriginal<typeof IngredientsModule>()),
  getIngredient: vi.fn(),
  getRecipesForIngredient: vi.fn(),
  getSubstitutesForIngredient: vi.fn(),
  getTaxonomySubstitutes: vi.fn(),
  getIngredientRecipeCounts: vi.fn(),
}));
vi.mock(import('@cocktails/data/taxonomies'), async (importOriginal) => ({
  ...(await importOriginal<typeof TaxonomiesModule>()),
  getTaxonomies: vi.fn(),
  getTaxonomyNodes: vi.fn(),
}));

/**
 * Every ingredient, category, substitute and recipe on these pages is
 * synthetic: what the page renders — names, counts, orderings, links — is
 * asserted against the fixtures built in this file, never against the real
 * data corpus. Adding recipes or bottles to the corpus cannot break these
 * tests; the corpus itself is covered by the @cocktails/data module tests.
 */

// The juice page: recipes through the catalog (the client-rendered list),
// calculators keyed off its type and acidity. No categories: no
// substitution section at all.
const TEST_JUICE = {
  type: 'juice',
  slug: 'test-juice',
  name: 'Test Juice',
} as const;

// The spirit page: category chips under the title, a substitution preview
// with its see-all row (more than five options total, so the drawer shape).
const TEST_SPIRIT = {
  type: 'spirit',
  slug: 'test-spirit',
  name: 'Test Spirit',
} as const;

// The rum-like page: a specific shelf and a broad category, both with other
// members, and neighbors in the tree — the full drawer, both lists.
const TEST_JAMAICAN_RUM = {
  type: 'spirit',
  slug: 'test-jamaican-rum',
  name: 'Test Jamaican Rum',
} as const;

// The taxonomy-only page: nothing but the mapping's options — no sibling
// bottle, no related category — so the large shape's preview rows come from
// the options themselves.
const TEST_TAXONOMY_ONLY = {
  type: 'spirit',
  slug: 'test-taxonomy-only',
  name: 'Test Taxonomy Only',
} as const;

// The house blend: a bottle whose file carries its own preparation — the
// bottles it mixes and the step that does it — beside a description, so the
// page renders an ingredient list, an instruction list and a description card.
const TEST_HOUSE_BLEND = {
  type: 'bitter',
  slug: 'test-house-blend',
  name: 'Test House Blend',
} as const;

// The two-guide page: equivalents from two taxonomies, more rows than fit
// inline, so the reader's preferred taxonomy decides the group the preview
// leads with.
const TEST_TWO_GUIDES = {
  type: 'spirit',
  slug: 'test-two-guides-bottle',
  name: 'Test Two Guides Bottle',
} as const;

// The taxonomy-mapped page: the mapped node of the other taxonomy holds
// bottles, so the option is a bottle with its recipe count, not a category.
const TEST_MAPPED_BOTTLE = {
  type: 'spirit',
  slug: 'test-mapped-bottle',
  name: 'Test Mapped Bottle',
} as const;

// A shelf of many bottles: the drawer scrolls, so its list is uncapped.
const TEST_BIG_SHELF_BOTTLE = {
  type: 'spirit',
  slug: 'test-big-shelf-bottle',
  name: 'Test Big Shelf Bottle',
} as const;

// The classified bottle: one category a taxonomy node classifies through its
// parents, one loose category beside it — the two chip groups.
const TEST_CLASSIFIED = {
  type: 'spirit',
  slug: 'test-classified-bottle',
  name: 'Test Classified Bottle',
} as const;

// The same two categories in the other order: the classified one leads only
// once it is the reader's preferred taxonomy.
const TEST_LOOSE_FIRST = {
  type: 'spirit',
  slug: 'test-loose-first-bottle',
  name: 'Test Loose First Bottle',
} as const;

// A flavor island in a non-substituting family: only its family root remains.
const TEST_FLAVORED = {
  type: 'spirit',
  slug: 'test-flavored-bottle',
  name: 'Test Flavored Bottle',
} as const;

// The lone bottle of a parentless category with a description: no
// substitution section, but the category's description card with its link.
const TEST_SOLITARY = {
  type: 'liqueur',
  slug: 'test-solitary-bottle',
  name: 'Test Solitary Bottle',
} as const;

// A bottle holding two described categories: the page pages through their
// description cards in a carousel.
const TEST_TWO_CATEGORIES = {
  type: 'spirit',
  slug: 'test-two-categories',
  name: 'Test Two Categories',
} as const;

// A bottle of a small shelf: two other members, plain inline lists, no drawer.
const TEST_SMALL_SHELF_BOTTLE = {
  type: 'spirit',
  slug: 'test-small-shelf-bottle',
  name: 'Test Small Shelf Bottle',
} as const;

// A page over the inline limit with one drop-in bottle and six nearby
// styles: the preview keeps the drop-in alone and the drawer holds the rest.
const TEST_ONE_DROP_IN = {
  type: 'spirit',
  slug: 'test-one-drop-in',
  name: 'Test One Drop In',
} as const;

// A page under the inline limit whose other-guide list repeats one of its own
// drop-in bottles beside a bottle the drop-in list does not hold.
const TEST_DUPLICATE_EQUIVALENTS = {
  type: 'spirit',
  slug: 'test-duplicate-equivalents',
  name: 'Test Duplicate Equivalents',
} as const;

// The spirit page's single category and its other members. The preview
// asserts their order, so the counts — what every list sorts by — are the
// fixture; seven bottles make more than six options, the drawer shape.
const spiritCategory = category('Test gin');
const spiritSubstituteCounts = [40, 30, 20, 10, 5, 0, 0] as const;
const spiritSubstituteNames = [
  'Top Count Gin',
  'Mid Count Gin',
  'Low Count Gin',
  'Fourth Count Gin',
  'Fifth Count Gin',
  'Unused Gin',
  'Spare Gin',
];
const { substitutes: spiritSubstitutes, counts: spiritRecipeCounts } = shelf(
  spiritSubstituteNames.map(
    (name, index) => [name, spiritSubstituteCounts[index]!] as const,
  ),
  [spiritCategory],
);

// The jamaican-rum page's tree: its most specific shelf under an aged-rum
// category, whose sibling supplies the related-category list. The third
// bottle declares the broader category alongside the shelf, the fourth only
// the broader one — both must appear, each once.
const agedRumCategory = category('Test aged rum');
const shelfCategory = category('Test shelf rum', { parents: [agedRumCategory] });
const broadRumCategory = category('Test broad rum');
const siblingShelfCategory = category('Test sibling shelf', {
  parents: [agedRumCategory],
});

const { substitutes: jamaicanRumSubstitutes, counts: jamaicanRumRecipeCounts } = shelf(
  [
    ['Top Count Aged Rum', 4],
    ['Mid Count Aged Rum', 3],
    ['Low Count Aged Rum', 2, [shelfCategory, broadRumCategory]],
    ['Broad Only Rum', 1, [broadRumCategory]],
    ['Tail Count Aged Rum', 0],
  ],
  [shelfCategory],
);
const jamaicanRumRelatedCategories = [agedRumCategory, siblingShelfCategory];
// The taxonomy mapping's options: the other taxonomy's styles that hold no
// bottle, so the mapped categories themselves are the options.
const mappedStyleOne = category('Test mapped style one');
const mappedStyleTwo = category('Test mapped style two');
const jamaicanRumTaxonomyOptions: TaxonomySubstitutionOptions[] = [
  {
    taxonomy: { name: 'Test Minimalist Tiki', slug: 'test-minimalist-tiki' },
    options: [
      { type: 'category', category: mappedStyleOne },
      { type: 'category', category: mappedStyleTwo },
    ],
  },
];
/** What the see-all trigger names: every bottle row the drawer holds — the
 * drop-in bottles and the mapping's equivalents, never the nearby styles
 * that stay on the page. */
const jamaicanRumTotal =
  jamaicanRumSubstitutes.length +
  jamaicanRumTaxonomyOptions.flatMap(({ options }) => options).length;

// The big-shelf page: one category holding more bottles than the page shows,
// so the drawer's list is uncapped and its count comes from the fixture.
// Counts descend with the name's number, so the first bottle is the
// most-used and the last the least — a derived ordering, easy to eyeball.
const bigShelfCategory = category('Test big shelf');
const bigShelfMemberCount = 32;
const { substitutes: bigShelfSubstitutes, counts: bigShelfRecipeCounts } = shelf(
  Array.from(
    { length: bigShelfMemberCount },
    (unused, index) =>
      [`Big Shelf Bottle ${index + 1}`, bigShelfMemberCount - index - 1] as const,
  ),
  [bigShelfCategory],
);

// The flavored page: a family whose children cannot substitute with one
// another, so only the family root stays in the related-category list.
const flavoredFamily = category('Test flavored family', { substitutable: false });
const flavoredShelf = category('Test flavored shelf', { parents: [flavoredFamily] });
const otherFlavoredShelf = category('Test other flavored shelf', {
  parents: [flavoredFamily],
});

// The solitary page: its parentless category, alone in the tree — but with a
// description, so the page shows the category's description card.
const solitaryCategory = category('Test parentless', {
  description: 'Test parentless description',
});

// The two-category page: two described categories, so their description cards
// page through a carousel.
const firstDescribedCategory = category('Test first described', {
  description: 'Test first description',
});
const secondDescribedCategory = category('Test second described', {
  description: 'Test second description',
});

// The small-shelf page: two other bottles — three rows, no ceremony.
const smallShelfCategory = category('Test small shelf');
const { substitutes: smallShelfSubstitutes } = shelf(
  [
    ['Small Shelf First', 2],
    ['Small Shelf Second', 1],
  ],
  [smallShelfCategory],
);

// The one-drop-in page: one sibling bottle and six nearby styles — seven
// rows, so the large shape, with a single drop-in to lead its preview.
const oneDropInShelfCategory = category('Test one drop-in shelf');
const { substitutes: oneDropInSubstitutes, counts: oneDropInRecipeCounts } = shelf(
  [['One Drop In Bottle', 5]],
  [oneDropInShelfCategory],
);
const oneDropInRelatedCategories = [
  'Test nearby style one',
  'Test nearby style two',
  'Test nearby style three',
  'Test nearby style four',
  'Test nearby style five',
  'Test nearby style six',
].map((name) => category(name));

// The duplicate-equivalents page: its other-guide list carries one of its own
// drop-in bottles (the mapping's name for a class the bottle already holds)
// beside a bottle the drop-in list does not hold.
const duplicateEquivalentsShelfCategory = category('Test duplicate shelf');
const {
  substitutes: duplicateEquivalentsSubstitutes,
  counts: duplicateEquivalentsRecipeCounts,
} = shelf(
  [
    ['Duplicate Shelf First', 2],
    ['Duplicate Shelf Second', 1],
  ],
  [duplicateEquivalentsShelfCategory],
);
const freshEquivalentBottle = bottle('Fresh Equivalent Bottle');
const duplicateEquivalentsTaxonomyOptions: TaxonomySubstitutionOptions[] = [
  {
    taxonomy: { name: 'Test other guide', slug: 'test-other-guide' },
    options: [
      { type: 'bottle', bottle: duplicateEquivalentsSubstitutes[0]! },
      { type: 'bottle', bottle: freshEquivalentBottle },
    ],
  },
];

// The classified page: a shelf hanging under a taxonomy node, and a loose
// category beside it. The bottle files the shelf, not the node — the walk up
// its parents is what finds the taxonomy.
const classifiedTaxonomy = {
  name: 'Test Smuggler Taxonomy',
  slug: 'test-smuggler-taxonomy',
} as const;
const taxonomyNodeCategory = category('Test taxonomy node');
const classifiedShelf = category('Test classified shelf', {
  parents: [taxonomyNodeCategory],
});
const classifiedLoose = category('Test loose rum');

// The taxonomy-only page's options: seven mapped categories, all empty — more
// rows than the page shows inline, so the section takes the drawer shape.
const taxonomyOnlyCategory = category('Test taxonomy-only node');
const taxonomyOnlyOptions = Array.from({ length: 7 }, (unused, index) =>
  category(`Test mapped option ${index + 1}`),
);
const taxonomyOnlyTaxonomyOptions: TaxonomySubstitutionOptions[] = [
  {
    taxonomy: { name: 'Test Minimalist Tiki', slug: 'test-minimalist-tiki' },
    options: taxonomyOnlyOptions.map((mapped) => ({
      type: 'category',
      category: mapped,
    })),
  },
];

const twoGuidesFirstOptions = Array.from({ length: 2 }, (unused, index) =>
  category(`Test first guide option ${index + 1}`),
);
const twoGuidesPreferredOptions = Array.from({ length: 5 }, (unused, index) =>
  category(`Test preferred guide option ${index + 1}`),
);
const twoGuidesTaxonomyOptions: TaxonomySubstitutionOptions[] = [
  {
    taxonomy: { name: 'Test first guide', slug: 'test-first-guide' },
    options: twoGuidesFirstOptions.map((mapped) => ({
      type: 'category',
      category: mapped,
    })),
  },
  {
    taxonomy: { name: 'Test preferred guide', slug: 'test-preferred-guide' },
    options: twoGuidesPreferredOptions.map((mapped) => ({
      type: 'category',
      category: mapped,
    })),
  },
];

// The taxonomy-mapped page's option: a bottle of the mapped node, with its
// own recipe count.
const mappedBottleCategory = category('Test mapped node');
const { substitutes: mappedBottleOptions, counts: mappedBottleRecipeCounts } = shelf(
  [['Mapped Node Bottle', 7]],
  [mappedBottleCategory],
);

// Every ingredient page the file renders, keyed by slug.
const pages: Record<string, RootIngredient> = {
  [TEST_JUICE.slug]: {
    name: TEST_JUICE.name,
    slug: TEST_JUICE.slug,
    type: 'juice',
    acidity: 0.8,
    categories: [],
    refs: [],
    ingredients: [],
  },
  [TEST_SPIRIT.slug]: {
    name: TEST_SPIRIT.name,
    slug: TEST_SPIRIT.slug,
    type: 'spirit',
    categories: [spiritCategory],
    refs: [],
    ingredients: [],
  },
  [TEST_JAMAICAN_RUM.slug]: {
    name: TEST_JAMAICAN_RUM.name,
    slug: TEST_JAMAICAN_RUM.slug,
    type: 'spirit',
    categories: [shelfCategory, broadRumCategory],
    refs: [],
    ingredients: [],
  },
  [TEST_BIG_SHELF_BOTTLE.slug]: {
    name: TEST_BIG_SHELF_BOTTLE.name,
    slug: TEST_BIG_SHELF_BOTTLE.slug,
    type: 'spirit',
    categories: [bigShelfCategory],
    refs: [],
    ingredients: [],
  },
  [TEST_FLAVORED.slug]: {
    name: TEST_FLAVORED.name,
    slug: TEST_FLAVORED.slug,
    type: 'spirit',
    categories: [flavoredShelf],
    refs: [],
    ingredients: [],
  },
  [TEST_SOLITARY.slug]: {
    name: TEST_SOLITARY.name,
    slug: TEST_SOLITARY.slug,
    type: 'liqueur',
    categories: [solitaryCategory],
    refs: [],
    ingredients: [],
  },
  [TEST_TWO_CATEGORIES.slug]: {
    name: TEST_TWO_CATEGORIES.name,
    slug: TEST_TWO_CATEGORIES.slug,
    type: 'spirit',
    categories: [firstDescribedCategory, secondDescribedCategory],
    refs: [],
    ingredients: [],
  },
  [TEST_MAPPED_BOTTLE.slug]: {
    name: TEST_MAPPED_BOTTLE.name,
    slug: TEST_MAPPED_BOTTLE.slug,
    type: 'spirit',
    categories: [mappedBottleCategory],
    refs: [],
    ingredients: [],
  },
  [TEST_TAXONOMY_ONLY.slug]: {
    name: TEST_TAXONOMY_ONLY.name,
    slug: TEST_TAXONOMY_ONLY.slug,
    type: 'spirit',
    categories: [taxonomyOnlyCategory],
    refs: [],
    ingredients: [],
  },
  [TEST_TWO_GUIDES.slug]: {
    name: TEST_TWO_GUIDES.name,
    slug: TEST_TWO_GUIDES.slug,
    type: 'spirit',
    categories: [taxonomyOnlyCategory],
    refs: [],
    ingredients: [],
  },
  [TEST_SMALL_SHELF_BOTTLE.slug]: {
    name: TEST_SMALL_SHELF_BOTTLE.name,
    slug: TEST_SMALL_SHELF_BOTTLE.slug,
    type: 'spirit',
    categories: [smallShelfCategory],
    refs: [],
    ingredients: [],
  },
  [TEST_ONE_DROP_IN.slug]: {
    name: TEST_ONE_DROP_IN.name,
    slug: TEST_ONE_DROP_IN.slug,
    type: 'spirit',
    categories: [oneDropInShelfCategory],
    refs: [],
    ingredients: [],
  },
  [TEST_DUPLICATE_EQUIVALENTS.slug]: {
    name: TEST_DUPLICATE_EQUIVALENTS.name,
    slug: TEST_DUPLICATE_EQUIVALENTS.slug,
    type: 'spirit',
    categories: [duplicateEquivalentsShelfCategory],
    refs: [],
    ingredients: [],
  },
  [TEST_CLASSIFIED.slug]: {
    name: TEST_CLASSIFIED.name,
    slug: TEST_CLASSIFIED.slug,
    type: 'spirit',
    categories: [classifiedShelf, classifiedLoose],
    refs: [],
    ingredients: [],
  },
  [TEST_LOOSE_FIRST.slug]: {
    name: TEST_LOOSE_FIRST.name,
    slug: TEST_LOOSE_FIRST.slug,
    type: 'spirit',
    categories: [classifiedLoose, classifiedShelf],
    refs: [],
    ingredients: [],
  },
  [TEST_HOUSE_BLEND.slug]: {
    name: TEST_HOUSE_BLEND.name,
    slug: TEST_HOUSE_BLEND.slug,
    type: 'bitter',
    description: 'Test house blend description',
    categories: [],
    refs: [],
    ingredients: [
      {
        ...bottle('Test component one'),
        type: 'bitter',
        quantity: { amount: 2, unit: 'part' },
      },
      {
        ...bottle('Test component two'),
        type: 'bitter',
        quantity: { amount: 1, unit: 'part' },
      },
    ],
    instructions: ['Combine 2 parts Test component one with 1 part Test component two.'],
  },
};

vi.mocked(getIngredient).mockImplementation(async (type, slug) => {
  const ingredient = pages[slug];
  if (ingredient?.type !== type) {
    throw new Error(`no test ingredient: ${type}/${slug}`);
  }
  return ingredient;
});

// One taxonomy, classifying the one node the classified page's shelf hangs
// under: every other category in the file is loose.
vi.mocked(getTaxonomies).mockResolvedValue([
  {
    name: classifiedTaxonomy.name,
    slug: classifiedTaxonomy.slug,
    refs: [],
    nodes: [
      {
        name: taxonomyNodeCategory.name,
        slug: taxonomyNodeCategory.slug,
        categoryType: 'spirit',
      },
    ],
  },
]);
vi.mocked(getTaxonomyNodes).mockResolvedValue(
  new Map([
    [
      taxonomyNodeCategory.slug,
      {
        name: taxonomyNodeCategory.name,
        slug: taxonomyNodeCategory.slug,
        categoryType: 'spirit',
        taxonomySlug: classifiedTaxonomy.slug,
      },
    ],
  ]),
);

/** The substitution content each bottle page gets, keyed by slug. */
const substitutionBySlug = new Map<
  string,
  { substitutes: RootIngredient[]; relatedCategories: Category[] }
>([
  [TEST_SPIRIT.slug, { substitutes: spiritSubstitutes, relatedCategories: [] }],
  [
    TEST_JAMAICAN_RUM.slug,
    {
      substitutes: jamaicanRumSubstitutes,
      relatedCategories: jamaicanRumRelatedCategories,
    },
  ],
  [
    TEST_BIG_SHELF_BOTTLE.slug,
    { substitutes: bigShelfSubstitutes, relatedCategories: [] },
  ],
  [TEST_FLAVORED.slug, { substitutes: [], relatedCategories: [flavoredFamily] }],
  [TEST_SOLITARY.slug, { substitutes: [], relatedCategories: [] }],
  [
    TEST_SMALL_SHELF_BOTTLE.slug,
    { substitutes: smallShelfSubstitutes, relatedCategories: [] },
  ],
  [
    TEST_ONE_DROP_IN.slug,
    {
      substitutes: oneDropInSubstitutes,
      relatedCategories: oneDropInRelatedCategories,
    },
  ],
  [
    TEST_DUPLICATE_EQUIVALENTS.slug,
    { substitutes: duplicateEquivalentsSubstitutes, relatedCategories: [] },
  ],
  [TEST_MAPPED_BOTTLE.slug, { substitutes: [], relatedCategories: [] }],
  [TEST_TAXONOMY_ONLY.slug, { substitutes: [], relatedCategories: [] }],
  [TEST_TWO_GUIDES.slug, { substitutes: [], relatedCategories: [] }],
]);

/** The taxonomy mapping's options each bottle page gets, keyed by slug. */
const taxonomyOptionsBySlug = new Map<string, TaxonomySubstitutionOptions[]>([
  [TEST_JAMAICAN_RUM.slug, jamaicanRumTaxonomyOptions],
  [TEST_DUPLICATE_EQUIVALENTS.slug, duplicateEquivalentsTaxonomyOptions],
  [TEST_TAXONOMY_ONLY.slug, taxonomyOnlyTaxonomyOptions],
  [TEST_TWO_GUIDES.slug, twoGuidesTaxonomyOptions],
  [
    TEST_MAPPED_BOTTLE.slug,
    [
      {
        taxonomy: { name: 'Test Minimalist Tiki', slug: 'test-minimalist-tiki' },
        options: mappedBottleOptions.map((bottle) => ({ type: 'bottle', bottle })),
      },
    ],
  ],
]);

vi.mocked(getSubstitutesForIngredient).mockImplementation(async (ingredient) => {
  // No categories at all — and the empty pair (a solitary bottle) — render
  // no substitution section: the data layer returns undefined for both.
  const substitution = substitutionBySlug.get(ingredient.slug);
  if (
    ingredient.categories.length === 0 ||
    substitution === undefined ||
    (substitution.substitutes.length === 0 && substitution.relatedCategories.length === 0)
  ) {
    return undefined;
  }
  return substitution;
});

vi.mocked(getTaxonomySubstitutes).mockImplementation(
  async (ingredient) => taxonomyOptionsBySlug.get(ingredient.slug) ?? [],
);

vi.mocked(getIngredientRecipeCounts).mockImplementation(async () => {
  const counts = new Map<string, number>([
    ...spiritRecipeCounts,
    ...jamaicanRumRecipeCounts,
    ...bigShelfRecipeCounts,
    ...oneDropInRecipeCounts,
    ...duplicateEquivalentsRecipeCounts,
    ...mappedBottleRecipeCounts,
    ...smallShelfSubstitutes.map(
      (substitute, index) =>
        [substitute.slug, smallShelfSubstitutes.length - index] as const,
    ),
  ]);
  for (const { substitutes } of substitutionBySlug.values()) {
    for (const substitute of substitutes) {
      if (!counts.has(substitute.slug)) counts.set(substitute.slug, 0);
    }
  }
  return counts;
});

// The juice page's recipes: the catalog serves them to the client-rendered
// list. Two same-named recipes from different sources exercise the rows'
// source attribution, and each carries a different quantity of the juice.
const chapterBookSource = {
  type: 'book',
  name: 'Test Chapter Book',
  slug: 'test-chapter-book',
  link: 'https://example.com',
  description: 'Test chapter book description',
  recipeAmount: 1,
} as const;
const otherBookSource = { ...chapterBookSource, name: 'Other Test Book' };

const jungleBird = mockRecipe('Jungle bird', {
  source: chapterBookSource,
  ingredients: [
    {
      ...pages[TEST_JUICE.slug]!,
      type: TEST_JUICE.type,
      quantity: { amount: 2, unit: 'oz' },
    },
  ],
});
const otherJungleBird = mockRecipe('Jungle Bird', {
  source: otherBookSource,
  ingredients: [
    {
      ...pages[TEST_JUICE.slug]!,
      type: TEST_JUICE.type,
      quantity: { amount: 1.5, unit: 'oz' },
    },
  ],
});
const chartreuseSwizzle = mockRecipe('Chartreuse swizzle', {
  source: chapterBookSource,
  ingredients: [
    {
      ...pages[TEST_JUICE.slug]!,
      type: TEST_JUICE.type,
      quantity: { amount: 1, unit: 'oz' },
    },
  ],
});
const juiceRecipes = [jungleBird, otherJungleBird, chartreuseSwizzle];

// The spirit page's one recipe: its rows need no quantity, only the source.
const cloister = mockRecipe('Cloister', {
  source: {
    type: 'youtube-channel',
    name: 'Test Channel',
    slug: 'test-channel',
    links: ['https://example.com'],
    description: 'Test channel description',
    recipeAmount: 1,
  },
});
const spiritRecipes = [cloister];

vi.mocked(getRecipesForIngredient).mockImplementation(async (ingredient) => {
  if (ingredient.slug === TEST_JUICE.slug) return juiceRecipes;
  if (ingredient.slug === TEST_SPIRIT.slug) return spiritRecipes;
  return [];
});

/** The catalog as the ingredient pages read it: the test lists keyed by page. */
const testCatalog = buildCatalog([
  {
    key: `ingredient/${TEST_JUICE.type}/${TEST_JUICE.slug}`,
    recipes: juiceRecipes,
    pickQuantity: (recipe) =>
      recipe.ingredients.find((i) => i.slug === TEST_JUICE.slug)?.quantity,
  },
  {
    key: `ingredient/${TEST_SPIRIT.type}/${TEST_SPIRIT.slug}`,
    recipes: spiritRecipes,
    pickQuantity: (recipe) =>
      recipe.ingredients.find((i) => i.slug === TEST_SPIRIT.slug)?.quantity,
  },
]);

// Cache page JSX once for the entire file to avoid repeated async data loading
const pageJSXBySlug = new Map(
  (
    await Promise.all(
      Object.entries(pages).map(
        async ([slug, ingredient]) =>
          [
            slug,
            await IngredientPage({
              params: Promise.resolve({ type: ingredient.type, slug }),
            }),
          ] as const,
      ),
    )
  ).map(([slug, jsx]) => [slug, jsx] as const),
);

/** The page JSX of one of the file's ingredients. */
function getPage(slug: string) {
  const jsx = pageJSXBySlug.get(slug);
  if (jsx === undefined) throw new Error(`no page: ${slug}`);
  return jsx;
}

// happy-dom creates an animation's finished promise eagerly, where a
// browser only creates it when read: cancelling the drawer's settle
// animation at teardown rejects a promise nobody holds. Handle the
// rejection at cancel time so it never goes unhandled. The method can sit
// on any prototype in the chain, so walk to its owner.
{
  let owner: object | null = window.Animation?.prototype ?? null;
  while (owner && !Object.getOwnPropertyDescriptor(owner, 'cancel')) {
    owner = Object.getPrototypeOf(owner);
  }
  const animationCancel = owner && Object.getOwnPropertyDescriptor(owner, 'cancel');
  if (animationCancel) {
    Object.defineProperty(window.Animation.prototype, 'cancel', {
      configurable: true,
      value(this: Animation) {
        void handleRejection(this.finished);
        return animationCancel.value?.call(this);
      },
    });
  }
}

/** Attach the handler the canceller's own rejection has nobody to take. */
async function handleRejection(promise: Promise<unknown> | undefined) {
  try {
    await promise;
  } catch {
    // The cancellation rejects `finished`: swallowing it is the handler.
  }
}

// happy-dom lays nothing out, so the drawer's sheet measures zero height
// and both snap points merge into one. Give the drawer's viewport and sheet
// real vertical sizes for the duration of a test, so the snap points
// resolve the way a browser would: 0.5 and 1 of an 800px viewport.
function stubSheetLayout() {
  const originalClientHeight = Object.getOwnPropertyDescriptor(
    HTMLElement.prototype,
    'clientHeight',
  );
  const originalOffsetHeight = Object.getOwnPropertyDescriptor(
    HTMLElement.prototype,
    'offsetHeight',
  );
  const originalMatchMedia = window.matchMedia;

  // Reduced motion is the test environment's own setting: happy-dom's
  // clock cancels the settle animation mid-flight (the spring never comes
  // to rest), so the expanded marker lands only with motion off.
  window.matchMedia = (query: string) => {
    const mql = originalMatchMedia(query);
    if (query.includes('prefers-reduced-motion')) {
      Object.defineProperty(mql, 'matches', { value: true });
    }
    return mql;
  };

  const sized = (el: HTMLElement, slot: string) => el.getAttribute('data-slot') === slot;

  Object.defineProperty(HTMLElement.prototype, 'clientHeight', {
    configurable: true,
    get(this: HTMLElement) {
      return sized(this, 'drawer-viewport')
        ? 800
        : (originalClientHeight?.get?.call(this) ?? 0);
    },
  });
  Object.defineProperty(HTMLElement.prototype, 'offsetHeight', {
    configurable: true,
    get(this: HTMLElement) {
      return sized(this, 'drawer-content')
        ? 800
        : (originalOffsetHeight?.get?.call(this) ?? 0);
    },
  });

  return () => {
    window.matchMedia = originalMatchMedia;
    if (originalClientHeight) {
      Object.defineProperty(HTMLElement.prototype, 'clientHeight', originalClientHeight);
    }
    if (originalOffsetHeight) {
      Object.defineProperty(HTMLElement.prototype, 'offsetHeight', originalOffsetHeight);
    }
  };
}

/** The catalog handler the ingredient page's recipe list reads, for the
 * test at hand. */
function serveIngredientCatalog(): void {
  sharedJsonServer.use(serveJson('/data/catalog.json', testCatalog));
}

describe('IngredientPage', () => {
  describe('basic rendering', () => {
    it('renders SearchHeader showing ingredient name as title', async () => {
      serveIngredientCatalog();
      await setupApp(getPage(TEST_JUICE.slug));

      expect(
        screen.getByRole('heading', { level: 1, name: TEST_JUICE.name }),
      ).toBeInTheDocument();
      expect(screen.getByRole('searchbox')).toBeInTheDocument();
    });

    it('renders category chips under the title for spirits', async () => {
      serveIngredientCatalog();
      await setupApp(getPage(TEST_SPIRIT.slug));

      // The bottle's categories sit in the chips group right under the page
      // title. The exact name keeps this distinct from the substitution
      // lists' rows, whose accessible names also start with the category.
      const chipsGroup = screen.getByRole('group', { name: 'Categories' });
      expect(
        within(chipsGroup).getByRole('link', { name: spiritCategory.name }),
      ).toHaveAttribute('href', getCategoryUrl(spiritCategory));

      // The chips sit between the title and the substitution section.
      const title = screen.getByRole('heading', {
        level: 1,
        name: TEST_SPIRIT.name,
      });
      expect(
        title.compareDocumentPosition(chipsGroup) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
      expect(
        chipsGroup.compareDocumentPosition(
          screen.getByRole('button', {
            name: `See all ${spiritSubstitutes.length} substitutions`,
          }),
        ) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    });

    it('links the fix card to the ingredient file', async () => {
      serveIngredientCatalog();
      await setupApp(getPage(TEST_SPIRIT.slug));

      expect(screen.getByRole('link', { name: 'Fix it over here!' })).toHaveAttribute(
        'href',
        getIngredientEditUrl(TEST_SPIRIT),
      );
      expect(getIngredientEditUrl(TEST_SPIRIT)).toMatch(
        /packages\/data\/data\/ingredients\/spirit\/test-spirit\.json$/,
      );
    });

    it('renders no empty sections for a bottle with no description, preparation or refs', async () => {
      serveIngredientCatalog();
      const { container } = await setupApp(getPage(TEST_JUICE.slug));

      // Test Juice carries no description, no ingredients of its own, no
      // instructions and no refs: each section owns its empty state, so none
      // of them leaves an empty heading, card or list behind.
      expect(screen.queryByRole('list', { name: 'Ingredients' })).not.toBeInTheDocument();
      expect(
        screen.queryByRole('region', { name: 'Instructions' }),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByRole('heading', { name: 'Other videos' }),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByRole('heading', { name: 'Also documented at' }),
      ).not.toBeInTheDocument();
      expect(container.querySelectorAll('lite-youtube')).toHaveLength(0);
    });

    it('chips a bottle’s categories in one flat run, whatever taxonomy classifies them', async () => {
      serveIngredientCatalog();
      await setupApp(getPage(TEST_CLASSIFIED.slug));

      // One group, in the page's order: the classified shelf and the loose
      // category side by side, with no taxonomy chip and no group per
      // taxonomy.
      const chipsGroup = screen.getByRole('group', { name: 'Categories' });
      expect(
        within(chipsGroup)
          .getAllByRole('link')
          .map((link) => link.textContent),
      ).toEqual([classifiedShelf.name, classifiedLoose.name]);
      expect(
        within(chipsGroup).getByRole('link', { name: classifiedShelf.name }),
      ).toHaveAttribute('href', getCategoryUrl(classifiedShelf));
      expect(
        within(chipsGroup).getByRole('link', { name: classifiedLoose.name }),
      ).toHaveAttribute('href', getCategoryUrl(classifiedLoose));
      expect(
        within(chipsGroup).queryByRole('link', { name: classifiedTaxonomy.name }),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByRole('group', { name: /^Categories from/ }),
      ).not.toBeInTheDocument();
    });

    it('chips the categories of a bottle no taxonomy classifies', async () => {
      serveIngredientCatalog();
      await setupApp(getPage(TEST_SPIRIT.slug));

      expect(screen.getByRole('group', { name: 'Categories' })).toHaveTextContent(
        spiritCategory.name,
      );
    });

    describe('preferred taxonomy', () => {
      it("leads a bottle's chips with the reader's preferred taxonomy", async () => {
        localStorage.setItem('preferred-taxonomy', classifiedTaxonomy.slug);
        onTestFinished(() => {
          localStorage.clear();
        });
        serveIngredientCatalog();
        await setupApp(getPage(TEST_LOOSE_FIRST.slug));

        // The shelf is second in the bottle's file: the preference moves its
        // chip ahead of the loose category without touching the rest.
        const chipsGroup = screen.getByRole('group', { name: 'Categories' });
        expect(
          within(chipsGroup)
            .getAllByRole('link')
            .map((link) => link.textContent),
        ).toEqual([classifiedShelf.name, classifiedLoose.name]);
      });

      it('keeps the page order for a bottle in no preferred category', async () => {
        localStorage.setItem('preferred-taxonomy', 'test-other-taxonomy');
        onTestFinished(() => {
          localStorage.clear();
        });
        serveIngredientCatalog();
        await setupApp(getPage(TEST_LOOSE_FIRST.slug));

        const chipsGroup = screen.getByRole('group', { name: 'Categories' });
        expect(
          within(chipsGroup)
            .getAllByRole('link')
            .map((link) => link.textContent),
        ).toEqual([classifiedLoose.name, classifiedShelf.name]);
      });

      it('previews the equivalents of the reader’s preferred taxonomy first', async () => {
        localStorage.setItem('preferred-taxonomy', 'test-preferred-guide');
        onTestFinished(() => {
          localStorage.clear();
        });
        serveIngredientCatalog();
        await setupApp(getPage(TEST_TWO_GUIDES.slug));

        // The second mapping in the bottle's file fills the preview: its
        // header names it and its first three options are the rows.
        const section = screen.getByRole('group', {
          name: `Test preferred guide equivalents for ${TEST_TWO_GUIDES.name}`,
        });
        expect(
          within(section)
            .getAllByRole('link')
            .map((link) => link.getAttribute('href')),
        ).toEqual(
          twoGuidesPreferredOptions.slice(0, 3).map((mapped) => getCategoryUrl(mapped)),
        );

        // The sheet lists the preferred guide's equivalents first as well.
        const sheet = screen.getAllByRole('dialog', { hidden: true })[0]!;
        const preferred = within(sheet).getByRole('link', {
          name: twoGuidesPreferredOptions[0]!.name,
          hidden: true,
        });
        const other = within(sheet).getByRole('link', {
          name: twoGuidesFirstOptions[0]!.name,
          hidden: true,
        });
        expect(
          preferred.compareDocumentPosition(other) & Node.DOCUMENT_POSITION_FOLLOWING,
        ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
      });

      it('keeps the page order of the equivalents without a preference', async () => {
        localStorage.clear();
        serveIngredientCatalog();
        await setupApp(getPage(TEST_TWO_GUIDES.slug));

        expect(
          screen.getByRole('group', {
            name: `Test first guide equivalents for ${TEST_TWO_GUIDES.name}`,
          }),
        ).toBeInTheDocument();
      });
    });

    it("navigates in-app to a category from its description card's Learn more", async () => {
      serveIngredientCatalog();
      // The solitary bottle's category describes itself: the page shows its
      // description card.
      const { user } = await setupApp(getPage(TEST_SOLITARY.slug));

      // An in-app Link, not a plain anchor: a plain anchor skips the router
      // and the site's basePath.
      await user.click(
        screen.getByRole('link', {
          name: `Learn more about ${solitaryCategory.name}`,
        }),
      );
      expect(mockRouter.asPath).toBe(getCategoryUrl(solitaryCategory));
    });

    it('pages one description card per described category in a named carousel', async () => {
      serveIngredientCatalog();
      await setupApp(getPage(TEST_TWO_CATEGORIES.slug));

      const carousel = screen.getByRole('region', { name: 'Category descriptions' });
      expect(carousel).toHaveAttribute('aria-roledescription', 'carousel');

      const slides = within(carousel).getAllByRole('group');
      expect(slides).toHaveLength(2);
      expect(
        slides.map((slide) => within(slide).getByRole('heading').textContent),
      ).toEqual([firstDescribedCategory.name, secondDescribedCategory.name]);
      expect(
        within(carousel).getByRole('link', {
          name: `Learn more about ${secondDescribedCategory.name}`,
        }),
      ).toHaveAttribute('href', getCategoryUrl(secondDescribedCategory));

      // Named controls, and one indicator per card, the first selected.
      // happy-dom's flat layout measures a single page, so the paging itself
      // is probed on the built export instead of asserted here.
      const next = within(carousel).getByRole('button', { name: 'Next category' });
      expect(next).toHaveAttribute('type', 'button');
      expect(
        within(carousel).getByRole('button', { name: 'Previous category' }),
      ).toHaveAttribute('type', 'button');
      const indicators = within(carousel).getAllByRole('tab', { hidden: true });
      expect(indicators.map((indicator) => indicator.getAttribute('aria-label'))).toEqual(
        [firstDescribedCategory.name, secondDescribedCategory.name],
      );
      expect(indicators[0]).toHaveAttribute('aria-selected', 'true');
    });

    it('keeps a single described category as a plain card, no carousel', async () => {
      serveIngredientCatalog();
      await setupApp(getPage(TEST_SOLITARY.slug));

      expect(
        screen.queryByRole('region', { name: 'Category descriptions' }),
      ).not.toBeInTheDocument();
      expect(screen.getByText(solitaryCategory.description!)).toBeInTheDocument();
    });

    it('links the calculators a juice page applies to', async () => {
      serveIngredientCatalog();
      await setupApp(getPage(TEST_JUICE.slug));

      const calculators = screen.getByRole('list', { name: 'Calculators' });
      expect(
        within(calculators).getByRole('link', { name: 'Acid adjusting' }),
      ).toHaveAttribute('href', '/calculators/acid-adjusting');
      expect(
        within(calculators).getByRole('link', { name: 'Juice clarification' }),
      ).toHaveAttribute('href', '/calculators/juice-clarification');
    });

    it('links no calculator from a bottle page', async () => {
      serveIngredientCatalog();
      await setupApp(getPage(TEST_SPIRIT.slug));

      expect(screen.queryByRole('list', { name: 'Calculators' })).not.toBeInTheDocument();
    });

    it('does not render acid adjusting without acid-adjustment context', async () => {
      serveIngredientCatalog();
      await setupApp(getPage(TEST_JUICE.slug));

      expect(
        screen.queryByRole('heading', { name: 'Acid Adjusting' }),
      ).not.toBeInTheDocument();
    });

    it('renders acid adjusting for acid-adjusted juice with acidity', async () => {
      serveIngredientCatalog();
      mockRouter.setCurrentUrl('?technique=acid-adjustment');
      await setupApp(getPage(TEST_JUICE.slug));

      expect(screen.getByRole('heading', { name: 'Acid Adjusting' })).toBeInTheDocument();
      expect(screen.getByRole('spinbutton', { name: 'Juice amount' })).toHaveValue(1);
    });

    it('renders applicable calculators in alphabetical order', async () => {
      serveIngredientCatalog();
      mockRouter.setCurrentUrl('?technique=clarification&technique=acid-adjustment');
      await setupApp(getPage(TEST_JUICE.slug));

      const acidAdjusting = screen.getByRole('heading', { name: 'Acid Adjusting' });
      const juiceClarification = screen.getByRole('heading', {
        name: 'Juice Clarification',
      });
      expect(
        acidAdjusting.compareDocumentPosition(juiceClarification) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
      expect(screen.getByRole('spinbutton', { name: 'Raw juice weight' })).toHaveValue(
        250,
      );
    });

    it.each(['clarification:agar', 'clarification:agar-agar'])(
      'renders clarification for %s context',
      async (technique) => {
        mockRouter.setCurrentUrl(`?technique=${technique}`);
        await setupApp(getPage(TEST_JUICE.slug));

        expect(
          screen.getByRole('heading', { name: 'Juice Clarification' }),
        ).toBeInTheDocument();
      },
    );

    it('prefills clarification from a recipe quantity above the contextual minimum', async () => {
      serveIngredientCatalog();
      mockRouter.setCurrentUrl('?technique=clarification&amount=500&unit=gram');
      await setupApp(getPage(TEST_JUICE.slug));

      expect(screen.getByRole('spinbutton', { name: 'Raw juice weight' })).toHaveValue(
        500,
      );
    });

    it.each(['clarification:milk', 'clarification:bentonite'])(
      'does not render clarification for %s context',
      async (technique) => {
        mockRouter.setCurrentUrl(`?technique=${technique}`);
        await setupApp(getPage(TEST_JUICE.slug));

        expect(
          screen.queryByRole('heading', { name: 'Juice Clarification' }),
        ).not.toBeInTheDocument();
      },
    );

    it('does not render clarification for non-juice ingredients', async () => {
      serveIngredientCatalog();
      mockRouter.setCurrentUrl('?technique=clarification');
      await setupApp(getPage(TEST_SPIRIT.slug));

      expect(
        screen.queryByRole('heading', { name: 'Juice Clarification' }),
      ).not.toBeInTheDocument();
    });

    it('prefills and resets acid adjustment from the juice amount URL', async () => {
      serveIngredientCatalog();
      mockRouter.setCurrentUrl('?technique=acid-adjustment&juiceAmount=0.5');
      const { user } = await setupApp(getPage(TEST_JUICE.slug));

      const juiceAmount = screen.getByRole('spinbutton', { name: 'Juice amount' });
      expect(juiceAmount).toHaveValue(0.5);

      await user.clear(juiceAmount);
      await user.type(juiceAmount, '2');
      await user.click(
        screen.getByRole('button', { name: 'Reset juice adjustment to defaults' }),
      );

      expect(juiceAmount).toHaveValue(0.5);
      expect(
        screen.queryByRole('heading', { name: 'Make the solution' }),
      ).not.toBeInTheDocument();
      const calculatorActions = screen.getByRole('group', {
        name: 'Solution adjustment actions',
      });
      expect(
        within(calculatorActions).getByRole('link', { name: 'Full calculator' }),
      ).toHaveAttribute('href', '/calculators/acid-adjusting?juiceAmount=0.5');
      expect(
        within(calculatorActions).getByRole('button', {
          name: 'Reset juice adjustment to defaults',
        }),
      ).toBeInTheDocument();
    });
  });

  describe('substitution lists', () => {
    /** Opens the jamaican-rum fixture's substitution drawer and returns its
     * bottle groups, closest swap first. */
    async function openSubstitutionGroups() {
      const { user } = await setupApp(getPage(TEST_JAMAICAN_RUM.slug));
      await user.click(
        screen.getByRole('button', {
          name: `See all ${jamaicanRumTotal} substitutions`,
        }),
      );

      const sheet = screen.getByRole('dialog', { name: 'Substitutions' });

      return {
        sheet,
        substitutionGroup: within(sheet).getByRole('group', {
          name: 'Drop-in substitutes',
        }),
        equivalentsGroup: within(sheet).getByRole('group', {
          name: 'Test Minimalist Tiki equivalents',
        }),
      };
    }

    it("lists every bottle sharing any of the ingredient's categories", async () => {
      serveIngredientCatalog();
      const { user } = await setupApp(getPage(TEST_JAMAICAN_RUM.slug));
      await user.click(
        screen.getByRole('button', { name: `See all ${jamaicanRumTotal} substitutions` }),
      );

      // The drawer holds every other bottle of both declared categories —
      // the shelf's members and the broader category's alike. Each row's
      // accessible name carries its recipe count next to the bottle name.
      const substitutionGroup = screen.getByRole('group', {
        name: 'Drop-in substitutes',
      });

      for (const substitute of jamaicanRumSubstitutes) {
        const count = jamaicanRumRecipeCounts.get(substitute.slug) ?? 0;
        const link = within(substitutionGroup).getByRole('link', {
          name: `${substitute.name} ${count}`,
        });
        expect(link).toHaveAttribute('href', getIngredientUrl(substitute));
      }

      // A bottle sharing no category with it stays out entirely.
      expect(substitutionGroup).not.toHaveTextContent(spiritSubstitutes[0]!.name);
    });

    it('orders the primary list by recipe count and shows the count', async () => {
      serveIngredientCatalog();
      const { user } = await setupApp(getPage(TEST_JAMAICAN_RUM.slug));
      await user.click(
        screen.getByRole('button', { name: `See all ${jamaicanRumTotal} substitutions` }),
      );

      const substitutionGroup = screen.getByRole('group', {
        name: 'Drop-in substitutes',
      });

      // The list must order by the fixture's counts, most-used first, with
      // ties broken alphabetically — the same comparator the data layer
      // sorts by, applied here to derive the expectation.
      const expectedSlugs = jamaicanRumSubstitutes
        .toSorted(byFixtureCount(jamaicanRumRecipeCounts))
        .map(({ slug }) => slug);

      const hrefs = within(substitutionGroup)
        .getAllByRole('link')
        .map((link) => link.getAttribute('href'));
      expect(hrefs).toEqual(expectedSlugs.map((slug) => `/ingredient/spirit/${slug}`));

      // Every bottle row carries its recipe count next to the name.
      for (const count of jamaicanRumRecipeCounts.values()) {
        expect(substitutionGroup).toHaveTextContent(String(count));
      }
    });

    it('lists related categories, not bottles, in the secondary list', async () => {
      serveIngredientCatalog();
      const { user } = await setupApp(getPage(TEST_JAMAICAN_RUM.slug));
      await user.click(
        screen.getByRole('button', { name: `See all ${jamaicanRumTotal} substitutions` }),
      );

      const relatedGroup = screen.getByRole('group', {
        name: 'Nearby styles',
      });

      // The tree's neighboring categories — the shelf's parent and its
      // sibling — each linking to its category page.
      for (const related of jamaicanRumRelatedCategories) {
        expect(
          within(relatedGroup).getByRole('link', { name: related.name }),
        ).toHaveAttribute('href', getCategoryUrl(related));
      }

      // No bottle names in the category list.
      expect(relatedGroup).not.toHaveTextContent(jamaicanRumSubstitutes[0]!.name);
      // The bottle's own categories are linked elsewhere already.
      for (const own of [shelfCategory, broadRumCategory]) {
        expect(
          within(relatedGroup).queryByRole('link', { name: own.name }),
        ).not.toBeInTheDocument();
      }
    });

    it('orders the substitution content closest swap first: drop-ins, equivalents, then the nearby styles below', async () => {
      serveIngredientCatalog();
      // Closest swap first: the same-style bottles lead the drawer, the other
      // taxonomy's equivalents follow, and the nearby styles sit on the page
      // itself, below the see-all trigger.
      const { user } = await setupApp(getPage(TEST_JAMAICAN_RUM.slug));
      const relatedGroup = screen.getByRole('group', { name: 'Nearby styles' });
      const trigger = screen.getByRole('button', {
        name: `See all ${jamaicanRumTotal} substitutions`,
      });
      expect(
        trigger.compareDocumentPosition(relatedGroup) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);

      await user.click(trigger);
      const sheet = screen.getByRole('dialog', { name: 'Substitutions' });
      const substitutionGroup = within(sheet).getByRole('group', {
        name: 'Drop-in substitutes',
      });
      const equivalentsGroup = within(sheet).getByRole('group', {
        name: 'Test Minimalist Tiki equivalents',
      });

      expect(
        substitutionGroup.compareDocumentPosition(equivalentsGroup) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
      expect(sheet).not.toContainElement(relatedGroup);
    });

    it('captions each group with a quiet helper line', async () => {
      serveIngredientCatalog();
      // The caption sits under its group's header as a quiet helper line, and
      // never becomes part of the group's accessible name.
      const { substitutionGroup, equivalentsGroup } = await openSubstitutionGroups();

      expect(substitutionGroup).toHaveTextContent('Drop-in substitutes · same style');
      expect(equivalentsGroup).toHaveTextContent(
        'Test Minimalist Tiki equivalents · same spirit',
      );
      expect(screen.getByRole('group', { name: 'Nearby styles' })).toHaveTextContent(
        'Nearby styles · shifts the drink',
      );
    });

    it('keeps the nearby styles on the page, outside the substitution drawer', async () => {
      serveIngredientCatalog();
      // The related categories are category links, not bottles: they
      // render on the page itself, never behind the see-all trigger.
      const { user } = await setupApp(getPage(TEST_JAMAICAN_RUM.slug));

      const relatedGroup = screen.getByRole('group', { name: 'Nearby styles' });
      for (const related of jamaicanRumRelatedCategories) {
        expect(
          within(relatedGroup).getByRole('link', { name: related.name }),
        ).toHaveAttribute('href', getCategoryUrl(related));
      }

      await user.click(
        screen.getByRole('button', { name: `See all ${jamaicanRumTotal} substitutions` }),
      );
      const sheet = screen.getByRole('dialog', { name: 'Substitutions' });

      // The sheet holds no copy of the nearby styles: the page's group is
      // the only one.
      expect(
        within(sheet).queryByRole('group', { name: 'Nearby styles' }),
      ).not.toBeInTheDocument();
      expect(screen.getAllByRole('group', { name: 'Nearby styles' })).toHaveLength(1);
    });

    it('drops the equivalents the drop-in list already holds', async () => {
      serveIngredientCatalog();
      await setupApp(getPage(TEST_DUPLICATE_EQUIVALENTS.slug));

      // The other guide's list carries a bottle the drop-in group lists first
      // and a bottle it does not: only the new one is an equivalent —
      // another guide's name for a bottle the page already shows earns no
      // second row.
      const equivalentsGroup = screen.getByRole('group', {
        name: 'Test other guide equivalents',
      });
      expect(equivalentsGroup).toHaveTextContent(freshEquivalentBottle.name);
      expect(equivalentsGroup).not.toHaveTextContent(
        duplicateEquivalentsSubstitutes[0]!.name,
      );

      // The repeated bottle still renders — once, in the drop-in group.
      expect(screen.getAllByText(duplicateEquivalentsSubstitutes[0]!.name)).toHaveLength(
        1,
      );
    });

    it("lists the taxonomy mapping's categories as equivalents", async () => {
      serveIngredientCatalog();
      const { user } = await setupApp(getPage(TEST_JAMAICAN_RUM.slug));
      await user.click(
        screen.getByRole('button', { name: `See all ${jamaicanRumTotal} substitutions` }),
      );

      // The other taxonomy's styles, each linking to its category page with
      // no count: a mapped node holding bottles lists them instead.
      const optionsGroup = screen.getByRole('group', {
        name: 'Test Minimalist Tiki equivalents',
      });
      for (const mappedStyle of [mappedStyleOne, mappedStyleTwo]) {
        expect(
          within(optionsGroup).getByRole('link', { name: mappedStyle.name }),
        ).toHaveAttribute('href', getCategoryUrl(mappedStyle));
      }
    });

    it('lists the bottles of a mapped node when it holds some', async () => {
      serveIngredientCatalog();
      await setupApp(getPage(TEST_MAPPED_BOTTLE.slug));
      const [mappedBottle] = mappedBottleOptions;

      // One option: the lists fit on the page, no drawer. The mapped node
      // holds a bottle: the option is that bottle, with its recipe count,
      // linking to its own page.
      const optionsGroup = screen.getByRole('group', {
        name: 'Test Minimalist Tiki equivalents',
      });
      expect(
        within(optionsGroup).getByRole('link', {
          name: `${mappedBottle!.name} ${mappedBottleRecipeCounts.get(mappedBottle!.slug)}`,
        }),
      ).toHaveAttribute('href', getIngredientUrl(mappedBottle!));
    });

    it("previews the mapping's options when the bottle has no drop-in", async () => {
      serveIngredientCatalog();
      // No sibling bottle and no related category: the mapping's options are
      // the first group, so they fill the preview under their own label, and
      // the see-all row counts them too.
      await setupApp(getPage(TEST_TAXONOMY_ONLY.slug));

      const section = screen.getByRole('group', {
        name: `Test Minimalist Tiki equivalents for ${TEST_TAXONOMY_ONLY.name}`,
      });
      const previewLinks = within(section).getAllByRole('link');
      expect(previewLinks).toHaveLength(3);
      expect(previewLinks.map((link) => link.getAttribute('href'))).toEqual(
        taxonomyOnlyOptions.slice(0, 3).map((mapped) => getCategoryUrl(mapped)),
      );
      expect(
        within(section).getByRole('button', {
          name: `See all ${taxonomyOnlyOptions.length} substitutions`,
        }),
      ).toBeInTheDocument();

      // No drop-in bottle: the sheet describes the equivalents it holds,
      // without claiming drop-ins the bottle does not have.
      const sheet = screen.getAllByRole('dialog', { hidden: true })[0]!;
      expect(sheet).toHaveTextContent(
        `Equivalents from other guides for ${TEST_TAXONOMY_ONLY.name}.`,
      );
    });

    it('keeps a lone drop-in and its nearby styles inline, no drawer', async () => {
      serveIngredientCatalog();
      await setupApp(getPage(TEST_ONE_DROP_IN.slug));

      // One drop-in bottle and six nearby styles: the nearby styles are no
      // part of the count that decides the drawer, so every group renders on
      // the page itself.
      const substitutionGroup = screen.getByRole('group', {
        name: 'Drop-in substitutes',
      });
      expect(substitutionGroup).toHaveTextContent(oneDropInSubstitutes[0]!.name);

      const relatedGroup = screen.getByRole('group', { name: 'Nearby styles' });
      for (const related of oneDropInRelatedCategories) {
        expect(
          within(relatedGroup).getByRole('link', { name: related.name }),
        ).toHaveAttribute('href', getCategoryUrl(related));
      }

      expect(
        screen.queryByRole('button', { name: /See all \d+ substitutions/ }),
      ).not.toBeInTheDocument();
    });

    it('lists every bottle of a large category, uncapped', async () => {
      serveIngredientCatalog();
      const { user } = await setupApp(getPage(TEST_BIG_SHELF_BOTTLE.slug));
      await user.click(
        screen.getByRole('button', {
          name: `See all ${bigShelfSubstitutes.length} substitutions`,
        }),
      );

      // The drawer scrolls, so the list shows every member of the fixture —
      // no cap, no see-all link inside it.
      const substitutionGroup = screen.getByRole('group', {
        name: 'Drop-in substitutes',
      });

      const links = within(substitutionGroup).getAllByRole('link');
      expect(links).toHaveLength(bigShelfSubstitutes.length);

      // Popularity ordering: the most-used bottle of the fixture leads.
      const [mostUsed] = bigShelfSubstitutes.toSorted(
        byFixtureCount(bigShelfRecipeCounts),
      );
      expect(links[0]).toHaveTextContent(mostUsed!.name);

      // The see-all link is gone: the full list lives in the drawer.
      expect(
        within(substitutionGroup).queryByRole('link', { name: /see all/i }),
      ).not.toBeInTheDocument();
    });

    it('drops flavor siblings of a non-substituting family from the options', async () => {
      serveIngredientCatalog();
      // The flavored bottle sits under a non-substituting family: the other
      // flavors can't stand in for it, so only the family root remains —
      // one row, rendered inline, no drawer over it.
      await setupApp(getPage(TEST_FLAVORED.slug));

      const relatedGroup = screen.getByRole('group', {
        name: 'Nearby styles',
      });

      expect(
        within(relatedGroup).getByRole('link', { name: flavoredFamily.name }),
      ).toHaveAttribute('href', getCategoryUrl(flavoredFamily));
      expect(relatedGroup).not.toHaveTextContent(otherFlavoredShelf.name);

      // The lone row needs no sheet: no see-all trigger renders.
      expect(
        screen.queryByRole('button', { name: /See all \d+ substitutions/ }),
      ).not.toBeInTheDocument();
    });

    it('renders no substitution section for an ingredient without categories', async () => {
      serveIngredientCatalog();
      await setupApp(getPage(TEST_JUICE.slug));

      expect(
        screen.queryByRole('group', { name: 'Drop-in substitutes' }),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByRole('group', { name: 'Nearby styles' }),
      ).not.toBeInTheDocument();
    });

    it('renders no substitution section for a solitary bottle of a parentless category', async () => {
      serveIngredientCatalog();
      // The solitary bottle's parentless category has no other members and
      // sits nowhere in the tree: no sibling bottles and no related
      // categories either — no substitution content, hence no drawer at
      // all, rather than a trigger opening an empty sheet.
      await setupApp(getPage(TEST_SOLITARY.slug));

      expect(
        screen.queryByRole('button', { name: 'Substitutions' }),
      ).not.toBeInTheDocument();
    });

    it('lists the other small-shelf bottles inline, no drawer', async () => {
      serveIngredientCatalog();
      await setupApp(getPage(TEST_SMALL_SHELF_BOTTLE.slug));

      const substitutionGroup = screen.getByRole('group', {
        name: 'Drop-in substitutes',
      });

      for (const substitute of smallShelfSubstitutes) {
        expect(substitutionGroup).toHaveTextContent(substitute.name);
      }

      // A few rows are no ceremony: nothing opens a sheet.
      expect(
        screen.queryByRole('button', { name: /See all \d+ substitutions/ }),
      ).not.toBeInTheDocument();
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });

  describe('recipe list', () => {
    it('renders recipes using the ingredient with header', async () => {
      serveIngredientCatalog();
      await setupApp(getPage(TEST_JUICE.slug));

      // setupApp flushes the catalog load: the rows and header are already there.
      expect(
        screen.getByRole('group', { name: `Recipes using ${TEST_JUICE.name}` }),
      ).toBeInTheDocument();
      expect(
        screen.getByRole('link', { name: new RegExp(chartreuseSwizzle.name, 'i') }),
      ).toBeInTheDocument();
    });
  });

  describe('recipe list quantity display', () => {
    it('displays ingredient quantity for each recipe', async () => {
      serveIngredientCatalog();
      await setupApp(getPage(TEST_JUICE.slug));

      const allListItems = screen.getAllByRole('listitem');

      const jungleBirdRow = allListItems.find(
        (item) =>
          item.textContent?.includes(jungleBird.name) &&
          item.textContent?.includes(chapterBookSource.name),
      );
      expect(jungleBirdRow).toHaveTextContent('2 oz');

      const chartreuseRow = allListItems.find((item) =>
        item.textContent?.includes(chartreuseSwizzle.name),
      );
      expect(chartreuseRow).toHaveTextContent('1 oz');
      expect(chartreuseRow).toHaveTextContent(chapterBookSource.name);
    });

    it('displays quantity with sources for duplicate recipe names', async () => {
      serveIngredientCatalog();
      await setupApp(getPage(TEST_JUICE.slug));

      const allListItems = screen.getAllByRole('listitem');

      // Two recipes share a name: each row names its own source and its own
      // quantity of the juice (2 oz, and 1 ½ oz rendered as a fraction).
      const firstJungleBird = allListItems.find(
        (item) =>
          item.textContent?.includes(jungleBird.name) &&
          item.textContent?.includes(chapterBookSource.name),
      );
      expect(firstJungleBird).toHaveTextContent('2 oz');

      const otherJungleBirdRow = allListItems.find(
        (item) =>
          item.textContent?.includes(otherJungleBird.name) &&
          item.textContent?.includes(otherBookSource.name),
      );
      expect(otherJungleBirdRow).toHaveTextContent('1 ½ oz');
    });
  });

  describe('search functionality', () => {
    it('search filters recipes within ingredient', async () => {
      serveIngredientCatalog();
      const { user } = await setupApp(getPage(TEST_JUICE.slug));

      const input = screen.getByRole('searchbox');
      await user.type(input, 'chartreuse swizzle');

      const resultList = screen.getByRole('list');
      expect(resultList).toHaveTextContent(chartreuseSwizzle.name);
      expect(resultList).not.toHaveTextContent(jungleBird.name);
    });

    it('URL updates with search param', async () => {
      serveIngredientCatalog();
      const onUrlUpdate = vi.fn();
      const { user } = await setupApp(getPage(TEST_JUICE.slug), {
        nuqsOptions: { onUrlUpdate },
      });

      const input = screen.getByRole('searchbox');
      await user.type(input, 'jungle');

      expect(onUrlUpdate).toHaveBeenLastCalledWith(
        expect.objectContaining({ queryString: '?search=jungle' }),
      );
    });

    it('shows SearchAllLink in no results state', async () => {
      serveIngredientCatalog();
      const { user } = await setupApp(getPage(TEST_JUICE.slug));

      await searchNoMatches(user);

      expect(
        screen.getByRole('heading', { name: 'No results found' }),
      ).toBeInTheDocument();
      expect(
        screen.getByRole('link', { name: /search all recipes/i }),
      ).toBeInTheDocument();
    });

    it('hides non-recipe content when searching', async () => {
      serveIngredientCatalog();
      const { user } = await setupApp(getPage(TEST_SPIRIT.slug));

      // Category chips and the substitution preview are visible initially
      expect(screen.getByRole('group', { name: 'Categories' })).toBeInTheDocument();
      expect(
        screen.getByRole('button', {
          name: `See all ${spiritSubstitutes.length} substitutions`,
        }),
      ).toBeInTheDocument();

      const input = screen.getByRole('searchbox');
      await user.type(input, cloister.name);

      // Non-recipe content should be hidden when searching
      expect(screen.queryByRole('group', { name: 'Categories' })).not.toBeInTheDocument();
      expect(
        screen.queryByRole('button', { name: /See all \d+ substitutions/ }),
      ).not.toBeInTheDocument();
    });

    it('hides contextual calculators when searching', async () => {
      serveIngredientCatalog();
      mockRouter.setCurrentUrl('?search=chartreuse&technique=clarification');
      await setupApp(getPage(TEST_JUICE.slug));

      expect(
        screen.queryByRole('heading', { name: 'Acid Adjusting' }),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByRole('heading', { name: 'Juice Clarification' }),
      ).not.toBeInTheDocument();
    });

    it('loads with search term from URL', async () => {
      serveIngredientCatalog();
      mockRouter.setCurrentUrl('?search=chartreuse');
      await setupApp(getPage(TEST_JUICE.slug));

      const input = screen.getByRole('searchbox');
      expect(input).toHaveValue('chartreuse');

      // With a search active, setupApp still flushes the catalog load.
      const resultList = screen.getByRole('list');
      expect(resultList).toHaveTextContent(chartreuseSwizzle.name);
    });

    it('clearing search restores full page content', async () => {
      serveIngredientCatalog();
      mockRouter.setCurrentUrl(`?search=${cloister.name}`);
      const { user } = await setupApp(getPage(TEST_SPIRIT.slug));

      // Initially filtered and content hidden
      expect(screen.queryByRole('group', { name: 'Categories' })).not.toBeInTheDocument();
      expect(
        screen.queryByRole('button', { name: /See all \d+ substitutions/ }),
      ).not.toBeInTheDocument();

      // Clear the search
      const clearButton = screen.getByRole('button', { name: /clear/i });
      await user.click(clearButton);

      // Content should be restored
      expect(screen.getByRole('group', { name: 'Categories' })).toBeInTheDocument();
      expect(
        screen.getByRole('button', {
          name: `See all ${spiritSubstitutes.length} substitutions`,
        }),
      ).toBeInTheDocument();
      expect(
        screen.getByRole('group', { name: `Recipes using ${TEST_SPIRIT.name}` }),
      ).toBeInTheDocument();
    });
  });

  describe('substitution drawer', () => {
    it('offers the see-all row under the category chips', async () => {
      serveIngredientCatalog();
      await setupApp(getPage(TEST_SPIRIT.slug));

      const trigger = screen.getByRole('button', {
        name: `See all ${spiritSubstitutes.length} substitutions`,
      });
      const chipsGroup = screen.getByRole('group', { name: 'Categories' });
      expect(
        chipsGroup.compareDocumentPosition(trigger) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    });

    it('renders no trigger for an ingredient without substitutions', async () => {
      serveIngredientCatalog();
      await setupApp(getPage(TEST_JUICE.slug));

      expect(
        screen.queryByRole('button', { name: 'Substitutions' }),
      ).not.toBeInTheDocument();
    });

    it('previews the three most-used substitutes with their counts', async () => {
      serveIngredientCatalog();
      await setupApp(getPage(TEST_SPIRIT.slug));

      const previewGroup = screen.getByRole('group', {
        name: `Drop-in substitutes for ${TEST_SPIRIT.name}`,
      });

      // The preview: the three most-used bottles of the fixture as real
      // rows — the same ordering the drawer's full list shows.
      const expectedPreview = spiritSubstitutes
        .toSorted(byFixtureCount(spiritRecipeCounts))
        .slice(0, 3);

      const hrefs = within(previewGroup)
        .getAllByRole('link')
        .map((link) => link.getAttribute('href'));

      expect(hrefs).toHaveLength(expectedPreview.length);
      expect(hrefs).toEqual(
        expectedPreview.map(({ slug }) => `/ingredient/spirit/${slug}`),
      );

      // Every preview row carries its recipe count next to the name.
      for (const substitute of expectedPreview) {
        const count = spiritRecipeCounts.get(substitute.slug) ?? 0;
        expect(previewGroup).toHaveTextContent(String(count));
      }

      // The bottles off the preview stay in the drawer, off the page.
      const previewedSlugs = new Set(expectedPreview.map(({ slug }) => slug));
      for (const notPreviewed of spiritSubstitutes.filter(
        ({ slug }) => !previewedSlugs.has(slug),
      )) {
        expect(previewGroup).not.toHaveTextContent(notPreviewed.name);
      }
    });

    it('keeps every substitution link in the closed sheet (SEO)', async () => {
      serveIngredientCatalog();
      await setupApp(getPage(TEST_BIG_SHELF_BOTTLE.slug));

      // keepMounted: the sheet renders while closed, so the static export
      // ships every substitution link of the fixture, not only the preview.
      // The closed sheet is hidden, so its accessible name doesn't
      // compute — query by role.
      const sheet = screen.getAllByRole('dialog', { hidden: true })[0]!;
      expect(sheet).toHaveTextContent('Substitutions');
      expect(within(sheet).getAllByRole('link', { hidden: true })).toHaveLength(
        bigShelfSubstitutes.length,
      );
    });

    it('opens the substitution lists in the sheet, reusing the page lists', async () => {
      serveIngredientCatalog();
      const { user } = await setupApp(getPage(TEST_JAMAICAN_RUM.slug));

      await user.click(
        screen.getByRole('button', { name: `See all ${jamaicanRumTotal} substitutions` }),
      );

      const sheet = screen.getByRole('dialog', { name: 'Substitutions' });
      const sheetList = within(sheet).getByRole('group', {
        name: 'Drop-in substitutes',
      });
      expect(sheetList).toHaveTextContent(jamaicanRumSubstitutes[0]!.name);

      // The nearby styles are no part of the sheet: they stay on the page.
      expect(
        within(sheet).queryByRole('group', { name: 'Nearby styles' }),
      ).not.toBeInTheDocument();

      // The sheet describes what it substitutes, closest swap first.
      expect(sheet).toHaveTextContent(
        `Closest drop-ins first, then the other guides' equivalents for ${TEST_JAMAICAN_RUM.name}.`,
      );

      // The sheet holds the only substitution copy: with it open, no second
      // list renders in the page behind.
      const allGroups = screen.getAllByRole('group', {
        name: 'Drop-in substitutes',
      });
      expect(allGroups).toHaveLength(1);
      expect(sheet.contains(allGroups[0]!)).toBe(true);
    });

    it('is modal: traps focus in the sheet while open', async () => {
      serveIngredientCatalog();
      const { user } = await setupApp(getPage(TEST_JAMAICAN_RUM.slug));

      await user.click(
        screen.getByRole('button', { name: `See all ${jamaicanRumTotal} substitutions` }),
      );

      const sheet = screen.getByRole('dialog', { name: 'Substitutions' });
      expect(sheet).toHaveAttribute('aria-modal', 'true');

      // The sheet opens with focus on its content (initialFocus="content"),
      // never on the page behind it.
      expect(sheet).toHaveFocus();

      // Tab cycles inside the sheet only: the page's searchbox and links
      // stay out of reach while the modal is open. Tabbing past every
      // focusable in the sheet plus one proves the wrap.
      const focusables =
        within(sheet).getAllByRole('link').length +
        within(sheet).getAllByRole('button').length;
      for (let tab = 0; tab < focusables + 1; tab++) await user.tab();
      expect(sheet.contains(document.activeElement)).toBe(true);
    });

    it('closes on Escape and returns focus to the trigger', async () => {
      serveIngredientCatalog();
      const { user } = await setupApp(getPage(TEST_JAMAICAN_RUM.slug));

      const trigger = screen.getByRole('button', {
        name: `See all ${jamaicanRumTotal} substitutions`,
      });
      await user.click(trigger);
      expect(screen.getByRole('dialog', { name: 'Substitutions' })).toBeInTheDocument();

      await user.keyboard('{Escape}');

      expect(
        screen.queryByRole('dialog', { name: 'Substitutions' }),
      ).not.toBeInTheDocument();
      expect(trigger).toHaveFocus();
    });

    it('closes from the sheet close button', async () => {
      serveIngredientCatalog();
      const { user } = await setupApp(getPage(TEST_JAMAICAN_RUM.slug));

      await user.click(
        screen.getByRole('button', { name: `See all ${jamaicanRumTotal} substitutions` }),
      );
      await user.click(screen.getByRole('button', { name: 'Close substitutions' }));

      expect(
        screen.queryByRole('dialog', { name: 'Substitutions' }),
      ).not.toBeInTheDocument();
    });

    it('opens at the half-screen snap point with a handle to resize it', async () => {
      serveIngredientCatalog();
      const restoreLayout = stubSheetLayout();
      try {
        const { user } = await setupApp(getPage(TEST_JAMAICAN_RUM.slug));

        await user.click(
          screen.getByRole('button', {
            name: `See all ${jamaicanRumTotal} substitutions`,
          }),
        );

        // The handle is the sheet's resize control: a named button the
        // keyboard can reach, not a decorative grip.
        const sheet = screen.getByRole('dialog', { name: 'Substitutions' });
        expect(
          within(sheet).getByRole('button', { name: 'Resize sheet' }),
        ).toBeInTheDocument();
        expect(sheet).toHaveAttribute('data-snap-point', '0.5');
      } finally {
        restoreLayout();
      }
    });

    it('the handle steps the sheet to its full snap point from the keyboard', async () => {
      serveIngredientCatalog();
      const restoreLayout = stubSheetLayout();
      try {
        const { user } = await setupApp(getPage(TEST_JAMAICAN_RUM.slug));

        await user.click(
          screen.getByRole('button', {
            name: `See all ${jamaicanRumTotal} substitutions`,
          }),
        );

        // The sheet holds focus on open; the resize handle is the first
        // control Tab reaches inside it. A press steps to the next snap
        // point — jsdom has no pointer coordinates, so the handle's
        // keyboard path is the one under test here.
        await user.tab();
        expect(screen.getByRole('button', { name: 'Resize sheet' })).toHaveFocus();
        await user.keyboard('{Enter}');

        const sheet = screen.getByRole('dialog', { name: 'Substitutions' });
        // The sheet commits the point it is moving to at once; the
        // expanded marker lands when the settle animation rests, which
        // happy-dom's clock drives at its own pace.
        await waitFor(() => expect(sheet).toHaveAttribute('data-snap-point', '1'));
        await waitFor(() => expect(sheet).toHaveAttribute('data-expanded'), {
          timeout: 1500,
        });
      } finally {
        restoreLayout();
      }
    });

    it('sizes the sheet to clear the safe area at its bottom', async () => {
      serveIngredientCatalog();
      const { user } = await setupApp(getPage(TEST_JAMAICAN_RUM.slug));

      await user.click(
        screen.getByRole('button', { name: `See all ${jamaicanRumTotal} substitutions` }),
      );

      // The full snap point must clear the home indicator: the list's
      // floor rides on the sheet's bottom padding, which has to grow
      // with the safe-area inset or the last row rests under it with no
      // way to scroll past (a fixed padding is what the bug shipped).
      const sheet = screen.getByRole('dialog', { name: 'Substitutions' });
      expect(sheet.className).toContain('pb-[calc(var(--safe-area-bottom)');
    });

    it('shows the preview list in every mode, styled like the category pages', async () => {
      serveIngredientCatalog();
      await setupApp(getPage(TEST_JAMAICAN_RUM.slug));

      // No breakpoint classes on the section's rows or wrapper: the
      // preview list is the substitution UI on mobile and desktop alike.
      const seeAllRow = screen.getByRole('button', {
        name: `See all ${jamaicanRumTotal} substitutions`,
      });
      const section = seeAllRow.closest('[role="group"]');
      expect(section?.className).not.toMatch(/hidden|min-\[|max-\[/);

      // The see-all row is the quiet glass footer the category pages'
      // member preview uses — muted text, no fill — not a prominent
      // button: the substitution content itself is on the page now.
      expect(seeAllRow).toHaveClass('text-muted-foreground');
      expect(seeAllRow).not.toHaveClass('bg-primary', 'uppercase');

      // The preview rows are real list rows carrying recipe counts.
      const previewGroup = screen.getByRole('group', {
        name: `Drop-in substitutes for ${TEST_JAMAICAN_RUM.name}`,
      });
      const [topCountBottle] = jamaicanRumSubstitutes.toSorted(
        byFixtureCount(jamaicanRumRecipeCounts),
      );
      const topCount = jamaicanRumRecipeCounts.get(topCountBottle!.slug) ?? 0;
      expect(
        within(previewGroup).getByRole('link', {
          name: `${topCountBottle!.name} ${topCount}`,
        }),
      ).toBeInTheDocument();
    });
  });

  describe('websites', () => {
    it('renders deduplicated website refs from both the ingredient and its categories with no empty video block', async () => {
      serveIngredientCatalog();
      const sharedUrl = 'https://example.com/sc-rum-list';
      const bottleUrl = 'https://example.com/bottle-review';
      const categoryWithRef = category('Test documented category', {
        refs: [{ type: 'website', name: "Smuggler's Cove Rum List", url: sharedUrl }],
      });
      vi.mocked(getIngredient).mockResolvedValueOnce({
        ...pages[TEST_SPIRIT.slug]!,
        categories: [categoryWithRef],
        refs: [
          { type: 'website', name: 'Bottle Review', url: bottleUrl },
          { type: 'website', name: 'Duplicate Rum List', url: sharedUrl },
        ],
      });

      const { container } = await setupApp(
        await IngredientPage({
          params: Promise.resolve({ type: TEST_SPIRIT.type, slug: TEST_SPIRIT.slug }),
        }),
      );

      expect(
        screen.getByRole('heading', { name: 'Also documented at' }),
      ).toBeInTheDocument();
      expect(screen.getByRole('link', { name: bottleUrl })).toHaveAttribute(
        'href',
        bottleUrl,
      );
      const sharedLinks = screen.getAllByRole('link', { name: sharedUrl });
      expect(sharedLinks).toHaveLength(1);
      expect(sharedLinks[0]).toHaveAttribute('href', sharedUrl);

      expect(container.querySelectorAll('lite-youtube')).toHaveLength(0);
      expect(
        screen.queryByRole('heading', { name: 'Other videos' }),
      ).not.toBeInTheDocument();
    });
  });

  describe('structured data', () => {
    it('emits the bottle as a CollectionPage whose ItemList is the recipes using it', async () => {
      serveIngredientCatalog();
      await setupApp(getPage(TEST_JUICE.slug));

      const jsonLd = getJsonLdDocument('CollectionPage');

      expect(jsonLd).toMatchObject({
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        name: TEST_JUICE.name,
        url: `https://indexoti.ca${getIngredientUrl(pages[TEST_JUICE.slug]!)}/`,
        isPartOf: {
          '@type': 'WebSite',
          '@id': 'https://indexoti.ca/#website',
          name: 'Indexotica',
          url: 'https://indexoti.ca/',
        },
      });

      // The items are the recipes the page's list links, in the page's own
      // order and at the very url each row links to.
      const recipesGroup = screen.getByRole('group', {
        name: `Recipes using ${TEST_JUICE.name}`,
      });
      const linkedHrefs = within(recipesGroup)
        .getAllByRole('link')
        .map((link) => link.getAttribute('href'));

      expect(jsonLd.mainEntity).toEqual({
        '@type': 'ItemList',
        numberOfItems: juiceRecipes.length,
        itemListElement: juiceRecipes.map((recipe, index) => ({
          '@type': 'ListItem',
          position: index + 1,
          name: recipe.name,
          url: `https://indexoti.ca${getRecipeUrl(recipe)}/`,
        })),
      });
      expect(juiceRecipes.map(getRecipeUrl)).toEqual(linkedHrefs);
    });

    it('emits a BreadcrumbList from the home page through the leading category to the bottle', async () => {
      serveIngredientCatalog();
      await setupApp(getPage(TEST_SPIRIT.slug));

      expect(getJsonLdDocument('BreadcrumbList')).toEqual({
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
          {
            '@type': 'ListItem',
            position: 1,
            name: 'Indexotica',
            item: 'https://indexoti.ca/',
          },
          {
            '@type': 'ListItem',
            position: 2,
            name: spiritCategory.name,
            item: `https://indexoti.ca${getCategoryUrl(spiritCategory)}/`,
          },
          {
            '@type': 'ListItem',
            position: 3,
            name: TEST_SPIRIT.name,
            item: `https://indexoti.ca${getIngredientUrl(pages[TEST_SPIRIT.slug]!)}/`,
          },
        ],
      });
    });

    it('emits a two-step breadcrumb for a bottle declaring no category', async () => {
      serveIngredientCatalog();
      await setupApp(getPage(TEST_JUICE.slug));

      expect(getJsonLdDocument('BreadcrumbList')).toEqual({
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
          {
            '@type': 'ListItem',
            position: 1,
            name: 'Indexotica',
            item: 'https://indexoti.ca/',
          },
          {
            '@type': 'ListItem',
            position: 2,
            name: TEST_JUICE.name,
            item: `https://indexoti.ca${getIngredientUrl(pages[TEST_JUICE.slug]!)}/`,
          },
        ],
      });
    });

    it('leaves the ItemList out when no recipe uses the bottle', async () => {
      serveIngredientCatalog();
      await setupApp(getPage(TEST_SOLITARY.slug));

      const jsonLd = getJsonLdDocument('CollectionPage');
      expect(jsonLd).not.toHaveProperty('mainEntity');
      expect(getJsonLdDocuments().map((document_) => document_['@type'])).toEqual([
        'CollectionPage',
        'BreadcrumbList',
      ]);
    });

    it('emits a house blend’s own preparation as a Recipe, with its components and steps', async () => {
      serveIngredientCatalog();
      await setupApp(getPage(TEST_HOUSE_BLEND.slug));

      const jsonLd = getJsonLdDocument('Recipe');

      expect(jsonLd).toEqual({
        '@context': 'https://schema.org',
        '@type': 'Recipe',
        name: TEST_HOUSE_BLEND.name,
        url: `https://indexoti.ca${getIngredientUrl(pages[TEST_HOUSE_BLEND.slug]!)}/`,
        recipeIngredient: ['2 part Test component one', '1 part Test component two'],
        recipeInstructions: [
          {
            '@type': 'HowToStep',
            text: 'Combine 2 parts Test component one with 1 part Test component two.',
          },
        ],
        publisher: {
          '@type': 'Organization',
          '@id': 'https://indexoti.ca/#organization',
          name: 'Indexotica',
          url: 'https://indexoti.ca/',
          logo: {
            '@type': 'ImageObject',
            url: 'https://indexoti.ca/icons/icon-512.png',
            width: 512,
            height: 512,
          },
        },
      });
      // The bottle's description feeds the page node, not the preparation.
      expect(getJsonLdDocument('CollectionPage')).toMatchObject({
        description: 'Test house blend description',
      });
    });

    it('emits no Recipe for a bottle whose file carries no preparation steps', async () => {
      serveIngredientCatalog();
      await setupApp(getPage(TEST_SPIRIT.slug));

      expect(getJsonLdDocuments().map((document_) => document_['@type'])).toEqual([
        'CollectionPage',
        'BreadcrumbList',
      ]);
    });
  });
});
