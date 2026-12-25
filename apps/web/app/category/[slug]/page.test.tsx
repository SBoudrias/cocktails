import type { Recipe } from '@cocktails/data';
import {
  getCategory,
  getCategoryTaxonomy,
  getChildCategories,
} from '@cocktails/data/categories';
import type * as CategoriesModule from '@cocktails/data/categories';
import {
  getCategoryBottleCounts,
  getIngredientRecipeCounts,
  getIngredientsForCategory,
  getMappedCategoryOptions,
} from '@cocktails/data/ingredients';
import type * as IngredientsModule from '@cocktails/data/ingredients';
import { getRecipeByCategory } from '@cocktails/data/recipes';
import type * as RecipesModule from '@cocktails/data/recipes';
import { getTaxonomyNodes } from '@cocktails/data/taxonomies';
import type * as TaxonomiesModule from '@cocktails/data/taxonomies';
import { screen, within } from '@testing-library/react';
import mockRouter from 'next-router-mock';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { buildCatalog } from '#/modules/buildCatalog';
import { getCategoryEditUrl, getCategoryUrl, getTaxonomyUrl } from '#/modules/url';
import { bottle, byFixtureCount, category, shelf } from '#/testing/mockIngredient';
import { mockRecipe } from '#/testing/mockRecipe';
import {
  failJson,
  hangJson,
  serveJson,
  sharedJsonServer,
} from '#/testing/sharedJsonServer';
import { setupApp } from '#/vitest.setup';
import CategoryPage from './page';

vi.mock('@cocktails/data/categories', async (importOriginal) => ({
  ...(await importOriginal<typeof CategoriesModule>()),
  getCategory: vi.fn(),
  getCategoryTaxonomy: vi.fn(),
  getChildCategories: vi.fn(),
}));
vi.mock('@cocktails/data/ingredients', async (importOriginal) => ({
  ...(await importOriginal<typeof IngredientsModule>()),
  getCategoryBottleCounts: vi.fn(),
  getIngredientsForCategory: vi.fn(),
  getIngredientRecipeCounts: vi.fn(),
  getMappedCategoryOptions: vi.fn(),
}));
vi.mock('@cocktails/data/recipes', async (importOriginal) => ({
  ...(await importOriginal<typeof RecipesModule>()),
  getRecipeByCategory: vi.fn(),
}));
vi.mock('@cocktails/data/taxonomies', async (importOriginal) => ({
  ...(await importOriginal<typeof TaxonomiesModule>()),
  getTaxonomyNodes: vi.fn(),
}));

/**
 * Every category, member bottle and recipe on these pages is synthetic: what
 * the page renders — names, counts, orderings, links — is asserted against
 * the fixtures built in this file, never against the real data corpus.
 * Adding categories, bottles or recipes to the corpus cannot break these
 * tests; the corpus itself is covered by the @cocktails/data module tests.
 */

// The category under test: a parent (for the chips row), a description, and
// a small member shelf that fits on the page as the plain list.
const TEST_CATEGORY = { slug: 'test-gin', name: 'Test gin' } as const;
const parentCategory = category('Test parent gin');
const testCategory = category(TEST_CATEGORY.name, {
  parents: [parentCategory],
  description: 'Test gin description',
});
const { substitutes: testMembers, counts: testMemberCounts } = shelf(
  [
    ['First Member Gin', 9],
    ['Second Member Gin', 5],
    ['Third Member Gin', 1],
  ],
  [testCategory],
);

// The big-family category: more members than the page shows, so the member
// list takes the drawer shape — three preview rows and a see-all row. Counts
// descend with the name's number, so the most-used member is easy to point
// at and the ordering derives from the fixture.
const TEST_BIG_CATEGORY = { slug: 'test-big-family', name: 'Test big family' } as const;
const bigCategory = category(TEST_BIG_CATEGORY.name);
const bigMemberCount = 32;
const { substitutes: bigMembers, counts: bigMemberCounts } = shelf(
  Array.from(
    { length: bigMemberCount },
    (unused, index) =>
      [`Big Family Bottle ${index + 1}`, bigMemberCount - index - 1] as const,
  ),
  [bigCategory],
);

