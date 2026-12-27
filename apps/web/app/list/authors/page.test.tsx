import { getAllRecipes, getRecipe } from '@cocktails/data/recipes';
import type * as RecipesModule from '@cocktails/data/recipes';
import { screen, within } from '@testing-library/react';
import mockRouter from 'next-router-mock';
import { vi, beforeEach, describe, it, expect } from 'vitest';
import { getAuthorRecipesUrl } from '#/modules/url';
import { setupApp } from '#/vitest.setup';
import AuthorListPage from './page';

vi.mock('@cocktails/data/recipes', async (importOriginal) => ({
  ...(await importOriginal<typeof RecipesModule>()),
  getAllRecipes: vi.fn(),
}));

// Real author from the codebase with multiple recipes
const KNOWN_AUTHOR = 'Garret Richard';

const testRecipes = await Promise.all([
  getRecipe(
    { type: 'book', slug: 'tropical-standard' },
    'daiquiri',
    '02_Preparations - Shaken - Up',
  ),
  getRecipe(
    { type: 'book', slug: 'tropical-standard' },
    'mojito',
    '04_Preparations - Shaken - Collins',
  ),
]);

beforeEach(() => {
  vi.mocked(getAllRecipes).mockResolvedValue(testRecipes);
});

describe('AuthorListPage', () => {
  it('shows search input, title and list', async () => {
    await setupApp(await AuthorListPage());

    expect(screen.getByText('All Authors')).toBeInTheDocument();
    expect(screen.getByRole('searchbox')).toBeInTheDocument();
    // Grouped by first letter: one <ul> of rows per letter group.
    expect(screen.getAllByRole('list')).not.toHaveLength(0);
  });

  it('typing filters author list', async () => {
    const { user } = await setupApp(await AuthorListPage());

    const input = screen.getByRole('searchbox');
    await user.type(input, 'garret');

    const resultList = screen.getByRole('list');
    expect(resultList).toHaveTextContent(KNOWN_AUTHOR);
  });

  it('clearing search shows all authors grouped by letter', async () => {
    mockRouter.setCurrentUrl('?search=garret');
    const { user } = await setupApp(await AuthorListPage());

    const input = screen.getByRole('searchbox');
    await user.clear(input);

    const groups = screen.getAllByRole('group');
    expect(groups.length).toBeGreaterThan(0);
  });

  it('URL updates with search param when typing', async () => {
    const onUrlUpdate = vi.fn();
    const { user } = await setupApp(await AuthorListPage(), {
      nuqsOptions: { onUrlUpdate },
    });

    const input = screen.getByRole('searchbox');
    await user.type(input, 'john');

    expect(onUrlUpdate).toHaveBeenLastCalledWith(
      expect.objectContaining({ queryString: '?search=john' }),
    );
  });

  it('shows no results when search has no matches', async () => {
    const { user } = await setupApp(await AuthorListPage());

    const input = screen.getByRole('searchbox');
    await user.type(input, 'xyznonexistent');

    expect(screen.getByText('No results found')).toBeInTheDocument();
  });

  it('does not show SearchAllLink when no results (not searching recipes)', async () => {
    const { user } = await setupApp(await AuthorListPage());

    const input = screen.getByRole('searchbox');
    await user.type(input, 'xyznonexistent');

    expect(screen.getByText('No results found')).toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: /search all recipes/i }),
    ).not.toBeInTheDocument();
  });

  it('author items link to correct author recipes pages', async () => {
    await setupApp(await AuthorListPage());

    const link = screen.getByRole('link', { name: new RegExp(KNOWN_AUTHOR, 'i') });
    expect(link).toHaveAttribute('href', getAuthorRecipesUrl(KNOWN_AUTHOR));
  });

  it('loads with search term from URL', async () => {
    mockRouter.setCurrentUrl('?search=garret');
    await setupApp(await AuthorListPage());

    const input = screen.getByRole('searchbox');
    expect(input).toHaveValue('garret');

    const resultList = screen.getByRole('list');
    expect(resultList).toHaveTextContent(KNOWN_AUTHOR);
  });

  it('groups authors by first letter when not searching', async () => {
    await setupApp(await AuthorListPage());

    const groups = screen.getAllByRole('group');
    expect(groups.length).toBeGreaterThan(0);

    const firstGroup = groups[0]!;
    const items = within(firstGroup).getAllByRole('listitem');
    expect(items.length).toBeGreaterThan(0);
  });

  it('shows recipe count for each author', async () => {
    await setupApp(await AuthorListPage());

    const link = screen.getByRole('link', { name: new RegExp(KNOWN_AUTHOR, 'i') });
    expect(link).toHaveTextContent(/\d+/);
  });
});
