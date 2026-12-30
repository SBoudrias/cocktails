import { describe, expect, it, vi } from 'vitest';
import type { Recipe } from '../types/Recipe.ts';
import { getAuthorCredits, getBarCredits } from './credits.ts';
import { getRecipeIndex } from './recipe-index.ts';
import { getAllRecipes } from './recipes';

vi.mock(import('./recipes'), () => ({ getAllRecipes: vi.fn() }));

const source = {
  type: 'book',
  name: 'Test Book',
  slug: 'test-book',
  link: '',
  description: '',
  recipeAmount: 1,
} satisfies Recipe['source'];

/** A recipe named by its slug, crediting the attributions it is given. */
function recipeCrediting(slug: string, attributions: Recipe['attributions']): Recipe {
  return {
    name: slug,
    slug,
    source,
    attributions,
    ingredients: [],
    preparation: 'shaken',
    served_on: 'up',
    glassware: 'coupe',
    refs: [],
  };
}

/** Drop the memoized data reads a previous test's mocks filled. */
function clearDataCaches(): void {
  for (const cache of globalThis.__cocktailsDataCaches ?? []) cache.clear();
}

describe('getAuthorCredits', () => {
  it('counts a recipe once per author, even when it credits them twice', async () => {
    clearDataCaches();
    vi.mocked(getAllRecipes).mockResolvedValue([
      // The same writer and adapter is one reference, not two.
      recipeCrediting('r1', [
        { relation: 'recipe author', source: 'Jeff Berry' },
        { relation: 'adapted by', source: 'Jeff Berry' },
      ]),
      recipeCrediting('r2', [{ relation: 'recipe author', source: 'Jeff Berry' }]),
      recipeCrediting('r3', [{ relation: 'adapted by', source: 'Jeff Berry' }]),
    ]);

    expect(await getAuthorCredits()).toEqual([
      { slug: 'jeff-berry', name: 'Jeff Berry', recipeCount: 3 },
    ]);
  });

  it('ignores book attributions and lists authors by name', async () => {
    clearDataCaches();
    vi.mocked(getAllRecipes).mockResolvedValue([
      recipeCrediting('r1', [
        { relation: 'book', source: 'Zed Book' },
        { relation: 'recipe author', source: 'Zed Author' },
      ]),
      recipeCrediting('r2', [{ relation: 'adapted by', source: 'Ada Author' }]),
    ]);

    expect(await getAuthorCredits()).toEqual([
      { slug: 'ada-author', name: 'Ada Author', recipeCount: 1 },
      { slug: 'zed-author', name: 'Zed Author', recipeCount: 1 },
    ]);
  });

  it('keeps the first credited spelling of a name', async () => {
    clearDataCaches();
    vi.mocked(getAllRecipes).mockResolvedValue([
      recipeCrediting('r1', [
        { relation: 'recipe author', source: 'Jeff Berry' },
        { relation: 'adapted by', source: 'jeff berry' },
      ]),
      recipeCrediting('r2', [{ relation: 'recipe author', source: 'jeff berry' }]),
    ]);

    expect(await getAuthorCredits()).toEqual([
      { slug: 'jeff-berry', name: 'Jeff Berry', recipeCount: 2 },
    ]);
  });
});

describe('getBarCredits', () => {
  it('keeps bars of the same name in different cities apart', async () => {
    clearDataCaches();
    vi.mocked(getAllRecipes).mockResolvedValue([
      recipeCrediting('r1', [{ relation: 'bar', source: 'Trader Vic' }]),
      recipeCrediting('r2', [
        { relation: 'bar', source: 'Trader Vic', location: 'Oakland, CA' },
      ]),
      recipeCrediting('r3', [
        { relation: 'bar', source: 'Trader Vic', location: 'Oakland, CA' },
      ]),
    ]);

    expect(await getBarCredits()).toEqual([
      { slug: 'trader-vic', name: 'Trader Vic', recipeCount: 1 },
      {
        slug: 'trader-vic-oakland-ca',
        name: 'Trader Vic',
        location: 'Oakland, CA',
        recipeCount: 2,
      },
    ]);
  });

  it('keeps the first bar name and the latest stated location', async () => {
    clearDataCaches();
    vi.mocked(getAllRecipes).mockResolvedValue([
      recipeCrediting('r1', [
        { relation: 'bar', source: 'Trader Vic', location: 'Oakland, CA' },
        { relation: 'bar', source: 'TRADER VIC', location: 'Oakland CA' },
      ]),
    ]);

    expect(await getBarCredits()).toEqual([
      {
        slug: 'trader-vic-oakland-ca',
        name: 'Trader Vic',
        location: 'Oakland CA',
        recipeCount: 1,
      },
    ]);
  });

  it('counts a recipe once per bar, even when it credits it twice', async () => {
    clearDataCaches();
    vi.mocked(getAllRecipes).mockResolvedValue([
      recipeCrediting('r1', [
        { relation: 'bar', source: 'Sunken Harbor Club', location: 'Brooklyn, NY' },
        { relation: 'bar', source: 'Sunken Harbor Club', location: 'Brooklyn, NY' },
      ]),
      recipeCrediting('r2', [
        { relation: 'bar', source: 'Sunken Harbor Club', location: 'Brooklyn, NY' },
      ]),
    ]);

    expect(await getBarCredits()).toEqual([
      {
        slug: 'sunken-harbor-club-brooklyn-ny',
        name: 'Sunken Harbor Club',
        location: 'Brooklyn, NY',
        recipeCount: 2,
      },
    ]);
  });
});

describe('credits against the recipe index', () => {
  /** The recipes both index comparisons credit. */
  function mockIndexRecipes(): void {
    vi.mocked(getAllRecipes).mockResolvedValue([
      recipeCrediting('r1', [
        { relation: 'recipe author', source: 'Jeff Berry' },
        { relation: 'bar', source: 'Smuggler', location: 'San Francisco' },
      ]),
      recipeCrediting('r2', [
        { relation: 'adapted by', source: 'Jeff Berry' },
        { relation: 'bar', source: 'Smuggler', location: 'San Francisco' },
      ]),
      recipeCrediting('r3', [{ relation: 'bar', source: 'Quiet Bar' }]),
    ]);
  }

  it('counts the recipes the index files under each author', async () => {
    clearDataCaches();
    mockIndexRecipes();
    const { byAuthor } = await getRecipeIndex();

    for (const { slug, recipeCount } of await getAuthorCredits()) {
      expect(byAuthor.get(slug)?.map((recipe) => recipe.slug)).toHaveLength(recipeCount);
    }
  });

  it('counts the recipes the index files under each bar', async () => {
    clearDataCaches();
    mockIndexRecipes();
    const { byBar } = await getRecipeIndex();

    for (const { slug, recipeCount } of await getBarCredits()) {
      expect(byBar.get(slug)?.map((recipe) => recipe.slug)).toHaveLength(recipeCount);
    }
  });
});
