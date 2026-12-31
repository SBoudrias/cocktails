import type { RootIngredient, Taxonomy } from '@cocktails/data';
import { getCoveredCategories } from '@cocktails/data/categories';
import type * as CategoriesModule from '@cocktails/data/categories';
import { getIngredientsForTaxonomy } from '@cocktails/data/ingredients';
import type * as IngredientsModule from '@cocktails/data/ingredients';
import { getTaxonomies } from '@cocktails/data/taxonomies';
import { screen, within } from '@testing-library/react';
import { describe, expect, it, onTestFinished, vi } from 'vitest';
import { getCategoryUrl, getPreferencesUrl, getTaxonomyListUrl } from '#/modules/url';
import { getJsonLdDocument } from '#/testing/jsonLd';
import { bottle, category } from '#/testing/mockIngredient';
import { setupApp } from '#/vitest.setup';
import TaxonomyListPage from './page';

vi.mock(import('@cocktails/data/taxonomies'), () => ({
  getTaxonomies: vi.fn(),
}));

vi.mock(import('@cocktails/data/categories'), async (importOriginal) => ({
  ...(await importOriginal<typeof CategoriesModule>()),
  getCoveredCategories: vi.fn(),
}));

vi.mock(import('@cocktails/data/ingredients'), async (importOriginal) => ({
  ...(await importOriginal<typeof IngredientsModule>()),
  getIngredientsForTaxonomy: vi.fn(),
}));

const jamaicanRum = bottle('Test Jamaican Rum');
const demeraraRum = bottle('Test Demerara Rum');

// The cover categories the rows group under: the taxonomy file names them,
// the loader resolves them.
const rum = category('Rum');
const tequila = category('Tequila');
const mezcal = category('Mezcal');
const coversByTaxonomy = new Map([
  ['test-minimalist-tiki', [rum]],
  ['test-smugglers-cove', [rum]],
  ['test-agave', [tequila, mezcal]],
  ['test-unused-taxonomy', [rum]],
]);

// Covers both Tequila and Mezcal, so its row shows under each.
const agave: Taxonomy = {
  name: 'Test Agave',
  slug: 'test-agave',
  description: 'Styles by agave variety.',
  covers: ['Tequila', 'Mezcal'],
  refs: [],
  nodes: [{ name: 'Blanco tequila', slug: 'test-blanco-tequila' }],
};

// Four taxonomies: three covering Rum, one covering both Tequila and Mezcal.
const testTaxonomies: Taxonomy[] = [
  {
    name: 'Test Minimalist Tiki',
    slug: 'test-minimalist-tiki',
    description: 'Styles by flavor profile.',
    covers: ['Rum'],
    refs: [],
    nodes: [
      { name: 'Funky rum', slug: 'test-funky-rum' },
      { name: 'Light rum', slug: 'test-light-rum' },
    ],
  },
  {
    name: "Test Smuggler's Cove",
    slug: 'test-smugglers-cove',
    description: 'Styles by production.',
    covers: ['Rum'],
    refs: [],
    nodes: [{ name: 'Aged rum', slug: 'test-aged-rum' }],
  },
  agave,
  {
    name: 'Test Unused Taxonomy',
    slug: 'test-unused-taxonomy',
    description: 'A taxonomy no bottle is filed under yet.',
    covers: ['Rum'],
    refs: [],
    nodes: [{ name: 'Spiced rum', slug: 'test-spiced-rum' }],
  },
];

// Every bottle the taxonomy's nodes classify, each counted once: the data
// layer hands back a taxonomy's classified bottles each once, so a fixture's
// length is the count the row shows.
const bottlesByTaxonomy = new Map<string, RootIngredient[]>([
  ['test-minimalist-tiki', [jamaicanRum]],
  ['test-smugglers-cove', [jamaicanRum, demeraraRum]],
  ['test-agave', [demeraraRum]],
  ['test-unused-taxonomy', []],
]);

// What each row's counts line says.
const expectedCounts = new Map([
  ['test-minimalist-tiki', '2 categories · 1 bottle'],
  ['test-smugglers-cove', '1 category · 2 bottles'],
  ['test-agave', '1 category · 1 bottle'],
  ['test-unused-taxonomy', '1 category · 0 bottles'],
]);

vi.mocked(getTaxonomies).mockResolvedValue(testTaxonomies);
vi.mocked(getIngredientsForTaxonomy).mockImplementation(
  async (taxonomy) => bottlesByTaxonomy.get(taxonomy.slug) ?? [],
);
vi.mocked(getCoveredCategories).mockImplementation(
  async (taxonomy) => coversByTaxonomy.get(taxonomy.slug) ?? [],
);

/** A taxonomy's row, looked up by the name its row opens with. */
const rowOf = (scope: HTMLElement, taxonomy: Taxonomy) =>
  within(scope).getByRole('link', { name: new RegExp(taxonomy.name, 'i') });

