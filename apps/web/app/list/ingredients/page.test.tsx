import { getAllCategories, getCategory } from '@cocktails/data/categories';
import type * as CategoriesModule from '@cocktails/data/categories';
import { getAllIngredients, getIngredient } from '@cocktails/data/ingredients';
import type * as IngredientsModule from '@cocktails/data/ingredients';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import mockRouter from 'next-router-mock';
import { vi, beforeEach, describe, it, expect } from 'vitest';
import { getCategoryUrl, getIngredientListUrl, getIngredientUrl } from '#/modules/url';
import { withAppAdapter } from '#/testing/appAdapter';
import { getJsonLdDocument } from '#/testing/jsonLd';
import { getListOutline } from '#/testing/listOutline';
import { setupApp } from '#/vitest.setup';
import IngredientsPage from './page';

vi.mock('@cocktails/data/categories', async (importOriginal) => ({
  ...(await importOriginal<typeof CategoriesModule>()),
  getAllCategories: vi.fn(),
}));
vi.mock('@cocktails/data/ingredients', async (importOriginal) => ({
  ...(await importOriginal<typeof IngredientsModule>()),
  getAllIngredients: vi.fn(),
}));

const appleJuice = await getIngredient('juice', 'apple-juice');
const limeJuice = await getIngredient('juice', 'lime-juice');
const gingerBeer = await getIngredient('soda', 'ginger-beer');
const moderatelyAgedRum = await getCategory('moderately-aged-rum');
const gin = await getCategory('gin');

const testIngredients = [
  appleJuice,
  limeJuice,
  gingerBeer,
  ...(await Promise.all([
    getIngredient('liqueur', 'campari'),
    getIngredient('spirit', 'aberfeldy-12-year'),
    getIngredient('spirit', 'appleton-signature'),
  ])),
];
const testCategories = [moderatelyAgedRum, gin];

beforeEach(() => {
  vi.mocked(getAllIngredients).mockResolvedValue(testIngredients);
  vi.mocked(getAllCategories).mockResolvedValue(testCategories);
});

