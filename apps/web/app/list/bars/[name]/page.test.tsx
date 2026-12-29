import { getBar } from '@cocktails/data/bars';
import type * as BarsModule from '@cocktails/data/bars';
import { getRecipe, getRecipesByBar } from '@cocktails/data/recipes';
import type * as RecipesModule from '@cocktails/data/recipes';
import { screen } from '@testing-library/react';
import mockRouter from 'next-router-mock';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { buildCatalog } from '#/modules/catalog/buildCatalog';
import { hangJson, serveJson, sharedJsonServer } from '#/testing/sharedJsonServer';
import { setupApp } from '#/vitest.setup';
import BarRecipesPage, { generateMetadata } from './page';

vi.mock('@cocktails/data/recipes', async (importOriginal) => ({
  ...(await importOriginal<typeof RecipesModule>()),
  getRecipesByBar: vi.fn(),
}));

// The real data has no name-only bar left (every entity carries a location),
// so the name-only rendering case below overrides getBar for itself; every
// other test reads the real entity files through the default implementation.
vi.mock('@cocktails/data/bars', async (importOriginal) => {
  const actual = await importOriginal<typeof BarsModule>();
  return { ...actual, getBar: vi.fn(actual.getBar) };
});

// Real recipes: the list rows render their name and source label, so the
// fixtures double as the content the assertions below look for.
const [derbyDaiquiri, lastRites, pocoCocoLoco] = await Promise.all([
  getRecipe({ type: 'book', slug: 'sippin-safari' }, 'derby-daiquiri'),
  getRecipe({ type: 'book', slug: 'sippin-safari' }, 'last-rites'),
  getRecipe({ type: 'youtube-channel', slug: 'make-and-drink' }, 'poco-coco-loco'),
]);

/** The recipes the tested bars' pages list, keyed by bar slug. */
const barRecipes: Record<string, (typeof derbyDaiquiri)[]> = {
  'mai-kai-fort-lauderdale-fl': [derbyDaiquiri, lastRites],
  'trader-vics': [pocoCocoLoco],
};

/** The catalog as the bar pages read it: the tested bars' lists. */
const testCatalog = buildCatalog(
  Object.entries(barRecipes).map(([slug, recipes]) => ({
    key: `list/bars/${slug}`,
    recipes,
    pickQuantity: () => undefined,
  })),
);

beforeEach(() => {
  mockRouter.setCurrentUrl('/');
  vi.mocked(getRecipesByBar).mockImplementation(
    async (bar) => barRecipes[bar.slug] ?? [],
  );
  sharedJsonServer.use(serveJson('/data/catalog.json', testCatalog));
});

describe('BarRecipesPage', () => {
  it('heads the page with the bar’s name', async () => {
    await setupApp(
      await BarRecipesPage({
        params: Promise.resolve({ name: 'mai-kai-fort-lauderdale-fl' }),
      }),
    );

    // The About card's header is the page's one <h1>: it was a plain div,
    // which left the page without a heading for screen readers.
    expect(
      screen.getByRole('heading', { level: 1, name: 'Mai-Kai' }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
  });

  it('titles and describes the page from the bar and its recipes', async () => {
    const metadata = await generateMetadata({
      params: Promise.resolve({ name: 'mai-kai-fort-lauderdale-fl' }),
    });

    expect(metadata.title).toBe('Recipes from Mai-Kai, Fort Lauderdale, FL');
    expect(metadata.description).toBe(
      'Mai-Kai, Fort Lauderdale, FL — Polynesian-themed restaurant and tiki bar, Oakland Park FL, since 1956. 2 cocktail recipes on Indexotica.',
    );
  });

  it('renders the About card with location, description, website and map links', async () => {
    await setupApp(
      await BarRecipesPage({
        params: Promise.resolve({ name: 'mai-kai-fort-lauderdale-fl' }),
      }),
    );

    expect(screen.getByText('Fort Lauderdale, FL')).toBeInTheDocument();
    // The recipe list title carries the bar's short name; the location stays
    // in the card.
    expect(screen.getByText('Recipes from Mai-Kai')).toBeInTheDocument();
    expect(
      screen.getByText(/Polynesian-themed restaurant and tiki bar/i),
    ).toBeInTheDocument();

    const websiteLink = screen.getByRole('link', { name: /mai-kai\.com/i });
    expect(websiteLink).toHaveAttribute('href', 'https://mai-kai.com');

    const mapLink = screen.getByRole('link', { name: /map/i });
    expect(mapLink.getAttribute('href')).toContain('https://www.google.com/maps/search/');
  });

  it('renders the card header for a name-only bar, without extra links', async () => {
    // No name-only bar is left in the real data (every entity carries a
    // location), so this case pins the page's no-location rendering with a
    // synthetic name-only bar.
    vi.mocked(getBar).mockImplementationOnce(async () => ({
      name: "Trader Vic's",
      slug: 'trader-vics',
    }));

    await setupApp(
      await BarRecipesPage({
        params: Promise.resolve({ name: 'trader-vics' }),
      }),
    );

    expect(screen.getAllByText("Trader Vic's")).toHaveLength(1);
    expect(screen.queryByRole('link', { name: /map/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /\.com/i })).not.toBeInTheDocument();
  });
});

describe('BarRecipesPage catalog-driven recipe list', () => {
  /**
   * The recipe rows' list group, however many other lists the page shows.
   * Its aria-labelledby id has spaces, which breaks the accessible name, so
   * walk up from the subheader text instead.
   */
  function getRecipeList(): HTMLElement {
    const subheader = screen.getByText('Recipes from Mai-Kai');
    const list = subheader.closest('[role="group"]');
    if (!(list instanceof HTMLElement)) {
      throw new Error('recipe list group not found');
    }
    return list;
  }

  it('shows the loading state before the catalog lands', async () => {
    sharedJsonServer.use(hangJson('/data/catalog.json'));

    await setupApp(
      await BarRecipesPage({
        params: Promise.resolve({ name: 'mai-kai-fort-lauderdale-fl' }),
      }),
    );

    // The page bakes its first rows: the list reads as content before the
    // catalog lands, its region still marked busy.
    const list = getRecipeList();
    expect(list.closest('[aria-busy="true"]')).not.toBeNull();
    expect(list).toHaveTextContent('Derby Daiquiri');
  });

  it('renders the full list from the catalog once loaded', async () => {
    await setupApp(
      await BarRecipesPage({
        params: Promise.resolve({ name: 'mai-kai-fort-lauderdale-fl' }),
      }),
    );

    // setupApp flushes the catalog load: the rows and header are already there.
    const list = getRecipeList();
    expect(list).toHaveTextContent('Derby Daiquiri');
    expect(list).toHaveTextContent('Last Rites');
  });

  it('search filters the recipes within the bar', async () => {
    const { user } = await setupApp(
      await BarRecipesPage({
        params: Promise.resolve({ name: 'mai-kai-fort-lauderdale-fl' }),
      }),
    );

    const input = screen.getByRole('searchbox');
    await user.type(input, 'derby');

    const resultList = screen.getByRole('list');
    expect(resultList).toHaveTextContent('Derby Daiquiri');
    expect(resultList).not.toHaveTextContent('Last Rites');
  });

  // The catalog list's other states — loading while a search is active, the
  // reload affordance after a failed fetch — are shared SearchableRecipePage
  // behavior, covered once on the category page.
});
