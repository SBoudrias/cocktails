import type { Category, Taxonomy, TaxonomyRef } from '@cocktails/data';
import { getCategory, getCoveredCategories } from '@cocktails/data/categories';
import type * as CategoriesModule from '@cocktails/data/categories';
import { getTaxonomyNodeCounts } from '@cocktails/data/ingredients';
import type * as IngredientsModule from '@cocktails/data/ingredients';
import { getMappedTaxonomies, getTaxonomy } from '@cocktails/data/taxonomies';
import type * as TaxonomiesModule from '@cocktails/data/taxonomies';
import { screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { getCategoryUrl, getTaxonomyUrl } from '#/modules/url';
import { category, shelf } from '#/testing/mockIngredient';
import { setupApp } from '#/vitest.setup';
import TaxonomyPage from './page';

vi.mock('@cocktails/data/categories', async (importOriginal) => ({
  ...(await importOriginal<typeof CategoriesModule>()),
  getCategory: vi.fn(),
  getCoveredCategories: vi.fn(),
}));
vi.mock('@cocktails/data/ingredients', async (importOriginal) => ({
  ...(await importOriginal<typeof IngredientsModule>()),
  getTaxonomyNodeCounts: vi.fn(),
}));
vi.mock('@cocktails/data/taxonomies', async (importOriginal) => ({
  ...(await importOriginal<typeof TaxonomiesModule>()),
  getTaxonomy: vi.fn(),
  getMappedTaxonomies: vi.fn(),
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
const agedBlend = category('Test aged blend', {
  parents: [molasses],
  description: 'Test aged blend description',
});
const columnStill = category('Test column still', { parents: [molasses] });
const columnStillOverproof = category('Test column still overproof', {
  parents: [molasses],
});
const agricole = category('Test agricole', { parents: [freshCane] });

const { substitutes: agedBlendMembers } = shelf(
  [
    ['Aged Blend First', 9],
    ['Aged Blend Second', 5],
    ['Aged Blend Third', 1],
  ],
  [agedBlend],
);
const { substitutes: columnStillMembers } = shelf(
  [
    ['Column Still First', 8],
    ['Column Still Second', 3],
  ],
  [columnStill],
);
const { substitutes: agricoleMembers } = shelf(
  [
    ['Agricole First', 7],
    ['Agricole Second', 6],
    ['Agricole Third', 2],
    ['Agricole Fourth', 0],
  ],
  [agricole],
);

// The description runs past the clamp: the taxonomy page shows it behind a
// More toggle rather than pushing the hierarchy off the first screen.
const taxonomyDescription =
  "Test taxonomy description: the book's own categories, under the two meta-categories its chart divides them into, with the book's prose kept long enough that the page clamps it to a few lines behind a More toggle.";
const taxonomy: Taxonomy = {
  name: 'Test taxonomy',
  slug: 'test-taxonomy',
  description: taxonomyDescription,
  refs: [],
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
      name: columnStillOverproof.name,
      categoryType: 'spirit',
      parents: [molasses.name],
      slug: columnStillOverproof.slug,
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
  description: 'Test flat taxonomy description',
  refs: [],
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

// A taxonomy nested three levels deep — a shape no taxonomy in the data
// takes yet: its leaves step in inside their section's surface block.
const deepMeta = category('Test deep meta', { parents: [cover] });
const deepMid = category('Test deep mid', { parents: [deepMeta] });
const deepLeaf = category('Test deep leaf', { parents: [deepMid] });
const deepTaxonomy: Taxonomy = {
  name: 'Test deep taxonomy',
  slug: 'test-deep-taxonomy',
  refs: [],
  covers: ['Rum'],
  nodes: [
    {
      name: deepMeta.name,
      categoryType: 'spirit',
      parents: ['Rum'],
      slug: deepMeta.slug,
    },
    {
      name: deepMid.name,
      categoryType: 'spirit',
      parents: [deepMeta.name],
      slug: deepMid.slug,
    },
    {
      name: deepLeaf.name,
      categoryType: 'spirit',
      parents: [deepMid.name],
      slug: deepLeaf.slug,
    },
  ],
};

const taxonomies = new Map([
  [taxonomy.slug, taxonomy],
  [flatTaxonomy.slug, flatTaxonomy],
  [deepTaxonomy.slug, deepTaxonomy],
]);

// What each taxonomy maps into: the two systems call each other's categories
// the same spirit.
const mappedTaxonomiesBySlug = new Map<string, TaxonomyRef[]>([
  [taxonomy.slug, [{ name: flatTaxonomy.name, slug: flatTaxonomy.slug }]],
  [flatTaxonomy.slug, [{ name: taxonomy.name, slug: taxonomy.slug }]],
  [deepTaxonomy.slug, []],
]);

const categoriesBySlug = new Map(
  [
    molasses,
    freshCane,
    agedBlend,
    columnStill,
    columnStillOverproof,
    agricole,
    flatStyleOne,
    flatStyleTwo,
    deepMeta,
    deepMid,
    deepLeaf,
  ].map((entry) => [entry.slug, entry] as const),
);

// The bottle count each node of the test taxonomy classifies, keyed by node
// slug — what getTaxonomyNodeCounts returns. The data layer's
// getIngredientsForCategory walks the whole subtree, so a meta-category
// counts its children's bottles too.
const countsByNode = new Map<string, number>([
  [molasses.slug, agedBlendMembers.length + columnStillMembers.length],
  [freshCane.slug, agricoleMembers.length],
  [agedBlend.slug, agedBlendMembers.length],
  [columnStill.slug, columnStillMembers.length],
  [columnStillOverproof.slug, 0],
  [agricole.slug, agricoleMembers.length],
  [flatStyleOne.slug, 0],
  [flatStyleTwo.slug, 0],
  [deepMeta.slug, 0],
  [deepMid.slug, 0],
  [deepLeaf.slug, 0],
]);

const nodeSlugsByTaxonomy = new Map(
  [...taxonomies.values()].map((entry) => [
    entry.slug,
    entry.nodes.map((node) => node.slug),
  ]),
);

vi.mocked(getTaxonomy).mockImplementation(async (slug) => {
  const found = taxonomies.get(slug);
  if (found === undefined) throw new Error(`no test taxonomy: ${slug}`);
  return found;
});

vi.mocked(getMappedTaxonomies).mockImplementation(
  async (entry) => mappedTaxonomiesBySlug.get(entry.slug) ?? [],
);

vi.mocked(getCoveredCategories).mockResolvedValue([cover]);

vi.mocked(getCategory).mockImplementation(async (slug) => {
  const found = categoriesBySlug.get(slug);
  if (found === undefined) throw new Error(`no test category: ${slug}`);
  return found;
});

vi.mocked(getTaxonomyNodeCounts).mockImplementation(async (entry: Taxonomy) => {
  const nodeSlugs = nodeSlugsByTaxonomy.get(entry.slug) ?? [];
  return new Map(
    nodeSlugs.map((nodeSlug) => [nodeSlug, countsByNode.get(nodeSlug) ?? 0]),
  );
});

/** The page of one of the file's taxonomies. */
async function getTaxonomyPage(slug: string) {
  return TaxonomyPage({ params: Promise.resolve({ slug }) });
}

/** The taxonomy's own categories: the nodes no other node hangs under. */
const leafCount = taxonomy.nodes.filter(
  (node) => !taxonomy.nodes.some((other) => other.parents?.includes(node.name)),
).length;

/** The accessible name of a tree row: its name, description and count. */
function rowName(node: Category, bottleCount: number) {
  return [node.name, node.description, bottleCount]
    .filter((part) => part !== undefined)
    .join(' ');
}

/** A row link of a section, by its name and bottle count. */
function rowLink(group: HTMLElement, node: Category, bottleCount: number) {
  return within(group).getByRole('link', { name: rowName(node, bottleCount) });
}

describe('TaxonomyPage', () => {
  describe('header, chips and description', () => {
    it('renders the taxonomy name and description', async () => {
      await setupApp(await getTaxonomyPage(taxonomy.slug));

      expect(screen.getByText(taxonomy.name)).toBeInTheDocument();
      expect(screen.getByText(taxonomyDescription)).toBeInTheDocument();
    });

    it('chips the covered category, the category count and the system it maps into', async () => {
      await setupApp(await getTaxonomyPage(taxonomy.slug));

      // The cover (Rum): the top-level category whose members the taxonomy
      // classifies, linking to its page.
      const coveredGroup = screen.getByRole('group', {
        name: 'Covered categories',
      });
      expect(
        within(coveredGroup).getByRole('link', { name: cover.name }),
      ).toHaveAttribute('href', getCategoryUrl(cover));

      // The taxonomy's own categories: its leaf nodes, the meta-categories
      // above them only grouping them.
      expect(
        within(coveredGroup).getByText(`${leafCount} categories`),
      ).toBeInTheDocument();

      // The other system the taxonomy maps into, one chip per target.
      const mappedGroup = screen.getByRole('group', { name: 'Mapped taxonomies' });
      expect(
        within(mappedGroup).getByRole('link', {
          name: `Maps to ${flatTaxonomy.name}`,
        }),
      ).toHaveAttribute('href', getTaxonomyUrl(flatTaxonomy));
    });

    it('clamps a long description behind a More toggle', async () => {
      const { user } = await setupApp(await getTaxonomyPage(taxonomy.slug));

      const description = screen.getByText(taxonomyDescription);
      expect(description).toHaveClass('line-clamp-3');

      const more = screen.getByRole('button', { name: 'More' });
      expect(more).toHaveAttribute('aria-expanded', 'false');
      await user.click(more);

      expect(screen.getByText(taxonomyDescription)).not.toHaveClass('line-clamp-3');
      expect(screen.getByRole('button', { name: 'Less' })).toHaveAttribute(
        'aria-expanded',
        'true',
      );
    });

    it('leaves a short description unclamped, with no More toggle', async () => {
      await setupApp(await getTaxonomyPage(flatTaxonomy.slug));

      expect(screen.getByText(flatTaxonomy.description!)).not.toHaveClass('line-clamp-3');
      expect(screen.queryByRole('button', { name: 'More' })).not.toBeInTheDocument();
    });
  });

  describe('hierarchy', () => {
    it('sections each meta-category over the surface block of its categories', async () => {
      await setupApp(await getTaxonomyPage(taxonomy.slug));

      const molassesGroup = screen.getByRole('group', { name: molasses.name });

      // The meta-category counts every bottle of the subtree under it, and
      // its count links to its own category page.
      const molassesCount = agedBlendMembers.length + columnStillMembers.length;
      expect(
        within(molassesGroup).getByRole('link', {
          name: `${molassesCount} bottles`,
        }),
      ).toHaveAttribute('href', getCategoryUrl(molasses));

      // Its categories are the rows of its surface block: each links to its
      // category page with its own bottle count.
      for (const [node, count] of [
        [agedBlend, agedBlendMembers.length],
        [columnStill, columnStillMembers.length],
        [columnStillOverproof, 0],
      ] as const) {
        expect(rowLink(molassesGroup, node, count)).toHaveAttribute(
          'href',
          getCategoryUrl(node),
        );
      }

      // The other meta-category brings its own section, not its rows.
      const freshCaneGroup = screen.getByRole('group', { name: freshCane.name });
      expect(
        rowLink(freshCaneGroup, agricole, agricoleMembers.length),
      ).toBeInTheDocument();
      expect(
        within(molassesGroup).queryByRole('link', {
          name: rowName(agricole, agricoleMembers.length),
        }),
      ).not.toBeInTheDocument();
    });

    it('surfaces a category description as the row secondary', async () => {
      await setupApp(await getTaxonomyPage(taxonomy.slug));

      const molassesGroup = screen.getByRole('group', { name: molasses.name });
      expect(
        within(rowLink(molassesGroup, agedBlend, agedBlendMembers.length)).getByText(
          agedBlend.description!,
        ),
      ).toBeInTheDocument();
    });

    it('renders a flat taxonomy as one section of rows', async () => {
      await setupApp(await getTaxonomyPage(flatTaxonomy.slug));

      const group = screen.getByRole('group', { name: 'Rum categories' });

      // The section header counts the styles it lists.
      expect(
        within(group).getByText(String(flatTaxonomy.nodes.length)),
      ).toBeInTheDocument();

      // No bottles: every style counts zero, and each links to its category.
      for (const style of [flatStyleOne, flatStyleTwo]) {
        expect(rowLink(group, style, 0)).toHaveAttribute('href', getCategoryUrl(style));
      }
    });

    it('steps a deeper node in inside the same surface block', async () => {
      await setupApp(await getTaxonomyPage(deepTaxonomy.slug));

      const group = screen.getByRole('group', { name: deepMeta.name });
      const midLink = rowLink(group, deepMid, 0);
      const leafLink = rowLink(group, deepLeaf, 0);

      // Depth first: a node's descendants follow it.
      expect(
        midLink.compareDocumentPosition(leafLink) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();

      // Both rows live in the one surface block: the step is a leading icon,
      // never a second surface.
      expect(leafLink.closest('.surface')).toBe(midLink.closest('.surface'));
    });

    it('quiets the empty rows of a populated taxonomy', async () => {
      await setupApp(await getTaxonomyPage(taxonomy.slug));

      const molassesGroup = screen.getByRole('group', { name: molasses.name });

      // A category holding no bottle steps back next to the populated ones.
      expect(within(molassesGroup).getByText(columnStillOverproof.name)).toHaveClass(
        'text-foreground/55',
      );
      expect(within(molassesGroup).getByText(agedBlend.name)).not.toHaveClass(
        'text-foreground/55',
      );
    });

    it('keeps every row at full weight when the taxonomy holds no bottle', async () => {
      await setupApp(await getTaxonomyPage(flatTaxonomy.slug));

      const group = screen.getByRole('group', { name: 'Rum categories' });

      // Minimalist Tiki today: all styles are empty, so none of them leads.
      for (const style of [flatStyleOne, flatStyleTwo]) {
        expect(within(group).getByText(style.name)).not.toHaveClass('text-foreground/55');
      }
    });

    it('orders rows within a section by bottle count descending, sinking empty rows', async () => {
      // Override counts so the alphabetically-last category has the most
      // bottles and the alphabetically-first has none.
      vi.mocked(getTaxonomyNodeCounts).mockResolvedValueOnce(
        new Map([
          [molasses.slug, 15],
          [freshCane.slug, 0],
          [agedBlend.slug, 0],
          [columnStill.slug, 5],
          [columnStillOverproof.slug, 10],
          [agricole.slug, 0],
        ]),
      );

      await setupApp(await getTaxonomyPage(taxonomy.slug));

      const molassesGroup = screen.getByRole('group', { name: molasses.name });
      const rowHrefs = within(molassesGroup)
        .getAllByRole('link')
        .map((link) => link.getAttribute('href'))
        // Drop the meta-category header link to check only its child rows.
        .filter((href) => href !== getCategoryUrl(molasses));

      expect(rowHrefs).toEqual([
        getCategoryUrl(columnStillOverproof),
        getCategoryUrl(columnStill),
        getCategoryUrl(agedBlend),
      ]);
    });
  });

  describe('videos', () => {
    it('renders the first youtube ref inline and additional ones in Other videos', async () => {
      const videoTaxonomy: Taxonomy = {
        ...flatTaxonomy,
        refs: [
          {
            type: 'youtube',
            videoId: 'primaryVideoId',
            channel: 'test-channel',
            start: 42,
          },
          { type: 'youtube', videoId: 'secondVideoId', channel: 'test-channel' },
          {
            type: 'youtube',
            videoId: 'thirdVideoId',
            channel: 'test-channel',
            start: 15,
          },
        ],
      };
      vi.mocked(getTaxonomy).mockResolvedValueOnce(videoTaxonomy);

      const { container } = await setupApp(await getTaxonomyPage(videoTaxonomy.slug));

      // The first youtube ref renders as the lead Video; the other two sit in
      // the Other videos VideoListCard below the tree.
      const players = [...container.querySelectorAll('lite-youtube')];
      expect(players.map((el) => el.getAttribute('videoid'))).toEqual([
        'primaryVideoId',
        'secondVideoId',
        'thirdVideoId',
      ]);
      expect(players[0]).toHaveAttribute('params', 'start=42');
      expect(screen.getByText('Other videos')).toBeInTheDocument();
    });

    it('renders no video section when the taxonomy carries no refs', async () => {
      const { container } = await setupApp(await getTaxonomyPage(taxonomy.slug));

      expect(container.querySelector('lite-youtube')).toBeNull();
      expect(screen.queryByText('Other videos')).not.toBeInTheDocument();
    });
  });

  describe('categories only', () => {
    it('links categories and taxonomies, never a bottle', async () => {
      await setupApp(await getTaxonomyPage(taxonomy.slug));

      // Every link in the page body is a category or taxonomy link (the app
      // bar's search link is the one exception).
      const hrefs = screen
        .getAllByRole('link')
        .map((link) => link.getAttribute('href') ?? '')
        .filter((href) => href !== '/list/recipes');
      expect(hrefs.length).toBeGreaterThan(0);
      for (const href of hrefs) {
        expect(href).toMatch(/^\/(category|taxonomy)\//);
      }
    });
  });
});