describe('IngredientsPage', () => {
  it('shows search input, title and list', async () => {
    await setupApp(await IngredientsPage());

    // Both title and search input are always visible
    expect(screen.getByRole('heading', { name: 'All Ingredients' })).toBeInTheDocument();
    expect(screen.getByRole('searchbox')).toBeInTheDocument();

    // Verify some real ingredients are shown grouped by letter
    expect(getListOutline().length).toBeGreaterThan(0);
  });

  it('emits the page as a CollectionPage listing its rows, with a breadcrumb', async () => {
    await setupApp(await IngredientsPage());

    const page = getJsonLdDocument('CollectionPage');
    expect(page).toMatchObject({
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: 'All Ingredients',
      url: `https://indexoti.ca${getIngredientListUrl()}`,
    });

    const item = (position: number, name: string, path: string) => ({
      '@type': 'ListItem',
      position,
      name,
      url: `https://indexoti.ca${path}`,
    });

    // Every row the list shows, ingredients and categories interleaved, in
    // the order the letter groups lay them out.
    expect(page['mainEntity']).toEqual({
      '@type': 'ItemList',
      numberOfItems: 5,
      itemListElement: [
        item(1, 'Apple juice', getIngredientUrl(appleJuice)),
        item(2, 'Gin', getIngredientUrl(gin)),
        item(3, 'Ginger beer', getIngredientUrl(gingerBeer)),
        item(4, 'Lime juice', getIngredientUrl(limeJuice)),
        item(5, 'Moderately aged rum', getIngredientUrl(moderatelyAgedRum)),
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
        name: 'All Ingredients',
        item: `https://indexoti.ca${getIngredientListUrl()}`,
      },
    ]);
  });

  it('typing filters ingredient list', async () => {
    const { user } = await setupApp(await IngredientsPage());

    const input = screen.getByRole('searchbox');
    await user.type(input, 'lime juice');

    const resultList = screen.getByRole('list');
    expect(resultList).toHaveTextContent(/lime juice/i);
  });

  it('clearing search shows all ingredients grouped by letter', async () => {
    mockRouter.setCurrentUrl('?search=lime');
    const { user } = await setupApp(await IngredientsPage());

    // Initially filtered
    const resultList = screen.getByRole('list');
    expect(resultList).toHaveTextContent(/lime juice/i);

    // Clear the search input
    const input = screen.getByRole('searchbox');
    expect(input).toHaveValue('lime');
    await user.clear(input);

    // All ingredients should be visible, grouped by letter
    expect(getListOutline()).toMatchInlineSnapshot(`
      [
        "A",
        "  Apple juice",
        "G",
        "  Gin",
        "  Ginger beer",
        "L",
        "  Lime juice",
        "M",
        "  Moderately aged rum",
      ]
    `);
  });

  it('URL updates with search param when typing', async () => {
    window.history.replaceState(null, '', '/list/ingredients');
    const user = userEvent.setup();
    render(withAppAdapter(await IngredientsPage()));

    await user.type(screen.getByRole('searchbox'), 'gin');

    await waitFor(() => {
      expect(window.location.search).toBe('?search=gin');
    });
  });

  it('shows no results when search has no matches', async () => {
    const { user } = await setupApp(await IngredientsPage());

    const input = screen.getByRole('searchbox');
    await user.type(input, 'xyznonexistent');

    expect(screen.getByRole('heading', { name: 'No results found' })).toBeInTheDocument();
    // SearchAllLink component is shown in empty state
    expect(screen.getByRole('link', { name: /search all recipes/i })).toBeInTheDocument();
  });

  it('ingredient items link to correct ingredient detail pages', async () => {
    await setupApp(await IngredientsPage());

    // Use a hardcoded known ingredient with getByText to avoid expensive
    // accessible name computation over the full ingredient list
    const link = screen.getByText('Apple juice').closest('a');
    expect(link).toHaveAttribute('href', '/ingredient/juice/apple-juice');
  });

  it('category items link to correct category pages', async () => {
    await setupApp(await IngredientsPage());

    // Use a hardcoded known category with getByText to avoid expensive
    // accessible name computation over the full ingredient list
    const link = screen.getByText('Moderately aged rum').closest('a');
    expect(link).toHaveAttribute('href', getCategoryUrl({ slug: 'moderately-aged-rum' }));
  });

  it('loads with search term from URL', async () => {
    mockRouter.setCurrentUrl('?search=lime');
    await setupApp(await IngredientsPage());

    const input = screen.getByRole('searchbox');
    expect(input).toHaveValue('lime');

    const resultList = screen.getByRole('list');
    expect(resultList).toHaveTextContent('Lime');
  });

  it('groups ingredients by first letter when not searching', async () => {
    await setupApp(await IngredientsPage());

    // Each letter heading is followed by its ingredients, categories included
    expect(getListOutline()).toMatchInlineSnapshot(`
      [
        "A",
        "  Apple juice",
        "G",
        "  Gin",
        "  Ginger beer",
        "L",
        "  Lime juice",
        "M",
        "  Moderately aged rum",
      ]
    `);
  });

  it('filters out liqueur and spirit type ingredients', async () => {
    await setupApp(await IngredientsPage());

    // Get all displayed ingredient names
    const allIngredients = await getAllIngredients();
    const liqueurOrSpirit = allIngredients.filter(
      (i) => i.type === 'liqueur' || i.type === 'spirit',
    );

    // Grouped by first letter: one <ul> of rows per letter group.
    const lists = screen.getAllByRole('list');

    // Verify liqueur/spirit ingredients are NOT shown
    for (const ingredient of liqueurOrSpirit.slice(0, 3)) {
      for (const list of lists) {
        expect(list).not.toHaveTextContent(ingredient.name);
      }
    }
  });

  it('combines ingredients and categories in the list', async () => {
    await setupApp(await IngredientsPage());

    // Get real data
    const allIngredients = await getAllIngredients();
    const allCategories = await getAllCategories();

    const sampleIngredient = allIngredients.find(
      (i) => i.type !== 'liqueur' && i.type !== 'spirit',
    )!;

    // Grouped by first letter: one <ul> of rows per letter group.
    const listText = screen
      .getAllByRole('list')
      .map((list) => list.textContent)
      .join(' ');

    // Verify at least one ingredient and one category are shown
    const sampleCategory = allCategories[0]!;

    expect(listText).toContain(sampleIngredient.name);
    expect(listText).toContain(sampleCategory.name);
  });
});