// The category's own subcategories, for the nested-children list.
const childCategories = [category('Test aged variant'), category('Test other variant')];

const categoriesBySlug = new Map([
  [testCategory.slug, testCategory],
  [bigCategory.slug, bigCategory],
]);

vi.mocked(getCategory).mockImplementation(async (slug) => {
  const found = categoriesBySlug.get(slug);
  if (found === undefined) throw new Error(`no test category: ${slug}`);
  return found;
});

vi.mocked(getIngredientRecipeCounts).mockImplementation(
  async () => new Map([...testMemberCounts, ...bigMemberCounts]),
);

// The category's recipes: one citing the category itself, one citing a
// member bottle — the two shapes getCategoryQuantityPicker resolves — with
// different quantities so each row shows its own.
const memberSpirit = bottle('Test member spirit', { categories: [testCategory] });
const testRecipeOne = mockRecipe('Test recipe one', {
  ingredients: [{ ...testCategory, quantity: { amount: 0.5, unit: 'oz' } }],
});
const testRecipeTwo = mockRecipe('Test recipe two', {
  source: {
    type: 'youtube-channel',
    name: 'Test Channel',
    slug: 'test-channel',
    links: ['https://example.com'],
    description: 'Test channel description',
    recipeAmount: 1,
  },
  ingredients: [{ ...memberSpirit, quantity: { amount: 1.5, unit: 'oz' } }],
});
const testRecipes = [testRecipeOne, testRecipeTwo];

/** The catalog as the category pages read it: the test list keyed by page. */
const testCatalog = buildCatalog([
  {
    key: `category/${testCategory.slug}`,
    recipes: testRecipes,
    pickQuantity: (recipe) =>
      recipe.ingredients.find((ingredient) =>
        ingredient.type === 'category'
          ? ingredient.slug === testCategory.slug
          : ingredient.categories.some(({ slug }) => slug === testCategory.slug),
      )?.quantity,
  },
]);

/** The page of one of the file's categories. */
async function getCategoryPage(slug: string) {
  return CategoryPage({ params: Promise.resolve({ slug }) });
}

beforeEach(() => {
  vi.mocked(getChildCategories).mockResolvedValue([]);
  vi.mocked(getIngredientsForCategory).mockResolvedValue(testMembers);
  vi.mocked(getRecipeByCategory).mockResolvedValue(testRecipes);
  vi.mocked(getCategoryTaxonomy).mockResolvedValue(undefined);
  vi.mocked(getMappedCategoryOptions).mockResolvedValue([]);
  vi.mocked(getCategoryBottleCounts).mockResolvedValue(new Map());
  sharedJsonServer.use(serveJson('/data/catalog.json', testCatalog));
});

