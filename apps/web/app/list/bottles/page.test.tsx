import { getAllIngredients, getIngredient } from '@cocktails/data/ingredients';
import type * as IngredientsModule from '@cocktails/data/ingredients';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import mockRouter from 'next-router-mock';
import { vi, beforeEach, describe, it, expect } from 'vitest';
import { getBottleListUrl, getIngredientUrl } from '#/modules/url';
import { withAppAdapter } from '#/testing/appAdapter';
import { getJsonLdDocument } from '#/testing/jsonLd';
import { getListOutline } from '#/testing/listOutline';
import { setupApp } from '#/vitest.setup';
import BottlesPage from './page';

vi.mock('@cocktails/data/ingredients', async (importOriginal) => ({
  ...(await importOriginal<typeof IngredientsModule>()),
  getAllIngredients: vi.fn(),
}));

const aberfeldy = await getIngredient('spirit', 'aberfeldy-12-year');
const appletonSignature = await getIngredient('spirit', 'appleton-signature');
const greyGoose = await getIngredient('spirit', 'grey-goose-vodka');
const campari = await getIngredient('liqueur', 'campari');

const testIngredients = [
  aberfeldy,
  appletonSignature,
  greyGoose,
  campari,
  ...(await Promise.all([
    getIngredient('juice', 'apple-juice'),
    getIngredient('juice', 'lime-juice'),
    getIngredient('soda', 'ginger-beer'),
  ])),
];

beforeEach(() => {
  vi.mocked(getAllIngredients).mockResolvedValue(testIngredients);
});

