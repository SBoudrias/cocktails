import type { Category, Recipe } from '@cocktails/data';
import {
  getCategory,
  getCategoryTaxonomies,
  getCategoryTaxonomy,
  getCoveredCategories,
  getDirectChildCategories,
  getMappedCategories,
  getSiblingGroups,
} from '@cocktails/data/categories';
import type * as CategoriesModule from '@cocktails/data/categories';
import {
  getCategoryBottleCounts,
  getIngredientRecipeCounts,
  getIngredientsForCategory,
  getTaxonomyNodeCounts,
} from '@cocktails/data/ingredients';
import type * as IngredientsModule from '@cocktails/data/ingredients';
import { getRecipeByCategory } from '@cocktails/data/recipes';
import type * as RecipesModule from '@cocktails/data/recipes';
import { getTaxonomies, getTaxonomyNodeOrder } from '@cocktails/data/taxonomies';
import type * as TaxonomiesModule from '@cocktails/data/taxonomies';
import { screen, within } from '@testing-library/react';
import { createAgent } from '@ui-sdk/react/agent';
import mockRouter from 'next-router-mock';
import { describe, expect, it, onTestFinished, vi } from 'vitest';
import { buildCatalog } from '#/modules/catalog/buildCatalog';
import { getCategoryEditUrl, getCategoryUrl, getIngredientUrl } from '#/modules/url';
import { getJsonLdDocument, getJsonLdDocuments } from '#/testing/jsonLd';
import { bottle, byFixtureCount, category, shelf } from '#/testing/mockIngredient';
import { mockRecipe } from '#/testing/mockRecipe';
import { searchNoMatches } from '#/testing/searchNoMatches';
import {
  failJson,
  hangJson,
  serveJson,
  sharedJsonServer,
} from '#/testing/sharedJsonServer';
import { setupApp } from '#/vitest.setup';
import CategoryPage, { generateMetadata } from './page';

vi.mock(import('@cocktails/data/categories'), async (importOriginal) => ({
  ...(await importOriginal<typeof CategoriesModule>()),
  getCategory: vi.fn(),
  getCategoryTaxonomies: vi.fn(),
  getCategoryTaxonomy: vi.fn(),
  getCoveredCategories: vi.fn(),
  getDirectChildCategories: vi.fn(),
  getMappedCategories: vi.fn(),
  getSiblingGroups: vi.fn(),
}));
vi.mock(import('@cocktails/data/ingredients'), async (importOriginal) => ({
  ...(await importOriginal<typeof IngredientsModule>()),
  getCategoryBottleCounts: vi.fn(),
  getIngredientsForCategory: vi.fn(),
  getIngredientRecipeCounts: vi.fn(),
  getTaxonomyNodeCounts: vi.fn(),
}));
vi.mock(import('@cocktails/data/recipes'), async (importOriginal) => ({
  ...(await importOriginal<typeof RecipesModule>()),
  getRecipeByCategory: vi.fn(),
}));
vi.mock(import('@cocktails/data/taxonomies'), async (importOriginal) => ({
  ...(await importOriginal<typeof TaxonomiesModule>()),
  getTaxonomies: vi.fn(),
  getTaxonomyNodeOrder: vi.fn(),
}));

/**
 * Every category, member bottle and recipe on these pages is synthetic: what
 * the page renders — names, counts, orderings, links — is asserted against
 * the fixtures built in this file, never against the real data corpus.
 * Adding categories, bottles or recipes to the corpus cannot break these
 * tests; the corpus itself is covered by the @cocktails/data module tests.
 */

// The category under test: a parent chain (the hierarchy block's ancestor
// trail), a description, and a small member shelf that fits on the page as
// the plain list.
const rootGin = category('Test root gin');
const parentCategory = category('Test parent gin', { parents: [rootGin] });
const TEST_CATEGORY = { slug: 'test-gin', name: 'Test gin' } as const;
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

// A category naming two parents: the hierarchy block trails both chains.
const otherParentCategory = category('Test other parent');
const MULTI_PARENT_CATEGORY = {
  slug: 'test-multi-parent-gin',
  name: 'Test multi-parent gin',
} as const;
const multiParentCategory = category(MULTI_PARENT_CATEGORY.name, {
  parents: [parentCategory, otherParentCategory],
});

// A four-level chain whose ancestor breadcrumb wraps over several phone lines.
const deepRootGin = category('Test deep root gin');
const deepFirstGin = category('Test first deep gin', { parents: [deepRootGin] });
const deepSecondGin = category('Test second deep gin', { parents: [deepFirstGin] });
const deepLeafGin = category('Test deep leaf gin', { parents: [deepSecondGin] });

// Long names with no break opportunity: a phone-width row has to break them
// mid-word rather than let them push the count pill and chevron out.
const longNamedCategory = category('Extraordinarilylongunbreakablecategoryname', {
  parents: [parentCategory],
});
const longNamedChildCategory = category('Supercalifragilisticexpialidocious', {
  parents: [longNamedCategory],
});

// A long name trailing a parenthesised qualifier, the shape that wrapped a
// bottle-holding active category out of its box on a phone.
const longParenthesisedCategory = category(
  'Slowly macerated wild botanical eau-de-vie (alpine meadows)',
  { parents: [parentCategory] },
);

/**
 * A taxonomy cover (the Rum shape): the top-level spirit whose page draws the
 * taxonomies covering it. Two taxonomies classify it — the Smuggler's Cove
 * and Minimalist Tiki shape — each with its own caption, its own tree and its
 * own sources; a third covers a second spirit too (the Agave shape), its tree
 * splitting by cover.
 */
const coverRumDescription = 'Test cover rum description';
const coverRum = category('Test cover rum', { description: coverRumDescription });
const coverMolasses = category('Test cover molasses rums', { parents: [coverRum] });
const coverAged = category('Test cover aged rum', { parents: [coverMolasses] });
const coverFreshCane = category('Test cover fresh cane rums', { parents: [coverRum] });
const coverAgricole = category('Test cover agricole', { parents: [coverFreshCane] });
const coverAncestral = category('Test cover ancestral', { parents: [coverMolasses] });
const coverWhiskey = category('Test cover whiskey');
const coverBourbon = category('Test cover bourbon', { parents: [coverWhiskey] });

const coverTaxonomy = {
  name: "Test Smuggler's Cove",
  slug: 'test-smugglers-cove',
  description: 'Test Smuggler caption: rum by the form of the cane.',
  covers: [coverRum.name],
  refs: [],
  nodes: [
    {
      name: coverMolasses.name,
      slug: coverMolasses.slug,
      categoryType: 'spirit' as const,
      parents: [coverRum.name],
    },
    {
      name: coverAged.name,
      slug: coverAged.slug,
      categoryType: 'spirit' as const,
      parents: [coverMolasses.name],
    },
    {
      name: coverFreshCane.name,
      slug: coverFreshCane.slug,
      categoryType: 'spirit' as const,
      parents: [coverRum.name],
    },
  ],
};
const tikiTaxonomy = {
  name: 'Test Minimalist Tiki',
  slug: 'test-minimalist-tiki',
  description: 'Test Tiki caption: rum by flavour profile.',
  covers: [coverRum.name],
  refs: [
    {
      type: 'website' as const,
      name: 'Test tiki article',
      url: 'https://example.com/tiki',
    },
  ],
  nodes: [
    {
      name: coverAgricole.name,
      slug: coverAgricole.slug,
      categoryType: 'spirit' as const,
      parents: [coverRum.name],
    },
  ],
};
const agaveTaxonomy = {
  name: 'Test Agave',
  slug: 'test-agave',
  description: 'Test agave caption.',
  covers: [coverRum.name, coverWhiskey.name],
  refs: [],
  nodes: [
    {
      name: coverAncestral.name,
      slug: coverAncestral.slug,
      categoryType: 'spirit' as const,
      parents: [coverRum.name],
    },
    {
      name: coverBourbon.name,
      slug: coverBourbon.slug,
      categoryType: 'spirit' as const,
      parents: [coverWhiskey.name],
    },
  ],
};

const guideCategoriesBySlug = new Map(
  [
    coverRum,
    coverMolasses,
    coverAged,
    coverFreshCane,
    coverAgricole,
    coverAncestral,
    coverWhiskey,
    coverBourbon,
  ].map((entry) => [entry.slug, entry] as const),
);

