import type { RootIngredient, Taxonomy } from '@cocktails/data';
import { getIngredientsForTaxonomy } from '@cocktails/data/ingredients';
import type * as IngredientsModule from '@cocktails/data/ingredients';
import { getTaxonomies } from '@cocktails/data/taxonomies';
import { screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getTaxonomyUrl } from '#/modules/url';
import { bottle } from '#/testing/mockIngredient';
import { setupApp } from '#/vitest.setup';
import TaxonomyListPage from './page';

vi.mock('@cocktails/data/taxonomies', () => ({
  getTaxonomies: vi.fn(),
}));

vi.mock('@cocktails/data/ingredients', async (importOriginal) => ({
  ...(await importOriginal<typeof IngredientsModule>()),
  getIngredientsForTaxonomy: vi.fn(),
}));

const jamaicanRum = bottle('Test Jamaican Rum');
const demeraraRum = bottle('Test Demerara Rum');

// Three taxonomies: one with two categories, one with a single category, and
// one no bottle is filed under yet.
const testTaxonomies: Taxonomy[] = [
  {
    name: 'Test Minimalist Tiki',
    slug: 'test-minimalist-tiki',
    description: 'Styles by flavor profile.',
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
    refs: [],
    nodes: [{ name: 'Aged rum', slug: 'test-aged-rum' }],
  },
  {
    name: 'Test Unused Taxonomy',
    slug: 'test-unused-taxonomy',
    description: 'A taxonomy no bottle is filed under yet.',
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
  ['test-unused-taxonomy', []],
]);

// What each row's counts line says.
const expectedCounts = new Map([
  ['test-minimalist-tiki', '2 categories · 1 bottle'],
  ['test-smugglers-cove', '1 category · 2 bottles'],
  ['test-unused-taxonomy', '1 category · 0 bottles'],
]);

beforeEach(() => {
  vi.mocked(getTaxonomies).mockResolvedValue(testTaxonomies);
  vi.mocked(getIngredientsForTaxonomy).mockImplementation(
    async (taxonomy) => bottlesByTaxonomy.get(taxonomy.slug) ?? [],
  );
});

/** The rows' link for a taxonomy: its name is the row's primary text. */
const rowOf = (name: string) => screen.getByRole('link', { name: new RegExp(name, 'i') });

describe('TaxonomyListPage', () => {
  it('lists every taxonomy, each linking to its own page', async () => {
    await setupApp(await TaxonomyListPage());

    // One group of rows, no subheader: the app bar already names the page.
    const rows = screen.getByRole('group');
    for (const taxonomy of testTaxonomies) {
      expect(
        within(rows).getByRole('link', { name: new RegExp(taxonomy.name, 'i') }),
      ).toHaveAttribute('href', getTaxonomyUrl(taxonomy));
    }
  });

  it('shows each taxonomy with its description and counts', async () => {
    await setupApp(await TaxonomyListPage());

    for (const taxonomy of testTaxonomies) {
      const row = rowOf(taxonomy.name).closest('li');
      expect(row).toHaveTextContent(taxonomy.description ?? '');
      expect(row).toHaveTextContent(expectedCounts.get(taxonomy.slug) ?? '');
    }
  });

  it('says 0 bottles for a taxonomy no bottle is filed under yet', async () => {
    await setupApp(await TaxonomyListPage());

    // Listed all the same: a classification awaits its bottles.
    expect(rowOf('Test Unused Taxonomy')).toHaveTextContent('1 category · 0 bottles');
  });
});