describe('BottlesPage', () => {
  it('shows search input, title and list', async () => {
    await setupApp(await BottlesPage());

    expect(screen.getByRole('heading', { name: 'All Bottles' })).toBeInTheDocument();
    expect(screen.getByRole('searchbox')).toBeInTheDocument();
    expect(getListOutline().length).toBeGreaterThan(0);
  });

  it('emits the page as a CollectionPage listing its rows, with a breadcrumb', async () => {
    await setupApp(await BottlesPage());

    const page = getJsonLdDocument('CollectionPage');
    expect(page).toMatchObject({
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: 'All Bottles',
      url: `https://indexoti.ca${getBottleListUrl()}`,
    });

    const item = (position: number, name: string, path: string) => ({
      '@type': 'ListItem',
      position,
      name,
      url: `https://indexoti.ca${path}`,
    });

    // The bottles only (no juice or soda), in the order the letter groups
    // lay them out.
    expect(page['mainEntity']).toEqual({
      '@type': 'ItemList',
      numberOfItems: 4,
      itemListElement: [
        item(1, 'Aberfeldy 12 Year', getIngredientUrl(aberfeldy)),
        item(2, 'Appleton Signature', getIngredientUrl(appletonSignature)),
        item(3, 'Campari', getIngredientUrl(campari)),
        item(4, 'Grey Goose Vodka', getIngredientUrl(greyGoose)),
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
        name: 'All Bottles',
        item: `https://indexoti.ca${getBottleListUrl()}`,
      },
    ]);
  });

  it('typing filters bottle list', async () => {
    const { user } = await setupApp(await BottlesPage());

    const input = screen.getByRole('searchbox');
    await user.type(input, 'campari');

    const resultList = screen.getByRole('list');
    expect(resultList).toHaveTextContent(/campari/i);
  });

  it('filters bottles by category name', async () => {
    const { user } = await setupApp(await BottlesPage());

    const input = screen.getByRole('searchbox');
    // Search by category — "Blended lightly aged rum (Jamaica)" is a class
    // Appleton Signature carries.
    await user.type(input, 'jamaica');

    const resultList = screen.getByRole('list');
    expect(resultList).toHaveTextContent(/appleton/i);
  });

  it('clearing search shows all bottles grouped by letter', async () => {
    mockRouter.setCurrentUrl('?search=rum');
    const { user } = await setupApp(await BottlesPage());

    // Initially filtered through a real category name on Appleton Signature.
    const resultList = screen.getByRole('list');
    expect(resultList).toHaveTextContent('Appleton Signature');

    // Clear the search input
    const input = screen.getByRole('searchbox');
    expect(input).toHaveValue('rum');
    await user.clear(input);

    // All bottles should be visible, grouped by letter
    expect(getListOutline()).toMatchInlineSnapshot(`
      [
        "A",
        "  Aberfeldy 12 Year",
        "  Appleton Signature",
        "C",
        "  Campari",
        "G",
        "  Grey Goose Vodka",
      ]
    `);
  });

  it('URL updates with search param when typing', async () => {
    window.history.replaceState(null, '', '/list/bottles');
    const user = userEvent.setup();
    render(withAppAdapter(await BottlesPage()));

    await user.type(screen.getByRole('searchbox'), 'gin');

    await waitFor(() => {
      expect(window.location.search).toBe('?search=gin');
    });
  });

  it('shows no results when search has no matches', async () => {
    const { user } = await setupApp(await BottlesPage());

    const input = screen.getByRole('searchbox');
    await user.type(input, 'xyznonexistent');

    expect(screen.getByRole('heading', { name: 'No results found' })).toBeInTheDocument();
  });

  it('does not show SearchAllLink when no results (not searching recipes)', async () => {
    const { user } = await setupApp(await BottlesPage());

    const input = screen.getByRole('searchbox');
    await user.type(input, 'xyznonexistent');

    expect(screen.getByRole('heading', { name: 'No results found' })).toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: /search all recipes/i }),
    ).not.toBeInTheDocument();
  });

  it('bottle items link to correct ingredient detail pages', async () => {
    await setupApp(await BottlesPage());

    // Use a hardcoded known bottle with getByText to avoid expensive
    // accessible name computation over the full bottles list
    const link = screen.getByText('Aberfeldy 12 Year').closest('a');
    expect(link).toHaveAttribute('href', '/ingredient/spirit/aberfeldy-12-year');
  });

  it('loads with search term from URL', async () => {
    mockRouter.setCurrentUrl('?search=vodka');
    await setupApp(await BottlesPage());

    const input = screen.getByRole('searchbox');
    expect(input).toHaveValue('vodka');

    const resultList = screen.getByRole('list');
    expect(resultList).toHaveTextContent(/vodka/i);
  });

  it('groups bottles by first letter when not searching', async () => {
    await setupApp(await BottlesPage());

    // Each letter heading is followed by its bottles
    expect(getListOutline()).toMatchInlineSnapshot(`
      [
        "A",
        "  Aberfeldy 12 Year",
        "  Appleton Signature",
        "C",
        "  Campari",
        "G",
        "  Grey Goose Vodka",
      ]
    `);
  });

  it('only shows liqueur and spirit type ingredients', async () => {
    await setupApp(await BottlesPage());

    const allIngredients = await getAllIngredients();
    const nonBottles = allIngredients.filter(
      (i) => i.type !== 'liqueur' && i.type !== 'spirit',
    );

    // Grouped by first letter: one <ul> of rows per letter group.
    const lists = screen.getAllByRole('list');

    // Verify non-bottle ingredients are NOT shown
    for (const ingredient of nonBottles.slice(0, 3)) {
      for (const list of lists) {
        expect(list).not.toHaveTextContent(ingredient.name);
      }
    }
  });

  it('shows both spirits and liqueurs in the list', async () => {
    await setupApp(await BottlesPage());

    const allIngredients = await getAllIngredients();
    const spirits = allIngredients.filter((i) => i.type === 'spirit');
    const liqueurs = allIngredients.filter((i) => i.type === 'liqueur');

    // Grouped by first letter: one <ul> of rows per letter group.
    const lists = screen.getAllByRole('list');

    // Verify at least one spirit and one liqueur are shown
    expect(spirits.length).toBeGreaterThan(0);
    expect(liqueurs.length).toBeGreaterThan(0);
    expect(lists.map((list) => list.textContent).join(' ')).toContain(spirits[0]!.name);
    expect(lists.map((list) => list.textContent).join(' ')).toContain(liqueurs[0]!.name);
  });
});
