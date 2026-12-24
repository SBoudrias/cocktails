import type { Category, RootIngredient, Taxonomy } from '@cocktails/data';
import { getCategory } from '@cocktails/data/categories';
import type * as CategoriesModule from '@cocktails/data/categories';
import { getIngredient, getIngredientsForCategory } from '@cocktails/data/ingredients';
import type * as IngredientsModule from '@cocktails/data/ingredients';
import { getTaxonomies } from '@cocktails/data/taxonomies';
import { screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { setupApp } from '#/vitest.setup';
import TaxonomyListPage from './page';

vi.mock('@cocktails/data/taxonomies', () => ({
  getTaxonomies: vi.fn(),
}));

vi.mock('@cocktails/data/categories', async (importOriginal) => ({
  ...(await importOriginal<typeof CategoriesModule>()),
  getCategory: vi.fn(),
}));

vi.mock('@cocktails/data/ingredients', async (importOriginal) => ({
  ...(await importOriginal<typeof IngredientsModule>()),
  getIngredientsForCategory: vi.fn(),
}));

const category = (name: string, slug: string): Category => ({
  type: 'category',
  name,
  slug,
  parents: [],
  refs: [],
});

// Two taxonomies: one covering two categories, one whose single category
// holds no bottle yet.
const testTaxonomies: Taxonomy[] = [
  {
    name: 'Test Minimalist Tiki',
    slug: 'test-minimalist-tiki',
    description: 'Rum styles by flavor profile.',
    nodes: [
      { name: 'Funky rum', slug: 'test-funky-rum' },
      { name: 'Light rum', slug: 'test-light-rum' },
    ],
  },
  {
    name: "Test Smuggler's Cove",
    slug: 'test-smugglers-cove',
    description: 'Rum styles by production.',
    nodes: [{ name: 'Aged rum', slug: 'test-aged-rum' }],
  },
];

const agedRum = category('Aged rum', 'test-aged-rum');
const funkyRum = category('Funky rum', 'test-funky-rum');
const lightRum = category('Light rum', 'test-light-rum');

const [jamaicanRum, demeraraRum] = await Promise.all([
  getIngredient('spirit', 'appleton-signature'),
  getIngredient('spirit', 'el-dorado-3-year'),
]);

// The bottles each category holds: the aged rum's bottle is also the funky
// rum's, and the light rum holds none — so Minimalist Tiki counts that shared
// bottle once.
const bottlesByCategory = new Map<string, RootIngredient[]>([
  [agedRum.slug, [jamaicanRum, demeraraRum]],
  [funkyRum.slug, [jamaicanRum]],
  [lightRum.slug, []],
]);

// Every taxonomy row's counts, from the fixtures above.
const expectedCounts = new Map([
  ['test-minimalist-tiki', '2 categories · 1 bottle'],
  ['test-smugglers-cove', '1 category · 2 bottles'],
]);

beforeEach(() => {
  vi.mocked(getTaxonomies).mockResolvedValue(testTaxonomies);
  vi.mocked(getCategory).mockImplementation(async (slug) => {
    const match = [agedRum, funkyRum, lightRum].find((entry) => entry.slug === slug);
    if (!match) throw new Error(`Unknown category: ${slug}`);
    return match;
  });
  vi.mocked(getIngredientsForCategory).mockImplementation(
    async (entry) => bottlesByCategory.get(entry.slug) ?? [],
  );
});

describe('TaxonomyListPage', () => {
  it('lists every taxonomy, each linking to its own page', async () => {
    await setupApp(await TaxonomyListPage());

    const list = screen.getByRole('group', { name: 'Taxonomies' });
    for (const taxonomy of testTaxonomies) {
      expect(
        within(list).getByRole('link', { name: new RegExp(taxonomy.name, 'i') }),
      ).toHaveAttribute('href', `/taxonomy/${taxonomy.slug}`);
    }
  });

  it('shows each taxonomy with its description and counts', async () => {
    await setupApp(await TaxonomyListPage());

    const list = screen.getByRole('group', { name: 'Taxonomies' });
    for (const taxonomy of testTaxonomies) {
      const row = within(list)
        .getByRole('link', { name: new RegExp(taxonomy.name, 'i') })
        .closest('li');
      expect(row).toHaveTextContent(taxonomy.description ?? '');
      // Every row carries its categories and the bottles they classify,
      // even the taxonomy no bottle belongs to yet.
      expect(row).toHaveTextContent(expectedCounts.get(taxonomy.slug) ?? '');
    }
  });

  it('counts a bottle shared by two categories once', async () => {
    await setupApp(await TaxonomyListPage());

    // Minimalist Tiki's two categories hold one bottle each, the same one in
    // both: the row counts it once, not twice.
    expect(screen.getByRole('link', { name: /test minimalist tiki/i })).toHaveTextContent(
      '2 categories · 1 bottle',
    );
  });
});
