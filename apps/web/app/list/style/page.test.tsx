import type { Recipe } from '@cocktails/data';
import { getRecipeStyles, getRecipesByStyle } from '@cocktails/data/styles';
import { screen } from '@testing-library/react';
import { beforeEach, vi, describe, expect, it } from 'vitest';
import { getStyleListUrl, getStyleRecipesUrl } from '#/modules/url';
import { getJsonLdDocument } from '#/testing/jsonLd';
import { setupApp } from '#/vitest.setup';
import StyleListPage from './page';

vi.mock('@cocktails/data/styles', () => ({
  getRecipeStyles: vi.fn(),
  getRecipesByStyle: vi.fn(),
}));

const testRecipe: Recipe = {
  name: 'Zombie',
  slug: 'zombie',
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
};

const testStyles = [
  {
    slug: 'tiki',
    name: 'Tiki',
    description: 'Tropical drinks in the tiki tradition.',
  },
  {
    slug: 'julep',
    name: 'Julep',
    description: 'Spirit packed in crushed ice with fresh mint.',
  },
];

beforeEach(() => {
  vi.mocked(getRecipeStyles).mockReturnValue(testStyles);
  // Tiki carries recipes, julep does not: only tiki gets a row.
  vi.mocked(getRecipesByStyle).mockImplementation(async (slug: string) =>
    slug === 'tiki' ? [testRecipe] : [],
  );
});

describe('StyleListPage', () => {
  it('lists the styles that carry recipes, linking to their lists', async () => {
    await setupApp(await StyleListPage());

    expect(screen.getByText('Cocktails by Style')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /tiki/i })).toHaveAttribute(
      'href',
      '/list/style/tiki',
    );
    expect(screen.queryByRole('link', { name: /julep/i })).not.toBeInTheDocument();
  });

  it('emits the page as a CollectionPage listing the styles with recipes, with a breadcrumb', async () => {
    await setupApp(await StyleListPage());

    const page = getJsonLdDocument('CollectionPage');
    expect(page).toMatchObject({
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: 'Cocktails by Style',
      url: `https://indexoti.ca${getStyleListUrl()}`,
    });

    const itemList = page['mainEntity'] as Record<string, unknown>;
    const items = itemList['itemListElement'] as Record<string, unknown>[];
    // Julep carries no recipe, so no page of its own: it has no row either.
    expect(items).toEqual([
      {
        '@type': 'ListItem',
        position: 1,
        name: 'Tiki',
        url: `https://indexoti.ca${getStyleRecipesUrl({ slug: 'tiki' })}`,
      },
    ]);
    expect(itemList['numberOfItems']).toBe(items.length);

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
        name: 'Cocktails by Style',
        item: `https://indexoti.ca${getStyleListUrl()}`,
      },
    ]);
  });

  it('shows each style with its description', async () => {
    await setupApp(await StyleListPage());

    expect(
      screen.getByText('Tropical drinks in the tiki tradition.'),
    ).toBeInTheDocument();
  });
});
