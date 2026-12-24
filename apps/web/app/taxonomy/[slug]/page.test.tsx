import type { Category, RootIngredient, Taxonomy } from '@cocktails/data';
import { getCategory } from '@cocktails/data/categories';
import type * as CategoriesModule from '@cocktails/data/categories';
import {
  getIngredientRecipeCounts,
  getIngredientsForCategory,
  getIngredientsForTaxonomy,
} from '@cocktails/data/ingredients';
import type * as IngredientsModule from '@cocktails/data/ingredients';
import { getTaxonomy } from '@cocktails/data/taxonomies';
import type * as TaxonomiesModule from '@cocktails/data/taxonomies';
import { screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { getCategoryUrl, getIngredientUrl } from '#/modules/url';
import { byFixtureCount, category, shelf } from '#/testing/mockIngredient';
import { setupApp } from '#/vitest.setup';
import TaxonomyPage from './page';

vi.mock('@cocktails/data/categories', async (importOriginal) => ({
  ...(await importOriginal<typeof CategoriesModule>()),
  getCategory: vi.fn(),
}));
vi.mock('@cocktails/data/ingredients', async (importOriginal) => ({
  ...(await importOriginal<typeof IngredientsModule>()),
  getIngredientsForCategory: vi.fn(),
  getIngredientsForTaxonomy: vi.fn(),
  getIngredientRecipeCounts: vi.fn(),
}));
vi.mock('@cocktails/data/taxonomies', async (importOriginal) => ({
  ...(await importOriginal<typeof TaxonomiesModule>()),
  getTaxonomy: vi.fn(),
}));

/**
 * Every taxonomy, category, bottle and count on these pages is synthetic:
 * what the page renders — names, counts, orderings, links — is asserted
 * against the fixtures built in this file, never against the real data
 * corpus.
 */

// The taxonomy under test: two meta-categories under the Rum cover, each
// holding categories — the Smuggler's Cove shape.
const cover = category('Rum');
const molasses = category('Test molasses rums', { parents: [cover] });
const freshCane = category('Test fresh cane rums', { parents: [cover] });
const agedBlend = category('Test aged blend', { parents: [molasses] });
const columnStill = category('Test column still', { parents: [molasses] });
const agricole = category('Test agricole', { parents: [freshCane] });

const { substitutes: agedBlendMembers, counts: agedBlendCounts } = shelf(
  [
    ['Aged Blend First', 9],
    ['Aged Blend Second', 5],
    ['Aged Blend Third', 1],
  ],
  [agedBlend],
);
const { substitutes: columnStillMembers, counts: columnStillCounts } = shelf(
  [
    ['Column Still First', 8],
    ['Column Still Second', 3],
  ],
  [columnStill],
);
const { substitutes: agricoleMembers, counts: agricoleCounts } = shelf(
  [
    ['Agricole First', 7],
    ['Agricole Second', 6],
    ['Agricole Third', 2],
    ['Agricole Fourth', 0],
  ],
  [agricole],
);

// The meta-categories hold no bottle of their own, but their subtree does.
const taxonomyDescription = 'Test taxonomy description';
const taxonomy: Taxonomy = {
  name: 'Test taxonomy',
  slug: 'test-taxonomy',
  description: taxonomyDescription,
  covers: ['Rum'],
  nodes: [
    {
      name: molasses.name,
      categoryType: 'spirit',
      parents: ['Rum'],
      slug: molasses.slug,
    },
    {
      name: freshCane.name,
      categoryType: 'spirit',
      parents: ['Rum'],
      slug: freshCane.slug,
    },
    {
      name: agedBlend.name,
      categoryType: 'spirit',
      parents: [molasses.name],
      slug: agedBlend.slug,
    },
    {
      name: columnStill.name,
      categoryType: 'spirit',
      parents: [molasses.name],
      slug: columnStill.slug,
    },
    {
      name: agricole.name,
      categoryType: 'spirit',
      parents: [freshCane.name],
      slug: agricole.slug,
    },
  ],
};

// A flat taxonomy, the Minimalist Tiki shape: every style hangs straight off
// the cover, and none of them holds a bottle.
const flatStyleOne = category('Test flat style one', { parents: [cover] });
const flatStyleTwo = category('Test flat style two', { parents: [cover] });
const flatTaxonomy: Taxonomy = {
  name: 'Test flat taxonomy',
  slug: 'test-flat-taxonomy',
  covers: ['Rum'],
  nodes: [
    {
      name: flatStyleOne.name,
      categoryType: 'spirit',
      parents: ['Rum'],
      slug: flatStyleOne.slug,
    },
    {
      name: flatStyleTwo.name,
      categoryType: 'spirit',
      parents: ['Rum'],
      slug: flatStyleTwo.slug,
    },
  ],
};

const taxonomies = new Map([
  [taxonomy.slug, taxonomy],
  [flatTaxonomy.slug, flatTaxonomy],
]);

const categoriesBySlug = new Map(
  [molasses, freshCane, agedBlend, columnStill, agricole, flatStyleOne, flatStyleTwo].map(
    (entry) => [entry.slug, entry] as const,
  ),
);

const membersByCategory = new Map<string, RootIngredient[]>([
  // The data layer's getIngredientsForCategory adds the child categories'
  // members: a meta-category counts its whole subtree.
  [molasses.slug, [...agedBlendMembers, ...columnStillMembers]],
  [freshCane.slug, [...agricoleMembers]],
  [agedBlend.slug, agedBlendMembers],
  [columnStill.slug, columnStillMembers],
  [agricole.slug, agricoleMembers],
  [flatStyleOne.slug, []],
  [flatStyleTwo.slug, []],
]);

const recipeCounts = new Map<string, number>([
  ...agedBlendCounts,
  ...columnStillCounts,
  ...agricoleCounts,
]);

// Every bottle the taxonomy classifies: the union of its nodes' members,
// most-used first (the data layer's ordering, applied to the fixture counts).
const taxonomyMembers = [
  ...new Map(
    [...membersByCategory.values()]
      .flat()
      .map((member) => [member.slug, member] as const),
  ).values(),
].toSorted(byFixtureCount(recipeCounts));

vi.mocked(getTaxonomy).mockImplementation(async (slug) => {
  const found = taxonomies.get(slug);
  if (found === undefined) throw new Error(`no test taxonomy: ${slug}`);
  return found;
});

vi.mocked(getCategory).mockImplementation(async (slug) => {
  const found = categoriesBySlug.get(slug);
  if (found === undefined) throw new Error(`no test category: ${slug}`);
  return found;
});

vi.mocked(getIngredientsForCategory).mockImplementation(
  async (entry: Category) => membersByCategory.get(entry.slug) ?? [],
);

vi.mocked(getIngredientsForTaxonomy).mockImplementation(async (entry: Taxonomy) =>
  entry === taxonomy ? taxonomyMembers : [],
);

vi.mocked(getIngredientRecipeCounts).mockImplementation(async () => recipeCounts);

/** The page of one of the file's taxonomies. */
async function getTaxonomyPage(slug: string) {
  return TaxonomyPage({ params: Promise.resolve({ slug }) });
}

/** The row link a tree node renders: its name and its bottle count. */
function nodeLink(name: string, bottleCount: number) {
  return screen.getByRole('link', { name: `${name} ${bottleCount}` });
}

describe('TaxonomyPage', () => {
  describe('header and description', () => {
    it('renders the taxonomy name and description', async () => {
      await setupApp(await getTaxonomyPage(taxonomy.slug));

      expect(screen.getByText(taxonomy.name)).toBeInTheDocument();
      expect(screen.getByText(taxonomyDescription)).toBeInTheDocument();
    });
  });

  describe('hierarchy', () => {
    it('nests each category under its parent, counting the subtree bottles', async () => {
      await setupApp(await getTaxonomyPage(taxonomy.slug));

      // The meta-category counts every bottle of the categories under it.
      const molassesCount = agedBlendMembers.length + columnStillMembers.length;
      const molassesLink = nodeLink(molasses.name, molassesCount);
      expect(molassesLink).toHaveAttribute('href', getCategoryUrl(molasses));

      // Its child sits inside the meta-category's row, indented under it.
      const agedBlendLink = nodeLink(agedBlend.name, agedBlendMembers.length);
      expect(agedBlendLink).toHaveAttribute('href', getCategoryUrl(agedBlend));
      expect(molassesLink.closest('li')).toContainElement(agedBlendLink);
      expect(
        molassesLink.compareDocumentPosition(agedBlendLink) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();

      // The other meta-category brings its own branch.
      const freshCaneLink = nodeLink(freshCane.name, agricoleMembers.length);
      expect(freshCaneLink.closest('li')).toContainElement(
        nodeLink(agricole.name, agricoleMembers.length),
      );
      expect(molassesLink.closest('li')).not.toContainElement(freshCaneLink);
    });

    it('renders a flat taxonomy as a single level of rows', async () => {
      await setupApp(await getTaxonomyPage(flatTaxonomy.slug));

      // No bottles: every style counts zero, and each links to its category.
      for (const style of [flatStyleOne, flatStyleTwo]) {
        const link = nodeLink(style.name, 0);
        expect(link).toHaveAttribute('href', getCategoryUrl(style));
        expect(link.closest('li')).not.toContainElement(
          within(screen.getByRole('list')).getByRole('link', {
            name:
              style === flatStyleOne
                ? `${flatStyleTwo.name} 0`
                : `${flatStyleOne.name} 0`,
          }),
        );
      }
    });
  });

  describe('classified bottles', () => {
    it('lists the bottles the taxonomy classifies, most-used first', async () => {
      await setupApp(await getTaxonomyPage(taxonomy.slug));

      const membersGroup = screen.getByRole('group', {
        name: `Bottles ${taxonomy.name} classifies`,
      });

      // More than five bottles: three previews and a see-all row.
      expect(
        within(membersGroup).getByRole('button', {
          name: `See all ${taxonomyMembers.length} bottles`,
        }),
      ).toBeInTheDocument();

      const previewLinks = within(membersGroup).getAllByRole('link');
      expect(previewLinks).toHaveLength(3);
      expect(previewLinks.map((link) => link.getAttribute('href'))).toEqual(
        taxonomyMembers.slice(0, 3).map((member) => getIngredientUrl(member)),
      );
    });

    it('renders no bottles list when the taxonomy classifies none', async () => {
      await setupApp(await getTaxonomyPage(flatTaxonomy.slug));

      expect(
        screen.queryByRole('group', { name: `Bottles ${flatTaxonomy.name} classifies` }),
      ).not.toBeInTheDocument();
    });
  });
});