describe('TaxonomyListPage', () => {
  it('groups the rows under the spirits the taxonomies cover', async () => {
    await setupApp(await TaxonomyListPage());

    const rumGroup = screen.getByRole('group', { name: 'Rum' });
    for (const taxonomy of testTaxonomies.filter((taxonomy) => taxonomy !== agave)) {
      // Each row points at the cover page, which draws the taxonomy's tree.
      expect(rowOf(rumGroup, taxonomy)).toHaveAttribute(
        'href',
        getCategoryUrl(rum, { guide: taxonomy }),
      );
    }
    // Agave covers Tequila and Mezcal, not Rum.
    expect(
      within(rumGroup).queryByRole('link', { name: /test agave/i }),
    ).not.toBeInTheDocument();
  });

  it('links each row to its own guide on the cover page', async () => {
    await setupApp(await TaxonomyListPage());

    // Three taxonomies cover Rum: each row opens the cover on its own guide,
    // so no two rows share a link and none lands on the cover's default
    // guide.
    const rumGroup = screen.getByRole('group', { name: 'Rum' });
    const rumTaxonomies = testTaxonomies.filter((taxonomy) => taxonomy !== agave);
    const hrefs = rumTaxonomies.map((taxonomy) =>
      rowOf(rumGroup, taxonomy).getAttribute('href'),
    );
    expect(new Set(hrefs).size).toBe(rumTaxonomies.length);
    expect(hrefs).toEqual(
      rumTaxonomies.map((taxonomy) => getCategoryUrl(rum, { guide: taxonomy })),
    );
  });

  it('lists a taxonomy under every spirit it covers, each row at its cover', async () => {
    await setupApp(await TaxonomyListPage());

    for (const cover of [tequila, mezcal]) {
      expect(
        rowOf(screen.getByRole('group', { name: cover.name }), agave),
      ).toHaveAttribute('href', getCategoryUrl(cover, { guide: agave }));
    }
  });

  it('shows each row its counts, without the taxonomy description', async () => {
    await setupApp(await TaxonomyListPage());

    for (const taxonomy of testTaxonomies) {
      // Agave has a row under Tequila and one under Mezcal, both alike.
      const rows = screen.getAllByRole('link', {
        name: new RegExp(taxonomy.name, 'i'),
      });
      expect(rows).not.toHaveLength(0);
      for (const row of rows) {
        expect(row).toHaveTextContent(expectedCounts.get(taxonomy.slug) ?? '');
        // The description is too long for a row: it stays on the taxonomy page.
        expect(row).not.toHaveTextContent(taxonomy.description ?? '');
      }
    }
  });

  it('emits the page as a CollectionPage naming each taxonomy once, with a breadcrumb', async () => {
    await setupApp(await TaxonomyListPage());

    const page = getJsonLdDocument('CollectionPage');
    expect(page).toMatchObject({
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: 'Taxonomies',
      url: `https://indexoti.ca${getTaxonomyListUrl()}/`,
    });

    // Sorted by name, each taxonomy named once: Agave covers two spirits
    // (two rows on the page) but is one list entry, pointing at the first
    // cover page, where its tree is drawn.
    expect(page['mainEntity']).toEqual({
      '@type': 'ItemList',
      numberOfItems: testTaxonomies.length,
      itemListElement: [
        {
          '@type': 'ListItem',
          position: 1,
          name: agave.name,
          url: `https://indexoti.ca${getCategoryUrl(tequila)}/`,
        },
        ...testTaxonomies
          .filter((taxonomy) => taxonomy !== agave)
          .toSorted((a, b) => a.name.localeCompare(b.name))
          .map((taxonomy, index) => ({
            '@type': 'ListItem',
            position: index + 2,
            name: taxonomy.name,
            url: `https://indexoti.ca${getCategoryUrl(rum)}/`,
          })),
      ],
    });

    expect(getJsonLdDocument('BreadcrumbList')['itemListElement']).toEqual([
      {
        '@type': 'ListItem',
        position: 1,
        name: 'Indexotica',
        item: 'https://indexoti.ca/',
      },
      {
        '@type': 'ListItem',
        position: 2,
        name: 'Taxonomies',
        item: `https://indexoti.ca${getTaxonomyListUrl()}/`,
      },
    ]);
  });

  it('says 0 bottles for a taxonomy no bottle is filed under yet', async () => {
    await setupApp(await TaxonomyListPage());

    // Listed all the same: a classification awaits its bottles.
    const rum = screen.getByRole('group', { name: 'Rum' });
    expect(
      within(rum).getByRole('link', { name: /test unused taxonomy/i }),
    ).toHaveTextContent('1 category · 0 bottles');
  });

  describe('preferred taxonomy', () => {
    it('prompts the reader to set one until they picked a taxonomy', async () => {
      localStorage.clear();
      await setupApp(await TaxonomyListPage());

      expect(
        screen.getByRole('link', { name: 'Set preferred taxonomy' }),
      ).toHaveAttribute('href', getPreferencesUrl());
      expect(screen.queryByText('Preferred')).not.toBeInTheDocument();
    });

    it('names the preference and marks the taxonomy’s rows in gold', async () => {
      localStorage.setItem('preferred-taxonomy', 'test-smugglers-cove');
      onTestFinished(() => {
        localStorage.clear();
      });
      await setupApp(await TaxonomyListPage());

      expect(
        screen.getByRole('link', {
          name: "Preferred taxonomy: Test Smuggler's Cove",
        }),
      ).toHaveAttribute('href', getPreferencesUrl());

      // The preferred taxonomy's row wears the gold chip; its siblings' rows
      // do not.
      expect(screen.getAllByText('Preferred')).toHaveLength(1);
      const row = rowOf(screen.getByRole('group', { name: 'Rum' }), testTaxonomies[1]!);
      expect(row).toHaveTextContent('Preferred');
    });
  });
});
