import type { Category, Taxonomy } from '@cocktails/data';
import {
  getCategory,
  getCoveredCategories,
  getDirectChildCategories,
} from '@cocktails/data/categories';
import type * as CategoriesModule from '@cocktails/data/categories';
import {
  getCategoryBottleCounts,
  getTaxonomyNodeCounts,
} from '@cocktails/data/ingredients';
import type * as IngredientsModule from '@cocktails/data/ingredients';
import { getTaxonomy } from '@cocktails/data/taxonomies';
import type * as TaxonomiesModule from '@cocktails/data/taxonomies';
import { screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getCategoryUrl } from '#/modules/url';
import { getJsonLdDocument, getJsonLdDocuments } from '#/testing/jsonLd';
import { category, shelf } from '#/testing/mockIngredient';
import { setupApp } from '#/vitest.setup';
import TaxonomyPage, { generateMetadata } from './page';

vi.mock('@cocktails/data/categories', async (importOriginal) => ({
  ...(await importOriginal<typeof CategoriesModule>()),
  getCategory: vi.fn(),
  getCoveredCategories: vi.fn(),
  getDirectChildCategories: vi.fn(),
}));
vi.mock('@cocktails/data/ingredients', async (importOriginal) => ({
  ...(await importOriginal<typeof IngredientsModule>()),
  getCategoryBottleCounts: vi.fn(),
  getTaxonomyNodeCounts: vi.fn(),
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
  "Test taxonomy description: the book's own categories, under the two meta-categories its chart divides them into — molasses rums by still and age tier, plus fresh cane juice rums from French Caribbean agricoles and Brazilian cachaça — kept long enough that the page clamps it to two lines behind a More toggle.";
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
const flatTaxonomyDescription = 'Test flat taxonomy description';
const flatTaxonomy: Taxonomy = {
  name: 'Test flat taxonomy',
  slug: 'test-flat-taxonomy',
  description: flatTaxonomyDescription,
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
// takes yet: its leaves step in off their parent's branch.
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

// A taxonomy that classifies nothing yet: flatTaxonomy's covers and refs, no
// nodes, so the page draws no box to list.
const emptyTaxonomy: Taxonomy = {
  ...flatTaxonomy,
  name: 'Test empty taxonomy',
  slug: 'test-empty-taxonomy',
  nodes: [],
};

// A two-cover taxonomy with bottle-holding parents (the Agave shape): covers
// Tequila and Mezcal, where Tequila (blanco) and Tequila añejo hold direct
// bottles AND have bar-side sub-classes hanging off them.
const tequilaCover = category('Test tequila');
const mezcalCover = category('Test mezcal');
const tequilaBlanco = category('Test tequila blanco', { parents: [tequilaCover] });
const tequilaAncestral = category('Test tequila ancestral', { parents: [tequilaBlanco] });
const highProofTequila = category('Test high-proof tequila', {
  parents: [tequilaBlanco],
});
const tequilaAnejo = category('Test tequila anejo', { parents: [tequilaCover] });
const tequilaCristalino = category('Test tequila cristalino', {
  parents: [tequilaAnejo],
});
const tequilaReposado = category('Test tequila reposado', { parents: [tequilaCover] });
const mezcalEspadin = category('Test mezcal espadin', { parents: [mezcalCover] });
const mezcalTobala = category('Test mezcal tobala', { parents: [mezcalCover] });

const { substitutes: tequilaBlancoMembers } = shelf(
  [
    ['Blanco First', 9],
    ['Blanco Second', 6],
    ['Blanco Third', 3],
  ],
  [tequilaBlanco],
);
const { substitutes: tequilaAncestralMembers } = shelf(
  [['Ancestral First', 4]],
  [tequilaAncestral],
);
const { substitutes: tequilaAnejoMembers } = shelf(
  [
    ['Anejo First', 5],
    ['Anejo Second', 2],
  ],
  [tequilaAnejo],
);
const { substitutes: tequilaReposadoMembers } = shelf(
  [['Reposado First', 7]],
  [tequilaReposado],
);
const { substitutes: mezcalEspadinMembers } = shelf(
  [
    ['Espadin First', 8],
    ['Espadin Second', 3],
  ],
  [mezcalEspadin],
);

const multiCoverTaxonomy: Taxonomy = {
  name: 'Test agave taxonomy',
  slug: 'test-agave-taxonomy',
  description: 'Test agave taxonomy covering tequila and mezcal.',
  refs: [],
  covers: [tequilaCover.name, mezcalCover.name],
  nodes: [
    {
      name: tequilaBlanco.name,
      categoryType: 'spirit',
      parents: [tequilaCover.name],
      slug: tequilaBlanco.slug,
    },
    {
      name: tequilaAncestral.name,
      categoryType: 'spirit',
      parents: [tequilaBlanco.name],
      slug: tequilaAncestral.slug,
    },
    {
      name: highProofTequila.name,
      categoryType: 'spirit',
      parents: [tequilaBlanco.name],
      slug: highProofTequila.slug,
    },
    {
      name: tequilaAnejo.name,
      categoryType: 'spirit',
      parents: [tequilaCover.name],
      slug: tequilaAnejo.slug,
    },
    {
      name: tequilaCristalino.name,
      categoryType: 'spirit',
      parents: [tequilaAnejo.name],
      slug: tequilaCristalino.slug,
    },
    {
      name: tequilaReposado.name,
      categoryType: 'spirit',
      parents: [tequilaCover.name],
      slug: tequilaReposado.slug,
    },
    {
      name: mezcalEspadin.name,
      categoryType: 'spirit',
      parents: [mezcalCover.name],
      slug: mezcalEspadin.slug,
    },
    {
      name: mezcalTobala.name,
      categoryType: 'spirit',
      parents: [mezcalCover.name],
      slug: mezcalTobala.slug,
    },
  ],
};

// A single-cover taxonomy whose parent node holds direct bottles (not a
// 0-bottle meta-category): renders as one section with the parent as a normal
// row and its sub-class stepped in below it.
const singleCoverBottleParentTaxonomy: Taxonomy = {
  name: 'Test single cover bottle parent',
  slug: 'test-single-cover-bottle-parent',
  refs: [],
  covers: [tequilaCover.name],
  nodes: [
    {
      name: tequilaBlanco.name,
      categoryType: 'spirit',
      parents: [tequilaCover.name],
      slug: tequilaBlanco.slug,
    },
    {
      name: tequilaAncestral.name,
      categoryType: 'spirit',
      parents: [tequilaBlanco.name],
      slug: tequilaAncestral.slug,
    },
    {
      name: tequilaReposado.name,
      categoryType: 'spirit',
      parents: [tequilaCover.name],
      slug: tequilaReposado.slug,
    },
  ],
};

const taxonomies = new Map([
  [taxonomy.slug, taxonomy],
  [flatTaxonomy.slug, flatTaxonomy],
  [deepTaxonomy.slug, deepTaxonomy],
  [emptyTaxonomy.slug, emptyTaxonomy],
  [multiCoverTaxonomy.slug, multiCoverTaxonomy],
  [singleCoverBottleParentTaxonomy.slug, singleCoverBottleParentTaxonomy],
]);

const coveredBySlug = new Map<string, Category[]>([
  [taxonomy.slug, [cover]],
  [flatTaxonomy.slug, [cover]],
  [deepTaxonomy.slug, [cover]],
  [emptyTaxonomy.slug, [cover]],
  [multiCoverTaxonomy.slug, [tequilaCover, mezcalCover]],
  [singleCoverBottleParentTaxonomy.slug, [tequilaCover]],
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
    tequilaBlanco,
    tequilaAncestral,
    highProofTequila,
    tequilaAnejo,
    tequilaCristalino,
    tequilaReposado,
    mezcalEspadin,
    mezcalTobala,
  ].map((entry) => [entry.slug, entry] as const),
);

// The bottle count each node of the test taxonomy classifies, keyed by node
// slug — what getTaxonomyNodeCounts returns. The data layer's
// getIngredientsForCategory walks the whole subtree, so a meta-category
// counts its children's bottles too.
const rumCoverCount =
  agedBlendMembers.length + columnStillMembers.length + agricoleMembers.length;
const tequilaBlancoSubtreeCount =
  tequilaBlancoMembers.length + tequilaAncestralMembers.length;
const tequilaCoverCount =
  tequilaBlancoSubtreeCount + tequilaAnejoMembers.length + tequilaReposadoMembers.length;
const mezcalCoverCount = mezcalEspadinMembers.length;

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
  [tequilaBlanco.slug, tequilaBlancoSubtreeCount],
  [tequilaAncestral.slug, tequilaAncestralMembers.length],
  [highProofTequila.slug, 0],
  [tequilaAnejo.slug, tequilaAnejoMembers.length],
  [tequilaCristalino.slug, 0],
  [tequilaReposado.slug, tequilaReposadoMembers.length],
  [mezcalEspadin.slug, mezcalEspadinMembers.length],
  [mezcalTobala.slug, 0],
]);

const coverCountsBySlug = new Map<string, number>([
  [cover.slug, rumCoverCount],
  [tequilaCover.slug, tequilaCoverCount],
  [mezcalCover.slug, mezcalCoverCount],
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

vi.mocked(getCoveredCategories).mockImplementation(
  async (entry) => coveredBySlug.get(entry.slug) ?? [cover],
);

vi.mocked(getCategoryBottleCounts).mockImplementation(
  async (categories) =>
    new Map(
      categories.map((entry) => [entry.slug, coverCountsBySlug.get(entry.slug) ?? 0]),
    ),
);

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

beforeEach(() => {
  vi.mocked(getDirectChildCategories).mockResolvedValue([]);
});

/** The page of one of the file's taxonomies. */
async function getTaxonomyPage(slug: string) {
  return TaxonomyPage({ params: Promise.resolve({ slug }) });
}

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

/** The branch list a node's subcategories hang from. */
function subcategories(parent: HTMLElement, node: Category) {
  return within(parent).getByRole('list', { name: `${node.name} subcategories` });
}

/** The hairline a tree row draws in its gutter: the rail and its arm. */
function rowHairlines(link: HTMLElement) {
  const row = link.closest('li');
  if (row === null) throw new Error(`no tree row around ${link.textContent}`);
  const [rail, arm] = row.querySelectorAll(':scope > span[aria-hidden="true"]');
  return { rail, arm };
}

describe('TaxonomyPage', () => {
  it('titles the taxonomy page and keeps its description inside the search budget', async () => {
    const metadata = await generateMetadata({
      params: Promise.resolve({ slug: taxonomy.slug }),
    });

    expect(metadata.title).toBe(`${taxonomy.name} · Taxonomy`);
    expect(metadata.description).toBe(
      "Test taxonomy description: the book's own categories, under the two meta-categories its chart divides them into — molasses rums by still and age tier…",
    );
    expect(
      typeof metadata.description === 'string' && metadata.description.length,
    ).toBeLessThanOrEqual(155);
  });

  describe('header and description', () => {
    it('renders the taxonomy name as an h1 landmark and full unclamped description without a More toggle', async () => {
      await setupApp(await getTaxonomyPage(taxonomy.slug));

      expect(
        screen.getByRole('heading', { level: 1, name: taxonomy.name }),
      ).toBeInTheDocument();
      const description = screen.getByText(taxonomyDescription);
      expect(description).toBeInTheDocument();
      expect(description).not.toHaveClass('line-clamp-2');
      expect(screen.queryByRole('button', { name: 'More' })).not.toBeInTheDocument();
    });

    it('omits top chips (no covered-category, count, or Maps to chips)', async () => {
      await setupApp(await getTaxonomyPage(taxonomy.slug));

      expect(
        screen.queryByRole('group', { name: 'Covered categories' }),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByRole('group', { name: 'Mapped taxonomies' }),
      ).not.toBeInTheDocument();
      expect(screen.queryByText('Maps to')).not.toBeInTheDocument();
      expect(
        screen.queryByText(`${taxonomy.nodes.length} categories`),
      ).not.toBeInTheDocument();
    });
  });

  describe('hierarchy', () => {
    it('lays the node boxes straight on the page, one column per section', async () => {
      await setupApp(await getTaxonomyPage(taxonomy.slug));

      const rumGroup = screen.getByRole('group', { name: cover.name });
      const molassesLink = rowLink(
        rumGroup,
        molasses,
        agedBlendMembers.length + columnStillMembers.length,
      );

      // The boxes carry the grouping: no surface panel behind them.
      expect(rumGroup.querySelector('.surface')).toBeNull();
      expect(molassesLink.closest('.surface')).toBeNull();
      // Siblings in one column, spaced by the gap that separates the boxes.
      expect(molassesLink.closest(String.raw`.flex.flex-col.gap-1\.5`)).not.toBeNull();
    });

    it('sections a single-cover taxonomy by its cover and steps 3rd-level categories in under their meta-category', async () => {
      await setupApp(await getTaxonomyPage(taxonomy.slug));

      // The cover (Rum) heads the section with its bottle count link, never
      // promoting meta-categories into top-level section headers that flatten
      // the 3rd level.
      const rumGroup = screen.getByRole('group', { name: cover.name });
      expect(
        within(rumGroup).getByRole('link', { name: `${rumCoverCount} bottles` }),
      ).toHaveAttribute('href', getCategoryUrl(cover));
      expect(
        screen.queryByRole('group', { name: molasses.name }),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByRole('group', { name: freshCane.name }),
      ).not.toBeInTheDocument();

      // The meta-categories sit at the top of the section's box column as
      // parent boxes, and each one's child styles hang off its own branch —
      // one rail generation in, straight on the page.
      const molassesCount = agedBlendMembers.length + columnStillMembers.length;
      const molassesLink = rowLink(rumGroup, molasses, molassesCount);
      const freshCaneLink = rowLink(rumGroup, freshCane, agricoleMembers.length);
      const agedBlendLink = rowLink(rumGroup, agedBlend, agedBlendMembers.length);
      const columnStillLink = rowLink(rumGroup, columnStill, columnStillMembers.length);
      const columnStillOverproofLink = rowLink(rumGroup, columnStillOverproof, 0);
      const agricoleLink = rowLink(rumGroup, agricole, agricoleMembers.length);

      expect(molassesLink).toHaveAttribute('href', getCategoryUrl(molasses));
      expect(molassesLink).toHaveClass('from-primary/8');
      expect(freshCaneLink).toHaveAttribute('href', getCategoryUrl(freshCane));
      expect(freshCaneLink).toHaveClass('from-primary/8');

      const molassesBranch = subcategories(rumGroup, molasses);
      for (const childLink of [
        agedBlendLink,
        columnStillLink,
        columnStillOverproofLink,
      ]) {
        expect(molassesBranch).toContainElement(childLink);
        // A leaf box stays quiet: it anchors no branch of its own.
        expect(childLink).not.toHaveClass('from-primary/8');
      }
      // A populated leaf's frame is quiet; an empty one steps back further.
      expect(agedBlendLink).toHaveClass('border-border/70');
      expect(columnStillLink).toHaveClass('border-border/70');
      expect(columnStillOverproofLink).toHaveClass('border-border/40');
      // Every box carries the card glass fill, so it reads off the page over
      // the painted sky; only an anchor box washes it with the primary.
      expect(agedBlendLink).toHaveClass('bg-card');
      expect(agedBlendLink).not.toHaveClass('from-primary/8');
      expect(molassesLink).toHaveClass('bg-card');
      expect(molassesLink).toHaveClass('from-primary/8');
      expect(subcategories(rumGroup, freshCane)).toContainElement(agricoleLink);

      // Each branch's last row closes its rail with an L elbow; the rows
      // above it carry a T arm that runs on to the next sibling.
      const molassesRows = within(molassesBranch).getAllByRole('listitem');
      expect(molassesRows).toHaveLength(3);
      for (const row of molassesRows.slice(0, -1)) {
        expect(rowHairlines(within(row).getByRole('link')).rail).toHaveClass('bottom-0');
      }
      expect(
        rowHairlines(within(molassesRows.at(-1)!).getByRole('link')).rail,
      ).toHaveClass('h-6');

      // Depth-first JSON node order: molasses precedes freshCane as declared
      // in taxonomy.nodes, followed by each branch's children in node order.
      expect(
        molassesLink.compareDocumentPosition(agedBlendLink) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
      expect(
        agedBlendLink.compareDocumentPosition(freshCaneLink) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
      expect(
        freshCaneLink.compareDocumentPosition(agricoleLink) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    });

    it('surfaces a category description as the row secondary', async () => {
      await setupApp(await getTaxonomyPage(taxonomy.slug));

      const rumGroup = screen.getByRole('group', { name: cover.name });
      expect(
        within(rowLink(rumGroup, agedBlend, agedBlendMembers.length)).getByText(
          agedBlend.description!,
        ),
      ).toBeInTheDocument();
    });

    it('renders a flat taxonomy under its cover section with every style at depth 0', async () => {
      await setupApp(await getTaxonomyPage(flatTaxonomy.slug));

      const group = screen.getByRole('group', { name: cover.name });
      expect(
        within(group).getByRole('link', { name: `${rumCoverCount} bottles` }),
      ).toHaveAttribute('href', getCategoryUrl(cover));

      // No bottles: every style counts zero and links to its category. The
      // styles are siblings under the cover — no style anchors a branch.
      for (const style of [flatStyleOne, flatStyleTwo]) {
        const link = rowLink(group, style, 0);
        expect(link).toHaveAttribute('href', getCategoryUrl(style));
        expect(link).not.toHaveClass('from-primary/8');
      }
      expect(within(group).queryByRole('list')).not.toBeInTheDocument();
    });

    it("steps deeper generations in per level on the section's box column", async () => {
      await setupApp(await getTaxonomyPage(deepTaxonomy.slug));

      const group = screen.getByRole('group', { name: cover.name });
      const metaLink = rowLink(group, deepMeta, 0);
      const midLink = rowLink(group, deepMid, 0);
      const leafLink = rowLink(group, deepLeaf, 0);

      // Depth first: cover -> deepMeta -> deepMid -> deepLeaf, one nested
      // branch rail per generation.
      const metaBranch = subcategories(group, deepMeta);
      const midBranch = subcategories(metaBranch, deepMid);
      expect(metaBranch).toContainElement(midLink);
      expect(midBranch).toContainElement(leafLink);
      expect(
        metaLink.compareDocumentPosition(midLink) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
      expect(
        midLink.compareDocumentPosition(leafLink) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();

      // Every generation lives in the section's one column of boxes: the step
      // is a rail generation, never a panel of its own.
      expect(midLink.closest('.surface')).toBeNull();
      expect(leafLink.closest('.surface')).toBeNull();
    });

    it('nests subcategories outside the taxonomy recursively after native taxonomy children', async () => {
      const earlyExternal = category('Test aaa external', { parents: [molasses] });
      const barbadosVariant = category('Test aged blend (Barbados)', {
        parents: [agedBlend],
      });
      const jamaicaVariant = category('Test aged blend (Jamaica)', {
        parents: [agedBlend],
      });
      const jamaicaOverproof = category('Test aged blend (Jamaica overproof)', {
        parents: [jamaicaVariant],
      });

      vi.mocked(getDirectChildCategories).mockImplementation(async (parent) => {
        if (parent.slug === molasses.slug) return [earlyExternal];
        if (parent.slug === agedBlend.slug) return [jamaicaVariant, barbadosVariant];
        if (parent.slug === jamaicaVariant.slug) return [jamaicaOverproof];
        return [];
      });
      vi.mocked(getCategoryBottleCounts).mockImplementation(
        async (categories) =>
          new Map(
            categories.map((entry) => {
              if (entry.slug === earlyExternal.slug) return [entry.slug, 3];
              if (entry.slug === barbadosVariant.slug) return [entry.slug, 4];
              if (entry.slug === jamaicaVariant.slug) return [entry.slug, 7];
              if (entry.slug === jamaicaOverproof.slug) return [entry.slug, 2];
              return [entry.slug, coverCountsBySlug.get(entry.slug) ?? 0];
            }),
          ),
      );

      await setupApp(await getTaxonomyPage(taxonomy.slug));

      const rumGroup = screen.getByRole('group', { name: cover.name });
      const agedBlendLink = rowLink(rumGroup, agedBlend, agedBlendMembers.length);
      const columnStillLink = rowLink(rumGroup, columnStill, columnStillMembers.length);
      const columnStillOverproofLink = rowLink(rumGroup, columnStillOverproof, 0);
      const earlyExternalLink = rowLink(rumGroup, earlyExternal, 3);
      const barbadosLink = rowLink(rumGroup, barbadosVariant, 4);
      const jamaicaLink = rowLink(rumGroup, jamaicaVariant, 7);
      const jamaicaOverproofLink = rowLink(rumGroup, jamaicaOverproof, 2);

      // An alphabetically-early external subcategory under a parent that also
      // has native taxonomy children still trails every native child, in the
      // same branch.
      const molassesBranch = subcategories(rumGroup, molasses);
      expect(molassesBranch).toContainElement(earlyExternalLink);
      expect(
        columnStillOverproofLink.compareDocumentPosition(earlyExternalLink) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();

      // Depth-2 external variants hang off the aged blend's own branch, and a
      // depth-3 recursive grandchild off theirs, all straight on the page.
      const agedBlendBranch = subcategories(molassesBranch, agedBlend);
      expect(agedBlendBranch).toContainElement(barbadosLink);
      expect(agedBlendBranch).toContainElement(jamaicaLink);
      expect(subcategories(agedBlendBranch, jamaicaVariant)).toContainElement(
        jamaicaOverproofLink,
      );
      expect(jamaicaOverproofLink.closest('.surface')).toBeNull();

      // Parent boxes take the anchor tint while leaf boxes stay quiet.
      expect(agedBlendLink).toHaveClass('from-primary/8');
      expect(jamaicaLink).toHaveClass('from-primary/8');
      expect(columnStillLink).not.toHaveClass('from-primary/8');

      expect(
        agedBlendLink.compareDocumentPosition(barbadosLink) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
      expect(
        barbadosLink.compareDocumentPosition(jamaicaLink) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
      expect(
        jamaicaLink.compareDocumentPosition(jamaicaOverproofLink) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    });

    it('quiets the empty rows of a populated taxonomy', async () => {
      await setupApp(await getTaxonomyPage(taxonomy.slug));

      const rumGroup = screen.getByRole('group', { name: cover.name });

      // A category holding no bottle steps back next to the populated ones.
      expect(within(rumGroup).getByText(columnStillOverproof.name)).toHaveClass(
        'text-foreground/55',
      );
      expect(within(rumGroup).getByText(agedBlend.name)).not.toHaveClass(
        'text-foreground/55',
      );
    });

    it('keeps every row at full weight when the taxonomy holds no bottle', async () => {
      await setupApp(await getTaxonomyPage(flatTaxonomy.slug));

      const group = screen.getByRole('group', { name: cover.name });

      // Minimalist Tiki today: all styles are empty, so none of them leads.
      for (const style of [flatStyleOne, flatStyleTwo]) {
        expect(within(group).getByText(style.name)).not.toHaveClass('text-foreground/55');
      }
    });

    it('orders rows within each level in the taxonomy JSON node order rather than alphabetically or by bottle count', async () => {
      // Arrange nodes in an explicit non-alphabetical author order (molasses
      // before freshCane; columnStillOverproof before agedBlend before
      // columnStill) and invert bottle counts against that order: the JSON
      // nodes order still wins.
      const authoredTaxonomy: Taxonomy = {
        ...taxonomy,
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
            name: columnStillOverproof.name,
            categoryType: 'spirit',
            parents: [molasses.name],
            slug: columnStillOverproof.slug,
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
      vi.mocked(getTaxonomy).mockResolvedValueOnce(authoredTaxonomy);
      vi.mocked(getTaxonomyNodeCounts).mockResolvedValueOnce(
        new Map([
          [molasses.slug, 15],
          [freshCane.slug, 99],
          [columnStillOverproof.slug, 0],
          [agedBlend.slug, 5],
          [columnStill.slug, 10],
          [agricole.slug, 99],
        ]),
      );

      await setupApp(await getTaxonomyPage(taxonomy.slug));

      const rumGroup = screen.getByRole('group', { name: cover.name });
      const rowHrefs = within(rumGroup)
        .getAllByRole('link')
        .map((link) => link.getAttribute('href'))
        // Drop the cover header link to check only the tree rows.
        .filter((href) => href !== getCategoryUrl(cover));

      expect(rowHrefs).toEqual([
        getCategoryUrl(molasses),
        getCategoryUrl(columnStillOverproof),
        getCategoryUrl(agedBlend),
        getCategoryUrl(columnStill),
        getCategoryUrl(freshCane),
        getCategoryUrl(agricole),
      ]);
    });

    it('sections a multi-cover taxonomy by cover and keeps bottle-holding parents as rows with indented children', async () => {
      await setupApp(await getTaxonomyPage(multiCoverTaxonomy.slug));

      // One section per cover, each header linking to its cover category with
      // its bottle count — never promoting bottle-holding parents to section
      // titles.
      const tequilaGroup = screen.getByRole('group', { name: tequilaCover.name });
      expect(
        within(tequilaGroup).getByRole('link', { name: `${tequilaCoverCount} bottles` }),
      ).toHaveAttribute('href', getCategoryUrl(tequilaCover));
      expect(
        screen.queryByRole('group', { name: tequilaBlanco.name }),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByRole('group', { name: tequilaAnejo.name }),
      ).not.toBeInTheDocument();

      // Inside Tequila: Tequila blanco anchors its own branch box and its two
      // bar-side sub-classes hang off it, in the taxonomy JSON node order.
      const blancoLink = rowLink(tequilaGroup, tequilaBlanco, tequilaBlancoSubtreeCount);
      const ancestralLink = rowLink(
        tequilaGroup,
        tequilaAncestral,
        tequilaAncestralMembers.length,
      );
      const highProofLink = rowLink(tequilaGroup, highProofTequila, 0);
      const anejoLink = rowLink(tequilaGroup, tequilaAnejo, tequilaAnejoMembers.length);
      const cristalinoLink = rowLink(tequilaGroup, tequilaCristalino, 0);
      const reposadoLink = rowLink(
        tequilaGroup,
        tequilaReposado,
        tequilaReposadoMembers.length,
      );

      const blancoBranch = subcategories(tequilaGroup, tequilaBlanco);
      expect(blancoBranch).toContainElement(ancestralLink);
      expect(blancoBranch).toContainElement(highProofLink);
      expect(ancestralLink.closest('.surface')).toBeNull();
      expect(
        blancoLink.compareDocumentPosition(ancestralLink) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
      expect(
        ancestralLink.compareDocumentPosition(highProofLink) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();

      // Tequila añejo anchors a branch of its own; Tequila reposado is a leaf.
      expect(anejoLink).toHaveClass('from-primary/8');
      expect(subcategories(tequilaGroup, tequilaAnejo)).toContainElement(cristalinoLink);
      expect(reposadoLink).not.toHaveClass('from-primary/8');

      // The second cover gets its own section with its own rows and count link.
      const mezcalGroup = screen.getByRole('group', { name: mezcalCover.name });
      expect(
        within(mezcalGroup).getByRole('link', { name: `${mezcalCoverCount} bottles` }),
      ).toHaveAttribute('href', getCategoryUrl(mezcalCover));
      expect(
        rowLink(mezcalGroup, mezcalEspadin, mezcalEspadinMembers.length),
      ).toBeInTheDocument();
      expect(rowLink(mezcalGroup, mezcalTobala, 0)).toBeInTheDocument();
    });

    it('keeps a bottle-holding parent as a normal row on a single-cover taxonomy', async () => {
      await setupApp(await getTaxonomyPage(singleCoverBottleParentTaxonomy.slug));

      expect(
        screen.queryByRole('group', { name: tequilaBlanco.name }),
      ).not.toBeInTheDocument();

      const group = screen.getByRole('group', {
        name: tequilaCover.name,
      });
      expect(
        within(group).getByRole('link', { name: `${tequilaCoverCount} bottles` }),
      ).toHaveAttribute('href', getCategoryUrl(tequilaCover));
      const blancoLink = rowLink(group, tequilaBlanco, tequilaBlancoSubtreeCount);
      const ancestralLink = rowLink(
        group,
        tequilaAncestral,
        tequilaAncestralMembers.length,
      );
      // The bottle-holding parent stays a row — the anchor of its branch —
      // with its subcategory hanging off it.
      expect(blancoLink).toHaveClass('from-primary/8');
      expect(subcategories(group, tequilaBlanco)).toContainElement(ancestralLink);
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

  describe('websites', () => {
    it('renders website refs in a WebsiteListCard', async () => {
      const websiteUrl = 'https://example.com/nine-essential-tiki-rum-styles';
      const websiteTaxonomy: Taxonomy = {
        ...flatTaxonomy,
        refs: [{ type: 'website', name: 'Cocktail Wonk', url: websiteUrl }],
      };
      vi.mocked(getTaxonomy).mockResolvedValueOnce(websiteTaxonomy);

      await setupApp(await getTaxonomyPage(websiteTaxonomy.slug));

      expect(screen.getByText('Also documented at')).toBeInTheDocument();
      const link = screen.getByRole('link', { name: websiteUrl });
      expect(link).toHaveAttribute('href', websiteUrl);
      expect(link).toHaveTextContent('Cocktail Wonk');
    });

    it('renders no website card when the taxonomy carries no website refs', async () => {
      await setupApp(await getTaxonomyPage(taxonomy.slug));

      expect(screen.queryByText('Also documented at')).not.toBeInTheDocument();
    });
  });

  describe('categories only', () => {
    it('links categories only, never a bottle or another taxonomy', async () => {
      await setupApp(await getTaxonomyPage(taxonomy.slug));

      // Every link in the page body is a category link (the app bar's search
      // link is the one exception).
      const hrefs = screen
        .getAllByRole('link')
        .map((link) => link.getAttribute('href') ?? '')
        .filter((href) => href !== '/list/recipes');
      expect(hrefs.length).toBeGreaterThan(0);
      for (const href of hrefs) {
        expect(href).toMatch(/^\/category\//);
      }
    });
  });

  describe('structured data', () => {
    /** The taxonomy page's own ItemList: one entry per category box, in the
     * order the tree draws them. */
    function itemListItems(page: Record<string, unknown>) {
      const mainEntity = page['mainEntity'];
      if (
        typeof mainEntity !== 'object' ||
        mainEntity === null ||
        !('itemListElement' in mainEntity)
      ) {
        throw new Error('the CollectionPage carries no ItemList');
      }
      return mainEntity.itemListElement;
    }

    it('emits the taxonomy as a CollectionPage listing its styles in the order the tree renders them', async () => {
      await setupApp(await getTaxonomyPage(taxonomy.slug));

      const page = getJsonLdDocument('CollectionPage');

      expect(page).toMatchObject({
        '@context': 'https://schema.org',
        name: taxonomy.name,
        url: 'https://indexoti.ca/taxonomy/test-taxonomy',
        description: taxonomyDescription,
        // The home page's WebSite node: the same @id, so a consumer merges
        // the copies.
        isPartOf: {
          '@type': 'WebSite',
          '@id': 'https://indexoti.ca/#website',
          name: 'Indexotica',
          url: 'https://indexoti.ca/',
        },
      });

      // Depth-first: the Molasses meta-category and what hangs off its branch,
      // then the Fresh cane one — the boxes as the page draws them.
      const rendered = [
        molasses,
        agedBlend,
        columnStill,
        columnStillOverproof,
        freshCane,
        agricole,
      ];
      expect(page['mainEntity']).toEqual({
        '@type': 'ItemList',
        numberOfItems: rendered.length,
        itemListElement: rendered.map((node, index) => ({
          '@type': 'ListItem',
          position: index + 1,
          name: node.name,
          url: `https://indexoti.ca${getCategoryUrl(node)}`,
        })),
      });
    });

    it('leaves out the description when the taxonomy carries none', async () => {
      await setupApp(await getTaxonomyPage(singleCoverBottleParentTaxonomy.slug));

      const page = getJsonLdDocument('CollectionPage');

      expect(page).not.toHaveProperty('description');
      expect(itemListItems(page)).toEqual([
        expect.objectContaining({ position: 1, name: tequilaBlanco.name }),
        expect.objectContaining({ position: 2, name: tequilaAncestral.name }),
        expect.objectContaining({ position: 3, name: tequilaReposado.name }),
      ]);
    });

    it('emits no ItemList when the taxonomy classifies nothing yet', async () => {
      await setupApp(await getTaxonomyPage(emptyTaxonomy.slug));

      expect(getJsonLdDocument('CollectionPage')).not.toHaveProperty('mainEntity');
    });

    it('emits a BreadcrumbList from the home page to the taxonomy', async () => {
      await setupApp(await getTaxonomyPage(taxonomy.slug));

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
            name: taxonomy.name,
            item: 'https://indexoti.ca/taxonomy/test-taxonomy',
          },
        ],
      });
      expect(getJsonLdDocuments().map((document_) => document_['@type'])).toEqual([
        'CollectionPage',
        'BreadcrumbList',
      ]);
    });
  });
});