describe('CategoryPage', () => {
  describe('member bottles', () => {
    // The drawer shape needs the many-member shelf, not the file-wide
    // three-member mock.
    beforeEach(() => {
      vi.mocked(getIngredientsForCategory).mockResolvedValue(bigMembers);
    });

    it('previews the most-used members, with a see-all row opening the drawer', async () => {
      await setupApp(await getCategoryPage(TEST_BIG_CATEGORY.slug));

      const membersGroup = screen.getByRole('group', {
        name: `Examples of ${bigCategory.name}`,
      });

      // The preview: the three most-used bottles, as plain links.
      expect(within(membersGroup).getAllByRole('link')).toHaveLength(3);

      // The see-all row names the full count.
      expect(
        within(membersGroup).getByRole('button', {
          name: `See all ${bigMembers.length} bottles`,
        }),
      ).toBeInTheDocument();
    });

    it('orders the preview by recipe count and shows the count', async () => {
      await setupApp(await getCategoryPage(TEST_BIG_CATEGORY.slug));

      const membersGroup = screen.getByRole('group', {
        name: `Examples of ${bigCategory.name}`,
      });

      // The preview: the three most-used bottles of the fixture, the same
      // ordering the drawer's full list shows.
      const expectedPreview = bigMembers
        .toSorted(byFixtureCount(bigMemberCounts))
        .slice(0, 3);

      const hrefs = within(membersGroup)
        .getAllByRole('link')
        .map((link) => link.getAttribute('href'));
      expect(hrefs).toEqual(
        expectedPreview.map(({ slug }) => `/ingredient/spirit/${slug}`),
      );

      // Every preview row carries its recipe count next to the name.
      for (const member of expectedPreview) {
        const count = bigMemberCounts.get(member.slug) ?? 0;
        expect(
          within(membersGroup).getByRole('link', { name: `${member.name} ${count}` }),
        ).toBeInTheDocument();
      }
    });

    it('keeps the full member list in the closed sheet, crawlable', async () => {
      // keepMounted: the drawer's content renders while closed, so every
      // bottle link ships in the static export's HTML.
      await setupApp(await getCategoryPage(TEST_BIG_CATEGORY.slug));

      // The closed sheet is hidden, so its accessible name doesn't
      // compute — query by role and match the title text.
      const sheet = screen.getAllByRole('dialog', { hidden: true })[0]!;
      expect(sheet).toHaveTextContent(`${bigCategory.name} bottles`);
      expect(within(sheet).getAllByRole('link', { hidden: true })).toHaveLength(
        bigMembers.length,
      );
    });
  });

  describe('basic rendering', () => {
    it('renders parent category chips under the title', async () => {
      await setupApp(await getCategoryPage(TEST_CATEGORY.slug));

      // Test gin sits under its parent, as pills right under the title.
      const chipsGroup = screen.getByRole('group', { name: 'Parent categories' });
      const parentLink = within(chipsGroup).getByRole('link', {
        name: parentCategory.name,
      });
      expect(parentLink).toHaveAttribute('href', getCategoryUrl(parentCategory));

      // The chips sit between the title and the rest of the page content.
      const title = screen.getByRole('heading', { level: 1, name: TEST_CATEGORY.name });
      expect(
        title.compareDocumentPosition(chipsGroup) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    });

    it('chips the taxonomy a node-defined category belongs to', async () => {
      const taxonomy = { name: 'Test taxonomy', slug: 'test-taxonomy' };
      vi.mocked(getCategoryTaxonomy).mockResolvedValue(taxonomy);

      await setupApp(await getCategoryPage(TEST_CATEGORY.slug));

      // The taxonomy sits next to the parent chips, linking to its page.
      const taxonomyGroup = screen.getByRole('group', { name: 'Taxonomy' });
      expect(
        within(taxonomyGroup).getByRole('link', { name: taxonomy.name }),
      ).toHaveAttribute('href', getTaxonomyUrl(taxonomy));

      const chipsGroup = screen.getByRole('group', { name: 'Parent categories' });
      expect(
        chipsGroup.compareDocumentPosition(taxonomyGroup) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    });

    it('links the fix card to the taxonomy file of a node-defined category', async () => {
      // The node has no file of its own: its definition lives in the
      // taxonomy file.
      const taxonomy = { name: 'Test taxonomy', slug: 'test-taxonomy' };
      vi.mocked(getCategoryTaxonomy).mockResolvedValue(taxonomy);

      await setupApp(await getCategoryPage(TEST_CATEGORY.slug));

      expect(screen.getByRole('link', { name: 'Fix it over here!' })).toHaveAttribute(
        'href',
        getCategoryEditUrl(testCategory, taxonomy),
      );
    });

    it('links the fix card to the loose category file of a loose category', async () => {
      await setupApp(await getCategoryPage(TEST_CATEGORY.slug));

      expect(screen.getByRole('link', { name: 'Fix it over here!' })).toHaveAttribute(
        'href',
        getCategoryEditUrl(testCategory),
      );
      expect(getCategoryEditUrl(testCategory)).toMatch(
        /packages\/data\/data\/categories\/test-gin\.json$/,
      );
    });

    it('chips no taxonomy for a loose category', async () => {
      await setupApp(await getCategoryPage(TEST_CATEGORY.slug));

      expect(screen.queryByRole('group', { name: 'Taxonomy' })).not.toBeInTheDocument();
    });

    it('lists what the other taxonomy calls the category, with its bottle count', async () => {
      const mappedStyle = category('Test mapped style');
      const bottleCount = 4;
      vi.mocked(getMappedCategoryOptions).mockResolvedValue([
        {
          taxonomy: { name: 'Test Minimalist Tiki', slug: 'test-minimalist-tiki' },
          options: [{ type: 'category', category: mappedStyle, bottleCount }],
        },
      ]);

      await setupApp(await getCategoryPage(TEST_CATEGORY.slug));

      // The other taxonomy's nodes for the same spirit, each a link to its
      // own category page, its bottle count trailing the name.
      const mappingGroup = screen.getByRole('group', {
        name: 'Test Minimalist Tiki substitution options',
      });
      expect(
        within(mappingGroup).getByRole('link', {
          name: `${mappedStyle.name} ${bottleCount}`,
        }),
      ).toHaveAttribute('href', getCategoryUrl(mappedStyle));
    });

    it('renders example ingredients for the category', async () => {
      await setupApp(await getCategoryPage(TEST_CATEGORY.slug));

      expect(screen.getByText(/Examples of.*Test gin/)).toBeInTheDocument();

      // A member bottle with its recipe count: the count trails the name in
      // the row's accessible name.
      const [mostUsed] = testMembers.toSorted(byFixtureCount(testMemberCounts));
      const count = testMemberCounts.get(mostUsed!.slug) ?? 0;
      expect(
        screen.getByRole('link', { name: `${mostUsed!.name} ${count}` }),
      ).toBeInTheDocument();
    });

    it('renders links to nested child categories, with their bottle counts', async () => {
      vi.mocked(getChildCategories).mockResolvedValue(childCategories);
      // The counts the data layer gives each child category — its own
      // bottles and its child categories' (getIngredientsForCategory).
      const childBottleCounts = new Map([
        [childCategories[0]!.slug, 7],
        [childCategories[1]!.slug, 0],
      ]);
      vi.mocked(getCategoryBottleCounts).mockResolvedValue(childBottleCounts);

      await setupApp(await getCategoryPage(TEST_CATEGORY.slug));

      expect(
        screen.getByText(`Subcategories of ${TEST_CATEGORY.name}`),
      ).toBeInTheDocument();
      for (const childCategory of childCategories) {
        const count = childBottleCounts.get(childCategory.slug) ?? 0;
        expect(
          screen.getByRole('link', { name: `${childCategory.name} ${count}` }),
        ).toHaveAttribute('href', getCategoryUrl(childCategory));
      }
    });

    it('renders search header with title', async () => {
      await setupApp(await getCategoryPage(TEST_CATEGORY.slug));

      expect(
        screen.getByRole('heading', { level: 1, name: TEST_CATEGORY.name }),
      ).toBeInTheDocument();
      expect(screen.getByRole('searchbox')).toBeInTheDocument();
    });

    it('spaces the chips off the app header when the category has no recipes', async () => {
      // Without recipes there is no page heading for the chips' negative top
      // margin to sit against: the app header wraps them in a positive gap.
      vi.mocked(getRecipeByCategory).mockResolvedValue([]);

      await setupApp(await getCategoryPage(TEST_CATEGORY.slug));

      expect(screen.queryByRole('searchbox')).not.toBeInTheDocument();
      const chipsGroup = screen.getByRole('group', { name: 'Parent categories' });
      const spacingWrapper = chipsGroup.closest('.mt-2');
      expect(spacingWrapper).not.toBeNull();
      expect(spacingWrapper).toContainElement(chipsGroup);
    });
  });

  describe('recipe list', () => {
    it('renders recipes using the category with header', async () => {
      await setupApp(await getCategoryPage(TEST_CATEGORY.slug));

      // setupApp flushes the catalog load: the rows and header are already there.
      expect(screen.getByText(`Recipes using ${TEST_CATEGORY.name}`)).toBeInTheDocument();
      expect(
        screen.getByRole('link', { name: new RegExp(testRecipeOne.name, 'i') }),
      ).toBeInTheDocument();
      expect(
        screen.getByRole('link', { name: new RegExp(testRecipeTwo.name, 'i') }),
      ).toHaveTextContent('Test Channel');
    });
  });

  describe('recipe list quantity display', () => {
    it('displays ingredient quantity for each recipe', async () => {
      await setupApp(await getCategoryPage(TEST_CATEGORY.slug));

      // The recipe citing the category itself: 0.5 oz of it.
      const categoryRecipeLink = screen.getByRole('link', {
        name: new RegExp(testRecipeOne.name, 'i'),
      });
      expect(categoryRecipeLink).toHaveTextContent('½ oz');

      // The recipe citing a member bottle: 1.5 oz of it.
      const memberRecipeLink = screen.getByRole('link', {
        name: new RegExp(testRecipeTwo.name, 'i'),
      });
      expect(memberRecipeLink).toHaveTextContent('1 ½ oz');
    });
  });

  describe('search functionality', () => {
    it('search filters recipes within category', async () => {
      const { user } = await setupApp(await getCategoryPage(TEST_CATEGORY.slug));

      const input = screen.getByRole('searchbox');
      await user.type(input, 'one');

      const resultList = screen.getByRole('list');
      expect(resultList).toHaveTextContent(testRecipeOne.name);
      expect(resultList).not.toHaveTextContent(testRecipeTwo.name);
    });

    it('URL updates with search param', async () => {
      const onUrlUpdate = vi.fn();
      const { user } = await setupApp(await getCategoryPage(TEST_CATEGORY.slug), {
        nuqsOptions: { onUrlUpdate },
      });

      const input = screen.getByRole('searchbox');
      await user.type(input, 'one');

      expect(onUrlUpdate).toHaveBeenLastCalledWith(
        expect.objectContaining({ queryString: '?search=one' }),
      );
    });

    it('shows SearchAllLink in no results state', async () => {
      const { user } = await setupApp(await getCategoryPage(TEST_CATEGORY.slug));

      const input = screen.getByRole('searchbox');
      await user.type(input, 'xyznonexistent');

      expect(screen.getByText('No results found')).toBeInTheDocument();
      expect(
        screen.getByRole('link', { name: /search all recipes/i }),
      ).toBeInTheDocument();
    });

    it('hides parent chips when searching', async () => {
      const { user } = await setupApp(await getCategoryPage(TEST_CATEGORY.slug));

      // Parent category chips are visible initially
      expect(
        screen.getByRole('group', { name: 'Parent categories' }),
      ).toBeInTheDocument();

      const input = screen.getByRole('searchbox');
      await user.type(input, 'one');

      // Parent category chips are hidden during search
      expect(
        screen.queryByRole('group', { name: 'Parent categories' }),
      ).not.toBeInTheDocument();
    });

    it('hides ingredient members list when searching', async () => {
      const { user } = await setupApp(await getCategoryPage(TEST_CATEGORY.slug));

      // Members list is visible initially
      expect(screen.getByText(/Examples of.*Test gin/)).toBeInTheDocument();

      const input = screen.getByRole('searchbox');
      await user.type(input, 'one');

      // Members list is hidden during search
      expect(screen.queryByText(/Examples of.*Test gin/)).not.toBeInTheDocument();
    });

    it('loads with search term from URL', async () => {
      mockRouter.setCurrentUrl('?search=one');
      await setupApp(await getCategoryPage(TEST_CATEGORY.slug));

      const input = screen.getByRole('searchbox');
      expect(input).toHaveValue('one');

      // With a search active, setupApp still flushes the catalog load.
      const resultList = screen.getByRole('list');
      expect(resultList).toHaveTextContent(testRecipeOne.name);
      expect(resultList).not.toHaveTextContent(testRecipeTwo.name);
    });

    it('clearing search shows all content', async () => {
      mockRouter.setCurrentUrl('?search=one');
      const { user } = await setupApp(await getCategoryPage(TEST_CATEGORY.slug));

      // Initially filtered — chips and members are hidden
      expect(
        screen.queryByRole('group', { name: 'Parent categories' }),
      ).not.toBeInTheDocument();
      expect(screen.queryByText(/Examples of.*Test gin/)).not.toBeInTheDocument();

      // Clear the search
      const clearButton = screen.getByRole('button', { name: /clear/i });
      await user.click(clearButton);

      // All content is visible again
      expect(
        screen.getByRole('group', { name: 'Parent categories' }),
      ).toBeInTheDocument();
      expect(screen.getByText(/Examples of.*Test gin/)).toBeInTheDocument();
      expect(
        screen.getByRole('link', { name: new RegExp(testRecipeOne.name, 'i') }),
      ).toBeInTheDocument();
      expect(
        screen.getByRole('link', { name: new RegExp(testRecipeTwo.name, 'i') }),
      ).toBeInTheDocument();
    });
  });

  describe('catalog-driven recipe list', () => {
    const catalogRecipe = (name: string): Recipe => ({
      ...testRecipeOne,
      name,
      slug: name.toLowerCase().replaceAll(' ', '-'),
    });

    /** Two recipes from the catalog: enough for loading, loaded and failed. */
    const catalogRecipes = [catalogRecipe('Zebra Tail'), catalogRecipe('Alpha Yeti')];

    const catalog = buildCatalog([
      {
        key: `category/${testCategory.slug}`,
        recipes: catalogRecipes,
        pickQuantity: () => undefined,
      },
    ]);

    /**
     * The recipe rows' list group, however many other lists the page shows.
     * Its aria-labelledby id has spaces, which breaks the accessible name, so
     * walk up from the subheader text instead.
     */
    function getRecipeList(): HTMLElement {
      const subheader = screen.getByText(`Recipes using ${TEST_CATEGORY.name}`);
      const list = subheader.closest('[role="group"]');
      if (!(list instanceof HTMLElement)) {
        throw new Error('recipe list group not found');
      }
      return list;
    }

    beforeEach(() => {
      vi.mocked(getRecipeByCategory).mockResolvedValue(catalogRecipes);
    });

    it('shows the loading state before the catalog lands', async () => {
      sharedJsonServer.use(hangJson('/data/catalog.json'));

      await setupApp(await getCategoryPage(TEST_CATEGORY.slug));

      // The reserved space is there at once; the skeleton rows wait out
      // their grace period.
      expect(screen.getByLabelText(/loading recipes/i)).toBeInTheDocument();
      expect(screen.queryByText('Alpha Yeti')).not.toBeInTheDocument();
    });

    it('renders the full list from the catalog once loaded', async () => {
      sharedJsonServer.use(serveJson('/data/catalog.json', catalog));

      await setupApp(await getCategoryPage(TEST_CATEGORY.slug));

      const list = getRecipeList();
      expect(list).toHaveTextContent('Zebra Tail');
      expect(list).toHaveTextContent('Alpha Yeti');
    });

    it('shows the loading state while searching, not a false no-results', async () => {
      sharedJsonServer.use(hangJson('/data/catalog.json'));
      mockRouter.setCurrentUrl('?search=zebra');

      await setupApp(await getCategoryPage(TEST_CATEGORY.slug));

      // While the catalog loads, a search shows the loading state — the
      // full list it must match is not there yet — never "No results found".
      expect(screen.getByLabelText(/loading recipes/i)).toBeInTheDocument();
      expect(screen.queryByText('No results found')).not.toBeInTheDocument();
    });

    it('offers a reload when a search outlives a failed catalog fetch', async () => {
      sharedJsonServer.use(failJson('/data/catalog.json', 500));
      mockRouter.setCurrentUrl('?search=zebra');

      await setupApp(await getCategoryPage(TEST_CATEGORY.slug));

      // The reload affordance lives in the search branch too. setupApp's
      // flush settles the rejected load, so the failure state is already up.
      expect(screen.getByText('Recipes could not be loaded')).toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: /reload the page/i }),
      ).toBeInTheDocument();
    });

    it('offers a reload when the catalog fails to load', async () => {
      sharedJsonServer.use(failJson('/data/catalog.json', 500));

      await setupApp(await getCategoryPage(TEST_CATEGORY.slug));

      expect(screen.getByText('Recipes could not be loaded')).toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: /reload the page/i }),
      ).toBeInTheDocument();
      expect(screen.queryByText('Alpha Yeti')).not.toBeInTheDocument();
    });
  });
});
