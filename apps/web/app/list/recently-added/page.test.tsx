import type { Recipe } from '@cocktails/data';
import { getRecentlyAddedRecipeEntries } from '@cocktails/data/recipes';
import { screen, within } from '@testing-library/react';
import { vi, beforeEach, describe, expect, it } from 'vitest';
import { getRecentlyAddedUrl, getRecipeUrl } from '#/modules/url';
import { getJsonLdDocument } from '#/testing/jsonLd';
import { setupApp } from '#/vitest.setup';
import RecentlyAddedPage from './page';

vi.mock('@cocktails/data/recipes', () => ({
  getRecentlyAddedRecipeEntries: vi.fn(),
}));

const mockRecipe = (name: string, slug: string): Recipe => ({
  name,
  slug,
  source: {
    type: 'book',
    name: 'Test Source',
    slug: 'test-source',
    link: 'https://example.com',
    description: 'Test description',
    recipeAmount: 1,
  },
  attributions: [],
  ingredients: [],
  preparation: 'shaken',
  served_on: 'up',
  glassware: 'coupe',
  refs: [],
});

const daiquiri = mockRecipe('Daiquiri', 'daiquiri');
const mojito = mockRecipe('Mojito', 'mojito');
const negroni = mockRecipe('Negroni', 'negroni');

beforeEach(() => {
  vi.mocked(getRecentlyAddedRecipeEntries).mockResolvedValue([
    { recipe: daiquiri, day: '2026-05-18' },
    { recipe: mojito, day: '2026-05-18' },
    { recipe: negroni, day: '2026-05-16' },
  ]);
});

describe('RecentlyAddedPage', () => {
  it('groups recipes under the day they were added, newest day first', async () => {
    await setupApp(await RecentlyAddedPage());

    const newest = screen.getByRole('group', { name: 'May 18, 2026' });
    const oldest = screen.getByRole('group', { name: 'May 16, 2026' });
    expect(screen.getAllByRole('group')).toEqual([newest, oldest]);

    expect(
      within(newest)
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual(['DaiquiriTest Source', 'MojitoTest Source']);
    expect(oldest).toHaveTextContent('Negroni');
    expect(oldest).not.toHaveTextContent('Daiquiri');
  });

  it('links to recipe detail pages', async () => {
    await setupApp(await RecentlyAddedPage());

    expect(screen.getByRole('link', { name: /negroni/i })).toHaveAttribute(
      'href',
      getRecipeUrl(negroni),
    );
  });

  it('emits the page as a CollectionPage listing the newest rows first, with a breadcrumb', async () => {
    await setupApp(await RecentlyAddedPage());

    const page = getJsonLdDocument('CollectionPage');
    expect(page).toMatchObject({
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: 'Recently Added',
      url: `https://indexoti.ca${getRecentlyAddedUrl()}`,
    });

    const itemList = page['mainEntity'] as Record<string, unknown>;
    const items = itemList['itemListElement'] as Record<string, unknown>[];
    // Newest day first, the rows of a day in the order the data gives them.
    expect(items).toEqual([
      {
        '@type': 'ListItem',
        position: 1,
        name: 'Daiquiri',
        url: `https://indexoti.ca${getRecipeUrl(daiquiri)}`,
      },
      {
        '@type': 'ListItem',
        position: 2,
        name: 'Mojito',
        url: `https://indexoti.ca${getRecipeUrl(mojito)}`,
      },
      {
        '@type': 'ListItem',
        position: 3,
        name: 'Negroni',
        url: `https://indexoti.ca${getRecipeUrl(negroni)}`,
      },
    ]);
    expect(itemList['numberOfItems']).toBe(3);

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
        name: 'Recently Added',
        item: `https://indexoti.ca${getRecentlyAddedUrl()}`,
      },
    ]);
  });

  it('renders no groups without recent recipes', async () => {
    vi.mocked(getRecentlyAddedRecipeEntries).mockResolvedValue([]);

    await setupApp(await RecentlyAddedPage());

    expect(screen.queryAllByRole('group')).toEqual([]);
  });
});
