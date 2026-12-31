import type { Recipe } from '@cocktails/data';
import {
  getRecipeStyle,
  getRecipeStyles,
  getRecipesByStyle,
} from '@cocktails/data/styles';
import { screen } from '@testing-library/react';
import { vi, describe, expect, it } from 'vitest';
import { buildCatalog } from '#/modules/catalog/buildCatalog';
import { getRecipeUrl } from '#/modules/url';
import { getJsonLdDocument } from '#/testing/jsonLd';
import { hangJson, serveJson, sharedJsonServer } from '#/testing/sharedJsonServer';
import { setupApp } from '#/vitest.setup';
import StyleRecipesPage, { generateMetadata } from './page';

// next-router-mock (the app-wide navigation mock) ships no notFound.
vi.mock(import('next/navigation'), async () => {
  const navigation = await import('next-router-mock/navigation');
  return {
    usePathname: navigation.usePathname,
    useParams: navigation.useParams,
    useRouter: navigation.useRouter,
    useSearchParams: navigation.useSearchParams,
    useSelectedLayoutSegment: navigation.useSelectedLayoutSegment,
    useSelectedLayoutSegments: navigation.useSelectedLayoutSegments,
    notFound: vi.fn(() => {
      throw new Error('NEXT_HTTP_ERROR_FALLBACK;404');
    }),
  };
});

vi.mock(import('@cocktails/data/styles'), () => ({
  getRecipeStyles: vi.fn(),
  getRecipeStyle: vi.fn(),
  getRecipesByStyle: vi.fn(),
}));

const mockRecipe = (name: string): Recipe => ({
  name,
  slug: name.toLowerCase().replaceAll(/\s+/g, '-'),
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

const tikiStyle = { slug: 'tiki', name: 'Tiki', description: 'Tropical drinks.' };
const zombie = mockRecipe('Zombie');
const fogCutter = mockRecipe('Fog Cutter');
const testRecipes: Recipe[] = [zombie, fogCutter];

/** The catalog as the page reads it: testRecipes keyed for the tiki style. */
const testCatalog = buildCatalog([
  { key: 'list/style/tiki', recipes: testRecipes, pickQuantity: () => undefined },
]);

vi.mocked(getRecipeStyles).mockReturnValue([tikiStyle]);
vi.mocked(getRecipeStyle).mockReturnValue(tikiStyle);
vi.mocked(getRecipesByStyle).mockResolvedValue(testRecipes);

/** The catalog handler the style page's list reads, for the test at hand. */
function serveCatalog(): void {
  sharedJsonServer.use(serveJson('/data/catalog.json', testCatalog));
}

describe('StyleRecipesPage', () => {
  it('titles the style page and describes it with its recipe count', async () => {
    const metadata = await generateMetadata({
      params: Promise.resolve({ slug: tikiStyle.slug }),
    });

    expect(metadata.title).toBe('Tiki · Cocktail style');
    expect(metadata.description).toBe(
      'Tropical drinks. 2 cocktail recipes in the Tiki style on Indexotica.',
    );
  });

  it('renders the searchable style recipe list', async () => {
    serveCatalog();
    await setupApp(await StyleRecipesPage({ params: Promise.resolve({ slug: 'tiki' }) }));

    expect(
      screen.getByRole('heading', { level: 1, name: 'Tiki Recipes' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('searchbox')).toBeInTheDocument();

    expect(screen.getByRole('link', { name: /zombie/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /fog cutter/i })).toBeInTheDocument();
  });

  it('shows the style description', async () => {
    serveCatalog();
    await setupApp(await StyleRecipesPage({ params: Promise.resolve({ slug: 'tiki' }) }));

    expect(screen.getByText('Tropical drinks.')).toBeInTheDocument();
  });

  it('emits the style’s list as a CollectionPage, under a trail from the style index', async () => {
    serveCatalog();
    await setupApp(await StyleRecipesPage({ params: Promise.resolve({ slug: 'tiki' }) }));

    const page = getJsonLdDocument('CollectionPage');
    expect(page).toMatchObject({
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: 'Tiki Recipes',
      description: 'Tropical drinks. 2 cocktail recipes in the Tiki style on Indexotica.',
      url: 'https://indexoti.ca/list/style/tiki/',
    });

    expect(page['mainEntity']).toEqual({
      '@type': 'ItemList',
      numberOfItems: testRecipes.length,
      itemListElement: [
        {
          '@type': 'ListItem',
          position: 1,
          name: 'Zombie',
          url: `https://indexoti.ca${getRecipeUrl(zombie)}/`,
        },
        {
          '@type': 'ListItem',
          position: 2,
          name: 'Fog Cutter',
          url: `https://indexoti.ca${getRecipeUrl(fogCutter)}/`,
        },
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
        name: 'Cocktails by Style',
        item: 'https://indexoti.ca/list/style/',
      },
      {
        '@type': 'ListItem',
        position: 3,
        name: 'Tiki Recipes',
        item: 'https://indexoti.ca/list/style/tiki/',
      },
    ]);
  });

  it('links to recipe detail pages', async () => {
    serveCatalog();
    await setupApp(await StyleRecipesPage({ params: Promise.resolve({ slug: 'tiki' }) }));

    expect(screen.getByRole('link', { name: /zombie/i })).toHaveAttribute(
      'href',
      getRecipeUrl(zombie),
    );
  });

  it('renders not found for an unknown style', async () => {
    await expect(
      StyleRecipesPage({ params: Promise.resolve({ slug: 'spritz' }) }),
    ).rejects.toThrow('NEXT_HTTP_ERROR_FALLBACK;404');
    expect(getRecipesByStyle).not.toHaveBeenCalledWith('spritz');
  });

  it('renders no recipe rows when the catalog lacks the page key', async () => {
    sharedJsonServer.use(serveJson('/data/catalog.json', buildCatalog([])));

    await setupApp(await StyleRecipesPage({ params: Promise.resolve({ slug: 'tiki' }) }));

    expect(screen.queryByText('Zombie')).not.toBeInTheDocument();
  });

  it('shows the loading state before the catalog lands', async () => {
    sharedJsonServer.use(hangJson('/data/catalog.json'));

    await setupApp(await StyleRecipesPage({ params: Promise.resolve({ slug: 'tiki' }) }));

    // The page bakes its first rows: the list reads as content before the
    // catalog lands, its region still marked busy.
    const list = screen.getByRole('group', { name: /all recipes/i });
    expect(list.closest('[aria-busy="true"]')).not.toBeNull();
    expect(list).toHaveTextContent('Zombie');
  });
});