const categoriesBySlug = new Map([
  [testCategory.slug, testCategory],
  [bigCategory.slug, bigCategory],
  [multiParentCategory.slug, multiParentCategory],
  [deepLeafGin.slug, deepLeafGin],
  [longNamedCategory.slug, longNamedCategory],
  [longParenthesisedCategory.slug, longParenthesisedCategory],
  ...guideCategoriesBySlug,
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

/** The loaders' empty or test answers, and the catalog holding the test
 * recipes: what each test's page starts from before it overrides any of it. */
function setupCategoryPage(): void {
  vi.mocked(getDirectChildCategories).mockResolvedValue([]);
  vi.mocked(getSiblingGroups).mockResolvedValue([]);
  vi.mocked(getCategoryTaxonomies).mockResolvedValue([]);
  vi.mocked(getCoveredCategories).mockResolvedValue([]);
  vi.mocked(getMappedCategories).mockResolvedValue([]);
  vi.mocked(getIngredientsForCategory).mockResolvedValue(testMembers);
  vi.mocked(getRecipeByCategory).mockResolvedValue(testRecipes);
  vi.mocked(getCategoryTaxonomy).mockResolvedValue(undefined);
  vi.mocked(getCategoryBottleCounts).mockResolvedValue(new Map());
  vi.mocked(getTaxonomyNodeCounts).mockResolvedValue(new Map());
  vi.mocked(getTaxonomies).mockResolvedValue([]);
  vi.mocked(getTaxonomyNodeOrder).mockResolvedValue(new Map());
  sharedJsonServer.use(serveJson('/data/catalog.json', testCatalog));
}

describe('CategoryPage', () => {
  it('titles and describes the page from the category, its bottles and its recipes', async () => {
    setupCategoryPage();
    const metadata = await generateMetadata({
      params: Promise.resolve({ slug: testCategory.slug }),
    });

    expect(metadata.title).toBe('Test gin · Bottles & recipes');
    expect(metadata.description).toBe(
      'Test gin description. 3 bottles in the Indexotica catalog (First Member Gin, Second Member Gin and 1 more), used in 2 cocktail recipes.',
    );
  });

  describe('member bottles', () => {
    // The drawer shape needs the many-member shelf, not the file-wide
    // three-member mock.
    function setupBigCategory(): void {
      setupCategoryPage();
      vi.mocked(getIngredientsForCategory).mockResolvedValue(bigMembers);
    }

    it('previews the most-used members, with a see-all row opening the drawer', async () => {
      setupBigCategory();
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
      setupBigCategory();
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
      setupBigCategory();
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

  describe('hierarchy', () => {
    /** The hierarchy block's group: the page's lineage lives there. */
    function hierarchyGroup() {
      return screen.getByRole('group', { name: 'Hierarchy' });
    }

    it('trails the ancestor path from the root, each ancestor a link', async () => {
      setupCategoryPage();
      await setupApp(await getCategoryPage(TEST_CATEGORY.slug));

      const hierarchy = hierarchyGroup();
      for (const ancestor of [rootGin, parentCategory]) {
        expect(
          within(hierarchy).getByRole('link', { name: ancestor.name }),
        ).toHaveAttribute('href', getCategoryUrl(ancestor));
      }
    });

    it('nests the ancestor path one rail generation per level down to the current category', async () => {
      setupCategoryPage();
      await setupApp(await getCategoryPage(deepLeafGin.slug));

      const hierarchy = hierarchyGroup();
      const rootLink = within(hierarchy).getByRole('link', { name: deepRootGin.name });
      const firstLink = within(hierarchy).getByRole('link', {
        name: deepFirstGin.name,
      });
      const secondLink = within(hierarchy).getByRole('link', {
        name: deepSecondGin.name,
      });

      // Every ancestor is a box anchoring the next level's branch, so the path
      // reads top-down as rails rather than a trail of pills wrapping on a
      // phone. The current category is the last row of its parent's branch.
      const rootBranch = within(hierarchy).getByRole('list', {
        name: `${deepRootGin.name} subcategories`,
      });
      const firstBranch = within(rootBranch).getByRole('list', {
        name: `${deepFirstGin.name} subcategories`,
      });
      const secondBranch = within(firstBranch).getByRole('list', {
        name: `${deepSecondGin.name} subcategories`,
      });
      expect(rootBranch).toContainElement(firstLink);
      expect(firstBranch).toContainElement(secondLink);
      expect(secondBranch).toContainElement(
        within(hierarchy).getByText(deepLeafGin.name),
      );

      for (const link of [rootLink, firstLink, secondLink]) {
        expect(link).toHaveClass('min-w-0');
        expect(link).toHaveClass('wrap-anywhere');
      }
      // The current category closes its parent's branch with an L elbow.
      const currentRow = within(secondBranch).getByText(deepLeafGin.name).closest('li');
      const [rail] = currentRow!.querySelectorAll(':scope > span[aria-hidden="true"]');
      expect(rail).toHaveClass('h-6');
    });

    it('breaks a long unbreakable active category name mid-word inside its row', async () => {
      setupCategoryPage();
      await setupApp(await getCategoryPage(longNamedCategory.slug));

      const activeButton = within(hierarchyGroup()).getByRole('button', {
        name: `${longNamedCategory.name} ${testMembers.length} bottles`,
      });

      expect(within(activeButton).getByText(longNamedCategory.name)).toHaveClass(
        'wrap-anywhere',
      );
      expect(activeButton).toHaveClass('min-w-0');
    });

    it('grows the interactive active row to fit a long parenthesised name instead of spilling out of its box', async () => {
      setupCategoryPage();
      await setupApp(await getCategoryPage(longParenthesisedCategory.slug));

      const activeButton = within(hierarchyGroup()).getByRole('button', {
        name: `${longParenthesisedCategory.name} ${testMembers.length} bottles`,
      });

      // ui-sdk's drawer trigger defaults to a fixed 32px height and nowrap;
      // the wrapped name needs height auto and normal wrapping to stay inside.
      expect(activeButton).toHaveClass('h-auto');
      expect(activeButton).toHaveClass('whitespace-normal');
      expect(within(activeButton).getByText(longParenthesisedCategory.name)).toHaveClass(
        'wrap-anywhere',
      );
    });

    it('wraps a long subcategory name inside its tree row without pushing the count pill or chevron out', async () => {
      setupCategoryPage();
      vi.mocked(getDirectChildCategories).mockResolvedValue([longNamedChildCategory]);
      vi.mocked(getCategoryBottleCounts).mockResolvedValue(
        new Map([[longNamedChildCategory.slug, 4]]),
      );

      await setupApp(await getCategoryPage(longNamedCategory.slug));

      const childLink = within(hierarchyGroup()).getByRole('link', {
        name: `${longNamedChildCategory.name} 4`,
      });
      expect(childLink).toHaveClass('min-w-0');
      expect(childLink).toHaveClass('wrap-anywhere');
      expect(within(childLink).getByText(longNamedChildCategory.name)).toHaveClass(
        'wrap-anywhere',
      );
      expect(within(childLink).getByText('4')).toHaveClass('shrink-0');
      for (const icon of childLink.querySelectorAll('svg')) {
        expect(icon).toHaveClass('shrink-0');
      }
    });

    it('wraps a long taxonomy name in the header and a long equivalent pill inside the card', async () => {
      setupCategoryPage();
      const longTaxonomy = {
        name: 'Long taxonomic system of rum classes',
        slug: 'test-long-taxonomy',
      };
      const longMapped = category('Slowly macerated wild botanical eau-de-vie');
      vi.mocked(getCategoryTaxonomies).mockResolvedValue([longTaxonomy]);
      vi.mocked(getMappedCategories).mockResolvedValue([
        { taxonomy: longTaxonomy, categories: [longMapped] },
      ]);

      await setupApp(await getCategoryPage(TEST_CATEGORY.slug));

      const hierarchy = hierarchyGroup();
      const taxonomyLink = within(hierarchy).getByRole('link', {
        name: longTaxonomy.name,
      });
      expect(taxonomyLink).toHaveClass('min-w-0');
      expect(taxonomyLink).toHaveClass('wrap-anywhere');
      expect(within(taxonomyLink).getByText(longTaxonomy.name)).toHaveClass(
        'wrap-anywhere',
      );

      const mappedLink = within(hierarchy).getByRole('link', {
        name: longMapped.name,
      });
      expect(mappedLink).toHaveClass('max-w-full');
      expect(mappedLink).toHaveClass('wrap-anywhere');
      expect(within(hierarchy).getByText(`${longTaxonomy.name} equivalent`)).toHaveClass(
        'wrap-anywhere',
      );
    });

    it('marks the category itself, with its bottle count', async () => {
      setupCategoryPage();
      await setupApp(await getCategoryPage(TEST_CATEGORY.slug));

      const hierarchy = hierarchyGroup();
      expect(within(hierarchy).getByText(TEST_CATEGORY.name)).toBeInTheDocument();
      expect(
        within(hierarchy).getByText(`${testMembers.length} bottles`),
      ).toBeInTheDocument();
    });

    it('lists the direct subcategories, with the bottles each classifies', async () => {
      setupCategoryPage();
      vi.mocked(getDirectChildCategories).mockResolvedValue(childCategories);
      // The counts the data layer gives each child category — its own
      // bottles and its child categories' (getIngredientsForCategory).
      const childBottleCounts = new Map([
        [childCategories[0]!.slug, 7],
        [childCategories[1]!.slug, 0],
      ]);
      vi.mocked(getCategoryBottleCounts).mockResolvedValue(childBottleCounts);

      await setupApp(await getCategoryPage(TEST_CATEGORY.slug));

      for (const childCategory of childCategories) {
        const count = childBottleCounts.get(childCategory.slug) ?? 0;
        expect(
          within(hierarchyGroup()).getByRole('link', {
            name: `${childCategory.name} ${count}`,
          }),
        ).toHaveAttribute('href', getCategoryUrl(childCategory));
      }
    });

    it('displays every direct subcategory inline in alphabetical order with no drawer', async () => {
      setupCategoryPage();
      const broadChildren = [
        category('Test broad child 3'),
        category('Test broad child 7'),
        category('Test broad child 1'),
        category('Test broad child 6'),
        category('Test broad child 2'),
        category('Test broad child 5'),
        category('Test broad child 4'),
      ];
      // Counts rise with the child number (so count order reverses alphabetical
      // order), proving the list sorts alphabetically rather than by bottle count.
      const countOf = (child: Category) => Number(child.name.slice(-1));
      vi.mocked(getDirectChildCategories).mockResolvedValue(broadChildren);
      vi.mocked(getCategoryBottleCounts).mockResolvedValue(
        new Map(broadChildren.map((child) => [child.slug, countOf(child)])),
      );

      await setupApp(await getCategoryPage(TEST_CATEGORY.slug));

      const hierarchy = hierarchyGroup();
      const sorted = broadChildren.toSorted((a, b) => a.name.localeCompare(b.name));

      const childLinks = sorted.map((child) =>
        within(hierarchy).getByRole('link', {
          name: `${child.name} ${countOf(child)}`,
        }),
      );
      expect(childLinks.map((link) => link.getAttribute('href'))).toEqual(
        sorted.map((child) => getCategoryUrl(child)),
      );
      for (const [index, link] of childLinks.entries()) {
        if (index === 0) continue;
        expect(
          childLinks[index - 1]!.compareDocumentPosition(link) &
            Node.DOCUMENT_POSITION_FOLLOWING,
        ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
      }
      expect(
        within(hierarchy).queryByRole('button', { name: /direct subcategories/i }),
      ).not.toBeInTheDocument();
    });

    it('orders taxonomy-node direct subcategories in their taxonomy JSON node order with loose children trailing alphabetically', async () => {
      setupCategoryPage();
      const nodeZeta = category('Test zeta style');
      const nodeAlpha = category('Test alpha style');
      const nodeMid = category('Test mid style');
      const looseBeta = category('Test loose beta');
      const looseAlpha = category('Test loose alpha');

      vi.mocked(getTaxonomies).mockResolvedValue([
        {
          name: 'Test authored taxonomy',
          slug: 'test-authored-taxonomy',
          refs: [],
          nodes: [
            { name: nodeZeta.name, slug: nodeZeta.slug, categoryType: 'spirit' },
            { name: nodeMid.name, slug: nodeMid.slug, categoryType: 'spirit' },
            { name: nodeAlpha.name, slug: nodeAlpha.slug, categoryType: 'spirit' },
          ],
        },
      ]);
      vi.mocked(getDirectChildCategories).mockResolvedValue([
        nodeAlpha,
        looseBeta,
        nodeMid,
        looseAlpha,
        nodeZeta,
      ]);
      vi.mocked(getTaxonomyNodeOrder).mockResolvedValue(
        new Map([
          [nodeZeta.slug, 0],
          [nodeMid.slug, 1],
          [nodeAlpha.slug, 2],
        ]),
      );
      vi.mocked(getCategoryBottleCounts).mockResolvedValue(
        new Map([
          [nodeZeta.slug, 1],
          [nodeMid.slug, 2],
          [nodeAlpha.slug, 9],
          [looseAlpha.slug, 20],
          [looseBeta.slug, 5],
        ]),
      );

      await setupApp(await getCategoryPage(TEST_CATEGORY.slug));

      const childList = within(hierarchyGroup()).getByRole('list', {
        name: `${TEST_CATEGORY.name} subcategories`,
      });
      const hrefs = within(childList)
        .getAllByRole('link')
        .map((link) => link.getAttribute('href'));

      expect(hrefs).toEqual([
        getCategoryUrl(nodeZeta),
        getCategoryUrl(nodeMid),
        getCategoryUrl(nodeAlpha),
        getCategoryUrl(looseAlpha),
        getCategoryUrl(looseBeta),
      ]);
    });

    it('links every taxonomy the category belongs to, each at its own guide on the cover page', async () => {
      setupCategoryPage();
      const taxonomy = {
        name: 'Test taxonomy',
        slug: 'test-taxonomy',
        covers: [rootGin.name],
        nodes: [],
        refs: [],
      };
      const otherTaxonomy = {
        name: 'Test Minimalist Tiki',
        slug: 'test-minimalist-tiki',
        covers: [rootGin.name],
        nodes: [],
        refs: [],
      };
      vi.mocked(getTaxonomies).mockResolvedValue([taxonomy, otherTaxonomy]);
      vi.mocked(getCategoryTaxonomies).mockResolvedValue([
        { name: taxonomy.name, slug: taxonomy.slug },
        { name: otherTaxonomy.name, slug: otherTaxonomy.slug },
      ]);
      vi.mocked(getCoveredCategories).mockResolvedValue([rootGin]);

      await setupApp(await getCategoryPage(TEST_CATEGORY.slug));

      // The cover draws both guides: each chip opens the one it names, not
      // the guide the cover happens to open on.
      expect(
        within(hierarchyGroup()).getByRole('link', { name: taxonomy.name }),
      ).toHaveAttribute('href', getCategoryUrl(rootGin, { guide: taxonomy }));
      expect(
        within(hierarchyGroup()).getByRole('link', { name: otherTaxonomy.name }),
      ).toHaveAttribute('href', getCategoryUrl(rootGin, { guide: otherTaxonomy }));
    });

    it('links no taxonomy for a loose category', async () => {
      setupCategoryPage();
      await setupApp(await getCategoryPage(TEST_CATEGORY.slug));

      const taxonomyHrefs = within(hierarchyGroup())
        .getAllByRole('link')
        .map((link) => link.getAttribute('href') ?? '')
        .filter((href) => href.startsWith('/taxonomy/'));
      expect(taxonomyHrefs).toEqual([]);
    });

    it('stacks both ancestor trails of a multi-parent category', async () => {
      setupCategoryPage();
      await setupApp(await getCategoryPage(MULTI_PARENT_CATEGORY.slug));

      const hierarchy = hierarchyGroup();
      const rootLink = within(hierarchy).getByRole('link', { name: rootGin.name });
      const parentLink = within(hierarchy).getByRole('link', {
        name: parentCategory.name,
      });
      const otherParentLink = within(hierarchy).getByRole('link', {
        name: otherParentCategory.name,
      });

      // The first trail runs root → parent; the second parent's trail follows.
      expect(
        rootLink.compareDocumentPosition(parentLink) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
      expect(
        parentLink.compareDocumentPosition(otherParentLink) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    });

    it('quiets an empty subcategory next to populated ones', async () => {
      setupCategoryPage();
      vi.mocked(getDirectChildCategories).mockResolvedValue(childCategories);
      vi.mocked(getCategoryBottleCounts).mockResolvedValue(
        new Map([
          [childCategories[0]!.slug, 7],
          [childCategories[1]!.slug, 0],
        ]),
      );

      await setupApp(await getCategoryPage(TEST_CATEGORY.slug));

      const hierarchy = hierarchyGroup();
      expect(within(hierarchy).getByText(childCategories[1]!.name)).toHaveClass(
        'text-foreground/55',
      );
      expect(within(hierarchy).getByText(childCategories[0]!.name)).not.toHaveClass(
        'text-foreground/55',
      );
    });

    it('keeps empty subcategories at full weight when none holds a bottle', async () => {
      setupCategoryPage();
      vi.mocked(getDirectChildCategories).mockResolvedValue(childCategories);
      vi.mocked(getCategoryBottleCounts).mockResolvedValue(
        new Map(childCategories.map((child) => [child.slug, 0])),
      );

      await setupApp(await getCategoryPage(TEST_CATEGORY.slug));

      const hierarchy = hierarchyGroup();
      for (const child of childCategories) {
        expect(within(hierarchy).getByText(child.name)).not.toHaveClass(
          'text-foreground/55',
        );
      }
    });

    it('opens the bottle drawer when clicking the active category row in the hierarchy card', async () => {
      setupCategoryPage();
      vi.mocked(getIngredientsForCategory).mockResolvedValue(bigMembers);
      vi.mocked(getDirectChildCategories).mockResolvedValue(childCategories);
      const { user } = await setupApp(await getCategoryPage(TEST_BIG_CATEGORY.slug));

      const hierarchy = hierarchyGroup();
      const activeButton = within(hierarchy).getByRole('button', {
        name: `${TEST_BIG_CATEGORY.name} ${bigMembers.length} bottles`,
      });
      await user.click(activeButton);

      const dialog = await screen.findByRole('dialog', {
        name: `${TEST_BIG_CATEGORY.name} bottles`,
      });
      expect(within(dialog).getAllByRole('link')).toHaveLength(bigMembers.length);
    });

    it('opens the bottle drawer from the active category row even on a small category', async () => {
      setupCategoryPage();
      const { user } = await setupApp(await getCategoryPage(TEST_CATEGORY.slug));

      const activeButton = within(hierarchyGroup()).getByRole('button', {
        name: `${TEST_CATEGORY.name} ${testMembers.length} bottles`,
      });
      await user.click(activeButton);

      const dialog = await screen.findByRole('dialog', {
        name: `${TEST_CATEGORY.name} bottles`,
      });
      expect(within(dialog).getAllByRole('link')).toHaveLength(testMembers.length);
    });

    it('renders the active category as non-interactive text when it holds zero bottles', async () => {
      setupCategoryPage();
      vi.mocked(getIngredientsForCategory).mockResolvedValue([]);
      await setupApp(await getCategoryPage(TEST_CATEGORY.slug));

      const hierarchy = hierarchyGroup();
      expect(within(hierarchy).getByText(TEST_CATEGORY.name)).toBeInTheDocument();
      expect(within(hierarchy).getByText('0 bottles')).toBeInTheDocument();
      expect(
        within(hierarchy).queryByRole('button', { name: new RegExp(TEST_CATEGORY.name) }),
      ).not.toBeInTheDocument();
    });

    it('draws the taxonomy covering a cover category in place of the hierarchy card', async () => {
      setupCategoryPage();
      vi.mocked(getTaxonomies).mockResolvedValue([coverTaxonomy]);
      vi.mocked(getCategoryTaxonomies).mockResolvedValue([
        { name: coverTaxonomy.name, slug: coverTaxonomy.slug },
      ]);
      vi.mocked(getCoveredCategories).mockResolvedValue([coverRum]);
      vi.mocked(getDirectChildCategories).mockResolvedValue(childCategories);

      await setupApp(await getCategoryPage(coverRum.slug));

      const section = screen.getByRole('region', { name: `${coverRum.name} styles` });
      expect(section).toHaveTextContent(coverRum.description ?? '');
      expect(section).toHaveTextContent(coverTaxonomy.description);
      expect(section).toHaveTextContent('Styles');
      expect(section).toHaveTextContent(`${testMembers.length} bottles`);
      expect(section).toHaveClass('surface', 'rounded-[20px_8px_20px_8px]');
      expect(section).not.toHaveAttribute('data-slot', 'card');
      expect(screen.getAllByText(coverRum.description ?? '')).toHaveLength(1);

      expect(section).toHaveTextContent('Test cover molasses rums');
      expect(
        within(section).getByRole('link', { name: /Test cover aged rum/ }),
      ).toHaveAttribute('href', getCategoryUrl(coverAged));
      expect(section).toHaveTextContent('Test cover fresh cane rums');

      // No hierarchy card, no cover list: the tree is the classification.
      expect(screen.queryByRole('group', { name: 'Hierarchy' })).not.toBeInTheDocument();
      expect(
        screen.queryByRole('group', { name: 'Taxonomy systems' }),
      ).not.toBeInTheDocument();
      // The section header names the page it is on: no link back to itself.
      expect(
        within(section).queryByRole('link', { name: coverRum.name }),
      ).not.toBeInTheDocument();
    });

    it('switches between the two classifications covering the spirit', async () => {
      setupCategoryPage();
      vi.mocked(getTaxonomies).mockResolvedValue([coverTaxonomy, tikiTaxonomy]);
      vi.mocked(getCategoryTaxonomies).mockResolvedValue([
        { name: tikiTaxonomy.name, slug: tikiTaxonomy.slug },
        { name: coverTaxonomy.name, slug: coverTaxonomy.slug },
      ]);
      vi.mocked(getCoveredCategories).mockResolvedValue([coverRum]);

      const { user } = await setupApp(await getCategoryPage(coverRum.slug));

      const switcher = screen.getByRole('tablist', {
        name: `${coverRum.name} classification`,
      });
      // Alphabetical by name: Minimalist Tiki leads, so it is the guide the
      // page opens on when the URL names none.
      expect(
        within(switcher)
          .getAllByRole('tab')
          .map((tab) => tab.textContent),
      ).toEqual([tikiTaxonomy.name, coverTaxonomy.name]);
      expect(screen.queryByText('Classified two ways')).not.toBeInTheDocument();
      expect(screen.getByRole('tab', { name: tikiTaxonomy.name })).toHaveAttribute(
        'aria-selected',
        'true',
      );
      expect(screen.getByText(tikiTaxonomy.description)).toBeInTheDocument();
      expect(
        screen.getByRole('link', { name: /Test cover agricole/ }),
      ).toBeInTheDocument();
      expect(
        screen.queryByRole('link', { name: /Test cover molasses rums/ }),
      ).not.toBeInTheDocument();
      expect(screen.queryByText(coverTaxonomy.description)).not.toBeVisible();
      // Each guide carries its own sources.
      expect(
        within(screen.getByRole('tabpanel', { name: tikiTaxonomy.name })).getByRole(
          'link',
          { name: 'Test tiki article' },
        ),
      ).toHaveAttribute('href', tikiTaxonomy.refs[0]?.url);

      await user.click(screen.getByRole('tab', { name: coverTaxonomy.name }));

      expect(screen.getByText(coverTaxonomy.description)).toBeVisible();
      expect(
        screen.getByRole('link', { name: /Test cover molasses rums/ }),
      ).toHaveAttribute('href', getCategoryUrl(coverMolasses));
      expect(screen.queryByText(tikiTaxonomy.description)).not.toBeVisible();

      await user.keyboard('{ArrowLeft}');
      expect(screen.getByRole('tab', { name: tikiTaxonomy.name })).toHaveFocus();
      expect(screen.getByRole('tabpanel', { name: tikiTaxonomy.name })).toBeVisible();
      expect(screen.getByRole('tabpanel', { name: tikiTaxonomy.name })).toHaveClass(
        'text-base',
      );
      expect(screen.getByText(coverTaxonomy.description)).not.toBeVisible();
      expect(
        screen.queryByRole('link', { name: /Test cover molasses rums/ }),
      ).not.toBeInTheDocument();
      await user.keyboard('{End}');
      expect(screen.getByRole('tab', { name: coverTaxonomy.name })).toHaveFocus();
      await user.keyboard('{Home}');
      expect(screen.getByRole('tab', { name: tikiTaxonomy.name })).toHaveFocus();

      const agent = createAgent();
      const components = agent
        .snapshot()
        .filter(
          (entry) =>
            !entry.offPage && entry.component !== 'closed' && entry.component !== 'more',
        );
      const unnamed = components.filter((entry) => !entry.label);
      expect(unnamed.map((entry) => `${entry.component} ${entry.ref}`)).toEqual([]);
      expect(components.map((entry) => entry.label)).toContain(
        `${coverRum.name} classification`,
      );
      const tabs = components.find(
        (entry) => entry.label === `${coverRum.name} classification`,
      );
      const choice = tabs?.items?.find((item) => item.label === coverTaxonomy.name);
      expect(choice).toBeDefined();
      const result = await agent.act({
        steps: [
          {
            ref: `${coverRum.name} classification`,
            action: 'setValue',
            args: [choice?.value],
          },
        ],
      });
      expect(result.ok, result.error?.message).toBe(true);
      expect(screen.getByRole('tabpanel', { name: coverTaxonomy.name })).toBeVisible();
    });

    it('opens on the guide the URL names, so the taxonomy list deep links one', async () => {
      setupCategoryPage();
      vi.mocked(getTaxonomies).mockResolvedValue([coverTaxonomy, tikiTaxonomy]);
      vi.mocked(getCoveredCategories).mockResolvedValue([coverRum]);
      // The listing's row for the second guide: the cover's default would
      // have shown Minimalist Tiki.
      mockRouter.setCurrentUrl(`${getCategoryUrl(coverRum)}?guide=${coverTaxonomy.slug}`);

      await setupApp(await getCategoryPage(coverRum.slug));

      expect(
        await screen.findByRole('tab', { name: coverTaxonomy.name, selected: true }),
      ).toBeInTheDocument();
      expect(screen.getByRole('tabpanel', { name: coverTaxonomy.name })).toBeVisible();
      expect(screen.getByText(coverTaxonomy.description)).toBeVisible();
      expect(screen.getByText(tikiTaxonomy.description)).not.toBeVisible();
    });

    it('opens on the default guide when the URL names one this cover draws no guide for', async () => {
      setupCategoryPage();
      vi.mocked(getTaxonomies).mockResolvedValue([coverTaxonomy, tikiTaxonomy]);
      vi.mocked(getCoveredCategories).mockResolvedValue([coverRum]);
      mockRouter.setCurrentUrl(`${getCategoryUrl(coverRum)}?guide=no-such-guide`);

      await setupApp(await getCategoryPage(coverRum.slug));

      expect(
        await screen.findByRole('tab', { name: tikiTaxonomy.name, selected: true }),
      ).toBeInTheDocument();
      expect(screen.getByRole('tabpanel', { name: tikiTaxonomy.name })).toBeVisible();
    });

    it('sets the taxonomy intro and the category description at the same size', async () => {
      setupCategoryPage();
      vi.mocked(getTaxonomies).mockResolvedValue([coverTaxonomy]);
      vi.mocked(getCoveredCategories).mockResolvedValue([coverRum]);

      await setupApp(await getCategoryPage(coverRum.slug));

      const description = screen.getByText(coverRumDescription);
      const intro = screen.getByText(coverTaxonomy.description);
      const sizeOf = (element: HTMLElement) =>
        element.className
          .split(' ')
          .find((token) => /^text-(xs|sm|base|lg|xl)$/.test(token));

      expect(sizeOf(intro)).toBe(sizeOf(description));
      expect(sizeOf(description)).toBe('text-base');
    });

    it('gives parent and leaf styles the same quiet box and count treatment', async () => {
      setupCategoryPage();
      vi.mocked(getTaxonomies).mockResolvedValue([coverTaxonomy]);
      vi.mocked(getCoveredCategories).mockResolvedValue([coverRum]);
      vi.mocked(getTaxonomyNodeCounts).mockResolvedValue(
        new Map([
          [coverMolasses.slug, 3],
          [coverAged.slug, 2],
          [coverFreshCane.slug, 1],
        ]),
      );

      await setupApp(await getCategoryPage(coverRum.slug));

      const styles = screen.getByRole('region', { name: `${coverRum.name} styles` });
      const parent = within(styles).getByRole('link', {
        name: /Test cover molasses rums/,
      });
      const leaf = within(styles).getByRole('link', { name: /Test cover aged rum/ });
      expect(parent.className).toBe(leaf.className);
      expect(parent).toHaveClass(
        'border-border/70',
        'from-transparent',
        'to-transparent',
      );
      expect(within(parent).getByText('3')).toHaveClass('text-muted-foreground');
      expect(within(leaf).getByText('2')).toHaveClass('text-muted-foreground');
    });

    it('draws a cover without a description directly from its styles header', async () => {
      setupCategoryPage();
      vi.mocked(getTaxonomies).mockResolvedValue([agaveTaxonomy]);
      vi.mocked(getCoveredCategories).mockResolvedValue([coverRum, coverWhiskey]);

      await setupApp(await getCategoryPage(coverWhiskey.slug));

      const styles = screen.getByRole('region', { name: `${coverWhiskey.name} styles` });
      expect(styles).toHaveTextContent('Styles');
      expect(styles).toHaveTextContent(agaveTaxonomy.description);
      expect(
        within(styles).getByRole('link', { name: /Test cover bourbon/ }),
      ).toHaveAttribute('href', getCategoryUrl(coverBourbon));
      expect(screen.queryByRole('tablist')).not.toBeInTheDocument();
    });

    it('draws only the section its own cover roots of a taxonomy spanning two covers', async () => {
      setupCategoryPage();
      vi.mocked(getTaxonomies).mockResolvedValue([agaveTaxonomy]);
      vi.mocked(getCoveredCategories).mockResolvedValue([coverRum, coverWhiskey]);

      await setupApp(await getCategoryPage(coverRum.slug));

      const section = screen.getByRole('region', { name: `${coverRum.name} styles` });
      expect(
        within(section).getByRole('link', { name: /Test cover ancestral/ }),
      ).toHaveAttribute('href', getCategoryUrl(coverAncestral));
      expect(
        screen.queryByRole('link', { name: /Test cover bourbon/ }),
      ).not.toBeInTheDocument();
      // One guide: no switch to make.
      expect(screen.queryByRole('tablist')).not.toBeInTheDocument();
    });

    it('chips what the other taxonomy calls the category using singular/plural equivalent labels in source order', async () => {
      setupCategoryPage();
      const mappedStyle = category('Test mapped style');
      const otherMappedZebra = category('Test zebra mapped');
      const otherMappedAlpha = category('Test alpha mapped');
      vi.mocked(getMappedCategories).mockResolvedValue([
        {
          taxonomy: { name: 'Test Minimalist Tiki', slug: 'test-minimalist-tiki' },
          categories: [mappedStyle],
        },
        {
          taxonomy: { name: "Test Smuggler's Cove", slug: 'test-smugglers-cove' },
          categories: [otherMappedZebra, otherMappedAlpha],
        },
      ]);

      await setupApp(await getCategoryPage(TEST_CATEGORY.slug));

      const hierarchy = hierarchyGroup();
      expect(
        within(hierarchy).getByText('Test Minimalist Tiki equivalent'),
      ).toBeInTheDocument();
      expect(
        within(hierarchy).getByRole('link', { name: mappedStyle.name }),
      ).toHaveAttribute('href', getCategoryUrl(mappedStyle));
      expect(
        within(hierarchy).getByText("Test Smuggler's Cove equivalents"),
      ).toBeInTheDocument();
      const zebraLink = within(hierarchy).getByRole('link', {
        name: otherMappedZebra.name,
      });
      const alphaLink = within(hierarchy).getByRole('link', {
        name: otherMappedAlpha.name,
      });
      expect(zebraLink).toHaveAttribute('href', getCategoryUrl(otherMappedZebra));
      expect(alphaLink).toHaveAttribute('href', getCategoryUrl(otherMappedAlpha));
      expect(
        zebraLink.compareDocumentPosition(alphaLink) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    });

    /** The category page's hierarchy when its parents have siblings to show. */
    async function hierarchyWithSiblings(
      siblingGroups: Awaited<ReturnType<typeof getSiblingGroups>>,
    ) {
      vi.mocked(getSiblingGroups).mockResolvedValue(siblingGroups);
      await setupApp(await getCategoryPage(TEST_CATEGORY.slug));
      return hierarchyGroup();
    }

    it('renders inside a dedicated glass card distinct from the surface lists below', async () => {
      setupCategoryPage();
      await setupApp(await getCategoryPage(TEST_CATEGORY.slug));

      expect(hierarchyGroup()).toHaveAttribute('data-slot', 'card');
    });

    it('notes the path count when a category has multiple ancestor trails', async () => {
      setupCategoryPage();
      await setupApp(await getCategoryPage(MULTI_PARENT_CATEGORY.slug));

      expect(within(hierarchyGroup()).getByText(/2 paths/)).toBeInTheDocument();
    });

    it('shows a sibling box at the same level for a single sibling, linking to its parent', async () => {
      setupCategoryPage();
      const hierarchy = await hierarchyWithSiblings([
        { parent: parentCategory, siblingCount: 1 },
      ]);

      expect(
        within(hierarchy).getByRole('link', { name: '1 nearby style' }),
      ).toHaveAttribute('href', getCategoryUrl(parentCategory));
    });

    it('shows a sibling count box linking to the parent for multiple siblings', async () => {
      setupCategoryPage();
      const siblingCount = 12;
      const hierarchy = await hierarchyWithSiblings([
        { parent: parentCategory, siblingCount },
      ]);

      expect(
        within(hierarchy).getByRole('link', {
          name: `${siblingCount} nearby styles`,
        }),
      ).toHaveAttribute('href', getCategoryUrl(parentCategory));
    });

    it('names each parent when a multi-parent category has multiple sibling groups', async () => {
      setupCategoryPage();
      const broadCount = 12;
      const hierarchy = await hierarchyWithSiblings([
        { parent: parentCategory, siblingCount: 1 },
        { parent: otherParentCategory, siblingCount: broadCount },
      ]);

      expect(
        within(hierarchy).getByRole('link', {
          name: `1 nearby style under ${parentCategory.name}`,
        }),
      ).toHaveAttribute('href', getCategoryUrl(parentCategory));
      expect(
        within(hierarchy).getByRole('link', {
          name: `${broadCount} nearby styles under ${otherParentCategory.name}`,
        }),
      ).toHaveAttribute('href', getCategoryUrl(otherParentCategory));
    });

    it('renders no hierarchy block for a category with no lineage at all', async () => {
      setupCategoryPage();
      await setupApp(await getCategoryPage(TEST_BIG_CATEGORY.slug));

      expect(screen.queryByRole('group', { name: 'Hierarchy' })).not.toBeInTheDocument();
    });

    it('sits between the description card and the member list', async () => {
      setupCategoryPage();
      await setupApp(await getCategoryPage(TEST_CATEGORY.slug));

      const description = screen.getByText(testCategory.description!);
      const hierarchy = hierarchyGroup();
      const membersGroup = screen.getByRole('group', {
        name: `Examples of ${TEST_CATEGORY.name}`,
      });
      expect(
        description.compareDocumentPosition(hierarchy) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
      expect(
        hierarchy.compareDocumentPosition(membersGroup) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    });

    it('sets a plain category description at the cover description size', async () => {
      setupCategoryPage();
      await setupApp(await getCategoryPage(TEST_CATEGORY.slug));

      // The card's own content block is text-sm; DescriptionCard's paragraph
      // reads at the size the cover card gives the same field.
      const description = screen.getByText(testCategory.description!);
      expect(description).toHaveClass('text-base', 'leading-snug');
    });
  });

  describe('preferred taxonomy', () => {
    /** The hierarchy block's group: the page's lineage lives there. */
    function hierarchyGroup() {
      return screen.getByRole('group', { name: 'Hierarchy' });
    }

    it('opens the cover on the guide of the reader’s preferred taxonomy, its tab bookmarked', async () => {
      setupCategoryPage();
      vi.mocked(getTaxonomies).mockResolvedValue([coverTaxonomy, tikiTaxonomy]);
      vi.mocked(getCoveredCategories).mockResolvedValue([coverRum]);
      localStorage.setItem('preferred-taxonomy', coverTaxonomy.slug);
      onTestFinished(() => {
        localStorage.clear();
      });

      await setupApp(await getCategoryPage(coverRum.slug));

      // Minimalist Tiki leads the tabs alphabetically, but the preference
      // opens the page on Smuggler's Cove and marks that tab.
      expect(
        screen.getByRole('tab', {
          name: `${coverTaxonomy.name} (preferred taxonomy)`,
          selected: true,
        }),
      ).toBeInTheDocument();
      expect(screen.getByText(coverTaxonomy.description)).toBeVisible();
      expect(screen.getByText(tikiTaxonomy.description)).not.toBeVisible();
      expect(
        screen.getByRole('tab', { name: tikiTaxonomy.name, selected: false }),
      ).toBeInTheDocument();
    });

    it('leads the equivalents with the reader’s preferred taxonomy', async () => {
      setupCategoryPage();
      const firstTaxonomy = { name: 'Test first taxonomy', slug: 'test-first-taxonomy' };
      const secondTaxonomy = {
        name: 'Test second taxonomy',
        slug: 'test-second-taxonomy',
      };
      vi.mocked(getCategoryTaxonomies).mockResolvedValue([firstTaxonomy, secondTaxonomy]);
      vi.mocked(getMappedCategories).mockResolvedValue([
        { taxonomy: firstTaxonomy, categories: [category('Test first mapped style')] },
        { taxonomy: secondTaxonomy, categories: [category('Test second mapped style')] },
      ]);
      localStorage.setItem('preferred-taxonomy', secondTaxonomy.slug);
      onTestFinished(() => {
        localStorage.clear();
      });

      await setupApp(await getCategoryPage(TEST_CATEGORY.slug));

      const hierarchy = hierarchyGroup();
      const secondLabel = within(hierarchy).getByText(
        `${secondTaxonomy.name} equivalent`,
      );
      const firstLabel = within(hierarchy).getByText(`${firstTaxonomy.name} equivalent`);
      expect(
        secondLabel.compareDocumentPosition(firstLabel) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);

      // The header's taxonomy links lead with it too.
      const secondLink = within(hierarchy).getByRole('link', {
        name: secondTaxonomy.name,
      });
      const firstLink = within(hierarchy).getByRole('link', { name: firstTaxonomy.name });
      expect(
        secondLink.compareDocumentPosition(firstLink) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    });

    it('marks the hierarchy rows of the reader’s preferred taxonomy in gold', async () => {
      setupCategoryPage();
      const preferredTaxonomy = {
        name: 'Test preferred taxonomy',
        slug: 'test-preferred-taxonomy',
      };
      // Every row but the second child belongs to the preferred taxonomy.
      const otherTaxonomy = { name: 'Test other taxonomy', slug: 'test-other-taxonomy' };
      vi.mocked(getCategoryTaxonomies).mockImplementation(async (target) =>
        target.slug === childCategories[1]!.slug ? [otherTaxonomy] : [preferredTaxonomy],
      );
      vi.mocked(getDirectChildCategories).mockResolvedValue(childCategories);
      vi.mocked(getCategoryBottleCounts).mockResolvedValue(
        new Map([[childCategories[0]!.slug, 4]]),
      );
      localStorage.setItem('preferred-taxonomy', preferredTaxonomy.slug);
      onTestFinished(() => {
        localStorage.clear();
      });

      await setupApp(await getCategoryPage(TEST_CATEGORY.slug));

      const hierarchy = hierarchyGroup();
      const ancestorLink = within(hierarchy).getByRole('link', {
        name: `${parentCategory.name} (preferred taxonomy)`,
      });
      expect(ancestorLink).toHaveClass('border-secondary/40');
      const childLink = within(hierarchy).getByRole('link', {
        name: `${childCategories[0]!.name} (preferred taxonomy) 4`,
      });
      expect(childLink).toHaveClass('border-secondary/40');
      // The row outside the preferred taxonomy keeps its quiet frame and no
      // bookmark.
      const otherChild = within(hierarchy).getByRole('link', {
        name: `${childCategories[1]!.name} 0`,
      });
      expect(otherChild).not.toHaveClass('border-secondary/40');
      expect(otherChild).not.toHaveTextContent('(preferred taxonomy)');
      // Both ancestors, the first child and the current category carry the
      // bookmark; the current box keeps its jade frame over the gold.
      expect(within(hierarchy).getAllByText('(preferred taxonomy)')).toHaveLength(
        [rootGin, parentCategory, childCategories[0], testCategory].length,
      );
    });
  });

  describe('basic rendering', () => {
    it('links the fix card to the taxonomy file of a node-defined category', async () => {
      setupCategoryPage();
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
      setupCategoryPage();
      await setupApp(await getCategoryPage(TEST_CATEGORY.slug));

      expect(screen.getByRole('link', { name: 'Fix it over here!' })).toHaveAttribute(
        'href',
        getCategoryEditUrl(testCategory),
      );
      expect(getCategoryEditUrl(testCategory)).toMatch(
        /packages\/data\/data\/categories\/test-gin\.json$/,
      );
    });

    it('renders example ingredients for the category', async () => {
      setupCategoryPage();
      await setupApp(await getCategoryPage(TEST_CATEGORY.slug));

      expect(
        screen.getByRole('group', { name: `Examples of ${TEST_CATEGORY.name}` }),
      ).toBeInTheDocument();

      // A member bottle with its recipe count: the count trails the name in
      // the row's accessible name.
      const [mostUsed] = testMembers.toSorted(byFixtureCount(testMemberCounts));
      const count = testMemberCounts.get(mostUsed!.slug) ?? 0;
      expect(
        screen.getByRole('link', { name: `${mostUsed!.name} ${count}` }),
      ).toBeInTheDocument();
    });

    it('labels the member list counts as recipes', async () => {
      setupCategoryPage();
      await setupApp(await getCategoryPage(TEST_CATEGORY.slug));

      // The hierarchy block above counts bottles; the member list's numbers
      // are recipes, and its subheader says so.
      const membersGroup = screen.getByRole('group', {
        name: `Examples of ${TEST_CATEGORY.name}`,
      });
      expect(within(membersGroup).getByText('recipes')).toBeInTheDocument();
    });

    it('renders search header with title', async () => {
      setupCategoryPage();
      await setupApp(await getCategoryPage(TEST_CATEGORY.slug));

      expect(
        screen.getByRole('heading', { level: 1, name: TEST_CATEGORY.name }),
      ).toBeInTheDocument();
      expect(screen.getByRole('searchbox')).toBeInTheDocument();
    });
  });

  describe('recipe list', () => {
    it('renders recipes using the category with header', async () => {
      setupCategoryPage();
      await setupApp(await getCategoryPage(TEST_CATEGORY.slug));

      // setupApp flushes the catalog load: the rows and header are already there.
      expect(
        screen.getByRole('group', { name: `Recipes using ${TEST_CATEGORY.name}` }),
      ).toBeInTheDocument();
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
      setupCategoryPage();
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
      setupCategoryPage();
      const { user } = await setupApp(await getCategoryPage(TEST_CATEGORY.slug));

      const input = screen.getByRole('searchbox');
      await user.type(input, 'one');

      const resultList = screen.getByRole('list');
      expect(resultList).toHaveTextContent(testRecipeOne.name);
      expect(resultList).not.toHaveTextContent(testRecipeTwo.name);
    });

    it('URL updates with search param', async () => {
      setupCategoryPage();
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
      setupCategoryPage();
      const { user } = await setupApp(await getCategoryPage(TEST_CATEGORY.slug));

      await searchNoMatches(user);

      expect(
        screen.getByRole('heading', { name: 'No results found' }),
      ).toBeInTheDocument();
      expect(
        screen.getByRole('link', { name: /search all recipes/i }),
      ).toBeInTheDocument();
    });

    it('hides the hierarchy block when searching', async () => {
      setupCategoryPage();
      const { user } = await setupApp(await getCategoryPage(TEST_CATEGORY.slug));

      // The lineage block is visible initially
      expect(screen.getByRole('group', { name: 'Hierarchy' })).toBeInTheDocument();

      const input = screen.getByRole('searchbox');
      await user.type(input, 'one');

      // The lineage block is hidden during search
      expect(screen.queryByRole('group', { name: 'Hierarchy' })).not.toBeInTheDocument();
    });

    it('hides ingredient members list when searching', async () => {
      setupCategoryPage();
      const { user } = await setupApp(await getCategoryPage(TEST_CATEGORY.slug));

      // Members list is visible initially
      expect(
        screen.getByRole('group', { name: `Examples of ${TEST_CATEGORY.name}` }),
      ).toBeInTheDocument();

      const input = screen.getByRole('searchbox');
      await user.type(input, 'one');

      // Members list is hidden during search
      expect(
        screen.queryByRole('group', { name: `Examples of ${TEST_CATEGORY.name}` }),
      ).not.toBeInTheDocument();
    });

    it('loads with search term from URL', async () => {
      setupCategoryPage();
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
      setupCategoryPage();
      mockRouter.setCurrentUrl('?search=one');
      const { user } = await setupApp(await getCategoryPage(TEST_CATEGORY.slug));

      // Initially filtered — the hierarchy block and members are hidden
      expect(screen.queryByRole('group', { name: 'Hierarchy' })).not.toBeInTheDocument();
      expect(
        screen.queryByRole('group', { name: `Examples of ${TEST_CATEGORY.name}` }),
      ).not.toBeInTheDocument();

      // Clear the search
      const clearButton = screen.getByRole('button', { name: /clear/i });
      await user.click(clearButton);

      // All content is visible again
      expect(screen.getByRole('group', { name: 'Hierarchy' })).toBeInTheDocument();
      expect(
        screen.getByRole('group', { name: `Examples of ${TEST_CATEGORY.name}` }),
      ).toBeInTheDocument();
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

    // One more recipe than a page bakes (10 rows): the catalog still has rows
    // left to fetch when it lands.
    const longCatalogRecipes = Array.from({ length: 11 }, (_, index) =>
      catalogRecipe(`Catalog Recipe ${index + 1}`),
    );

    const catalog = buildCatalog([
      {
        key: `category/${testCategory.slug}`,
        recipes: catalogRecipes,
        pickQuantity: () => undefined,
      },
    ]);

    /** The recipe rows' list group, however many other lists the page shows. */
    function getRecipeList(): HTMLElement {
      return screen.getByRole('group', { name: `Recipes using ${TEST_CATEGORY.name}` });
    }

    /** The catalog-driven rows, on top of the file-wide page setup. */
    function setupCatalogRecipes(): void {
      setupCategoryPage();
      vi.mocked(getRecipeByCategory).mockResolvedValue(catalogRecipes);
    }

    it('shows the loading state before the catalog lands', async () => {
      setupCatalogRecipes();
      sharedJsonServer.use(hangJson('/data/catalog.json'));

      await setupApp(await getCategoryPage(TEST_CATEGORY.slug));

      // The page bakes its first rows: the list reads as content before the
      // catalog lands, its region still marked busy.
      const list = getRecipeList();
      expect(list.closest('[aria-busy="true"]')).not.toBeNull();
      expect(list).toHaveTextContent('Alpha Yeti');
    });

    it('renders the full list from the catalog once loaded', async () => {
      setupCatalogRecipes();
      sharedJsonServer.use(serveJson('/data/catalog.json', catalog));

      await setupApp(await getCategoryPage(TEST_CATEGORY.slug));

      const list = getRecipeList();
      expect(list).toHaveTextContent('Zebra Tail');
      expect(list).toHaveTextContent('Alpha Yeti');
    });

    it('shows the loading state while searching, not a false no-results', async () => {
      setupCatalogRecipes();
      sharedJsonServer.use(hangJson('/data/catalog.json'));
      mockRouter.setCurrentUrl('?search=zebra');

      await setupApp(await getCategoryPage(TEST_CATEGORY.slug));

      // While the catalog loads, a search shows the loading state — the
      // full list it must match is not there yet — never "No results found".
      expect(getRecipeList().closest('[aria-busy="true"]')).not.toBeNull();
      expect(
        screen.queryByRole('heading', { name: 'No results found' }),
      ).not.toBeInTheDocument();
    });

    it('offers a reload when a search outlives a failed catalog fetch', async () => {
      setupCatalogRecipes();
      vi.mocked(getRecipeByCategory).mockResolvedValue(longCatalogRecipes);
      sharedJsonServer.use(failJson('/data/catalog.json', 500));
      mockRouter.setCurrentUrl('?search=zebra');

      await setupApp(await getCategoryPage(TEST_CATEGORY.slug));

      // The reload affordance lives in the search branch too. setupApp's
      // flush settles the rejected load, so the failure state is already up.
      expect(
        screen.getByRole('heading', { name: 'Could not load the rest of the recipes' }),
      ).toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: /reload the page/i }),
      ).toBeInTheDocument();
    });

    it('offers a reload when the catalog fails to load', async () => {
      setupCatalogRecipes();
      vi.mocked(getRecipeByCategory).mockResolvedValue(longCatalogRecipes);
      sharedJsonServer.use(failJson('/data/catalog.json', 500));

      await setupApp(await getCategoryPage(TEST_CATEGORY.slug));

      // Ten rows stay on the page: the list is partial, not gone.
      expect(
        screen.getByRole('heading', { name: 'Could not load the rest of the recipes' }),
      ).toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: /reload the page/i }),
      ).toBeInTheDocument();
      expect(getRecipeList()).toHaveTextContent('Catalog Recipe 1');
    });

    it('keeps a whole baked list with no reload when the catalog fails', async () => {
      setupCatalogRecipes();
      sharedJsonServer.use(failJson('/data/catalog.json', 500));

      await setupApp(await getCategoryPage(TEST_CATEGORY.slug));

      // Every recipe the page has is already in the HTML: the failed fetch
      // loses the reader nothing, so the page asks for no reload.
      expect(getRecipeList()).toHaveTextContent('Zebra Tail');
      expect(getRecipeList()).toHaveTextContent('Alpha Yeti');
      expect(
        screen.queryByRole('button', { name: /reload the page/i }),
      ).not.toBeInTheDocument();
    });
  });

  describe('websites', () => {
    it('renders deduplicated website refs after videos', async () => {
      setupCategoryPage();
      const firstUrl = 'https://example.com/sc-rum-list';
      const secondUrl = 'https://example.com/inao-rhum-agricole';
      vi.mocked(getCategory).mockResolvedValueOnce({
        ...testCategory,
        refs: [
          { type: 'youtube', videoId: 'leadVideoId', channel: 'test-channel' },
          { type: 'youtube', videoId: 'extraVideoId', channel: 'test-channel' },
          { type: 'website', name: "Smuggler's Cove Rum List", url: firstUrl },
          { type: 'website', name: "Smuggler's Cove Rum List duplicate", url: firstUrl },
          { type: 'website', name: 'INAO Rhum Agricole', url: secondUrl },
        ],
      });

      await setupApp(await getCategoryPage(TEST_CATEGORY.slug));

      const otherVideos = screen.getByRole('heading', { name: 'Other videos' });
      const websiteHeading = screen.getByRole('heading', { name: 'Also documented at' });
      expect(
        otherVideos.compareDocumentPosition(websiteHeading) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);

      const firstLinks = screen.getAllByRole('link', { name: firstUrl });
      expect(firstLinks).toHaveLength(1);
      expect(firstLinks[0]).toHaveAttribute('href', firstUrl);
      expect(firstLinks[0]).toHaveTextContent("Smuggler's Cove Rum List");

      const secondLink = screen.getByRole('link', { name: secondUrl });
      expect(secondLink).toHaveAttribute('href', secondUrl);
      expect(secondLink).toHaveTextContent('INAO Rhum Agricole');
    });

    it('renders only WebsiteListCard with no empty video block when a category carries only website refs', async () => {
      setupCategoryPage();
      const websiteUrl = 'https://example.com/cane-pot-still-notes';
      vi.mocked(getCategory).mockResolvedValueOnce({
        ...testCategory,
        refs: [{ type: 'website', name: 'Thacher Rum List', url: websiteUrl }],
      });

      const { container } = await setupApp(await getCategoryPage(TEST_CATEGORY.slug));

      expect(
        screen.getByRole('heading', { name: 'Also documented at' }),
      ).toBeInTheDocument();
      const link = screen.getByRole('link', { name: websiteUrl });
      expect(link).toHaveAttribute('href', websiteUrl);
      expect(link).toHaveTextContent('Thacher Rum List');

      expect(container.querySelectorAll('lite-youtube')).toHaveLength(0);
      expect(
        screen.queryByRole('heading', { name: 'Other videos' }),
      ).not.toBeInTheDocument();
    });
  });

  describe('structured data', () => {
    it('emits the category as a CollectionPage whose ItemList is the member bottles the page links', async () => {
      setupCategoryPage();
      await setupApp(await getCategoryPage(TEST_CATEGORY.slug));

      const jsonLd = getJsonLdDocument('CollectionPage');

      expect(jsonLd).toMatchObject({
        '@context': 'https://schema.org',
        name: TEST_CATEGORY.name,
        url: `https://indexoti.ca${getCategoryUrl(testCategory)}/`,
        description: testCategory.description,
        isPartOf: {
          '@type': 'WebSite',
          '@id': 'https://indexoti.ca/#website',
          name: 'Indexotica',
          url: 'https://indexoti.ca/',
        },
      });

      // The items are the member bottles, in the page's own order: the most
      // used first, each at the very url its row links to.
      const membersGroup = screen.getByRole('group', {
        name: `Examples of ${testCategory.name}`,
      });
      const linkedHrefs = within(membersGroup)
        .getAllByRole('link')
        .map((link) => link.getAttribute('href'));

      expect(jsonLd.mainEntity).toEqual({
        '@type': 'ItemList',
        numberOfItems: testMembers.length,
        itemListElement: testMembers.map((member, index) => ({
          '@type': 'ListItem',
          position: index + 1,
          name: member.name,
          url: `https://indexoti.ca${getIngredientUrl(member)}/`,
        })),
      });
      expect(linkedHrefs).toEqual(testMembers.map((member) => getIngredientUrl(member)));
    });

    it('emits the styles a cover page draws as its ItemList, in the order the trees render them', async () => {
      setupCategoryPage();
      vi.mocked(getTaxonomies).mockResolvedValue([coverTaxonomy, tikiTaxonomy]);
      vi.mocked(getCoveredCategories).mockResolvedValue([coverRum]);

      await setupApp(await getCategoryPage(coverRum.slug));

      // One CollectionPage for the page — the taxonomy's own list is its
      // mainEntity, not a second node competing with the cover's.
      const jsonLd = getJsonLdDocument('CollectionPage');
      expect(jsonLd).toMatchObject({
        name: coverRum.name,
        url: `https://indexoti.ca${getCategoryUrl(coverRum)}/`,
        description: coverRum.description,
      });

      // Depth-first through the guide the page opens on (Minimalist Tiki, the
      // alphabetical first), then the other guide's: the page draws both.
      const styles = [coverAgricole, coverMolasses, coverAged, coverFreshCane];
      expect(jsonLd.mainEntity).toEqual({
        '@type': 'ItemList',
        numberOfItems: styles.length,
        itemListElement: styles.map((style, index) => ({
          '@type': 'ListItem',
          position: index + 1,
          name: style.name,
          url: `https://indexoti.ca${getCategoryUrl(style)}/`,
        })),
      });
      expect(getJsonLdDocuments().map((document_) => document_['@type'])).toEqual([
        'CollectionPage',
        'BreadcrumbList',
      ]);
    });

    it('emits a BreadcrumbList from the home page to the category', async () => {
      setupCategoryPage();
      await setupApp(await getCategoryPage(TEST_CATEGORY.slug));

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
            name: TEST_CATEGORY.name,
            item: `https://indexoti.ca${getCategoryUrl(testCategory)}/`,
          },
        ],
      });
    });

    it('leaves the description out of the collection page when the category has none', async () => {
      setupCategoryPage();
      await setupApp(await getCategoryPage(TEST_BIG_CATEGORY.slug));

      expect(getJsonLdDocument('CollectionPage')).not.toHaveProperty('description');
    });

    it('emits no ItemList when the category lists no bottle', async () => {
      setupCategoryPage();
      vi.mocked(getIngredientsForCategory).mockResolvedValue([]);

      await setupApp(await getCategoryPage(TEST_CATEGORY.slug));

      const jsonLd = getJsonLdDocument('CollectionPage');
      expect(jsonLd).not.toHaveProperty('mainEntity');
      expect(getJsonLdDocuments().map((document_) => document_['@type'])).toEqual([
        'CollectionPage',
        'BreadcrumbList',
      ]);
    });
  });
});
