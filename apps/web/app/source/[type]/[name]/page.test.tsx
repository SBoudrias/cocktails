import type { Book, Podcast, YoutubeChannel } from '@cocktails/data';
import { getRecipesFromSource } from '@cocktails/data/recipes';
import type * as RecipesModule from '@cocktails/data/recipes';
import { getSource } from '@cocktails/data/sources';
import type * as SourcesModule from '@cocktails/data/sources';
import { screen } from '@testing-library/react';
import mockRouter from 'next-router-mock';
import { describe, expect, it, vi } from 'vitest';
import { getSourceUrl } from '#/modules/url';
import { getJsonLdDocument, getJsonLdDocuments } from '#/testing/jsonLd';
import { mockRecipe } from '#/testing/mockRecipe';
import { searchNoMatches } from '#/testing/searchNoMatches';
import { setupApp } from '#/vitest.setup';
import SourcePage, { generateMetadata } from './page';

vi.mock(import('@cocktails/data/recipes'), async (importOriginal) => ({
  ...(await importOriginal<typeof RecipesModule>()),
  getRecipesFromSource: vi.fn(),
}));
vi.mock(import('@cocktails/data/sources'), async (importOriginal) => ({
  ...(await importOriginal<typeof SourcesModule>()),
  getSource: vi.fn(),
}));

/**
 * Every source and recipe on these pages is synthetic: what the page renders
 * is asserted against the fixtures built in this file, never against the
 * real data corpus. Adding recipes or sources to the corpus cannot break
 * these tests; the corpus itself is covered by the @cocktails/data module
 * tests.
 */

const youtubeSource: YoutubeChannel = {
  type: 'youtube-channel',
  name: 'Test Channel',
  slug: 'test-channel',
  links: ['https://example.com'],
  description: 'Test channel description',
  recipeAmount: 2,
};

const altYoutubeSource: YoutubeChannel = {
  type: 'youtube-channel',
  name: 'Other Test Channel',
  slug: 'other-test-channel',
  links: ['https://example.com'],
  description: 'Other test channel description',
  recipeAmount: 1,
};

const chapterBook: Book = {
  type: 'book',
  name: 'Test Chapter Book',
  slug: 'test-chapter-book',
  link: 'https://example.com',
  description: 'Test chapter book description',
  recipeAmount: 5,
};

const plainBook: Book = {
  type: 'book',
  name: 'Test Plain Book',
  slug: 'test-plain-book',
  link: 'https://example.com',
  description: 'Test plain book description',
  recipeAmount: 1,
};

const [mezcalMargarita, testDaiquiri] = [
  mockRecipe('Test Mezcal Margarita', { source: youtubeSource }),
  mockRecipe('Test Daiquiri', { source: youtubeSource }),
];

const hotDiggityDaiquiri = mockRecipe('Test Hot Diggity Daiquiri', {
  source: altYoutubeSource,
});

const firstChapter = { order: 1, name: 'Test First Chapter' } as const;
const secondChapter = { order: 2, name: 'Test Second Chapter' } as const;

/** A book ref pinning the recipe to one of the book's pages. */
const bookPage = (page: number) =>
  ({ type: 'book', title: chapterBook.name, page }) as const;

const chapterRecipes = [
  mockRecipe('Test Aku Aku', {
    source: chapterBook,
    chapter: firstChapter,
    refs: [bookPage(10)],
  }),
  mockRecipe('Test Pupule', {
    source: chapterBook,
    chapter: firstChapter,
    refs: [bookPage(20)],
  }),
  mockRecipe('Test Three Dots', {
    source: chapterBook,
    chapter: firstChapter,
    refs: [bookPage(30)],
  }),
  mockRecipe('Test Suffering Bastard', {
    source: chapterBook,
    chapter: secondChapter,
    refs: [bookPage(40)],
  }),
  mockRecipe('Test Zombie', {
    source: chapterBook,
    chapter: { order: 9, name: 'Test Ninth Chapter' },
    refs: [bookPage(50)],
  }),
];

const plainBookRecipes = [mockRecipe('Test Caribbean Punch', { source: plainBook })];

const podcastSource: Podcast = {
  type: 'podcast',
  name: 'Test Podcast',
  slug: 'test-podcast',
  link: 'https://example.com/podcast',
  description: 'Test podcast description',
  recipeAmount: 1,
};

const podcastRecipes = [mockRecipe('Test Podcast Punch', { source: podcastSource })];

vi.mocked(getSource).mockImplementation(async (type, slug) => {
  if (type === 'youtube-channel' && slug === youtubeSource.slug) return youtubeSource;
  if (type === 'youtube-channel' && slug === altYoutubeSource.slug) {
    return altYoutubeSource;
  }
  if (type === 'book' && slug === chapterBook.slug) return chapterBook;
  if (type === 'book' && slug === plainBook.slug) return plainBook;
  if (type === 'podcast' && slug === podcastSource.slug) return podcastSource;
  throw new Error(`no test source: ${type}/${slug}`);
});

vi.mocked(getRecipesFromSource).mockImplementation(async (source) => {
  if (source.slug === youtubeSource.slug) return [mezcalMargarita, testDaiquiri];
  if (source.slug === altYoutubeSource.slug) return [hotDiggityDaiquiri];
  if (source.slug === chapterBook.slug) return chapterRecipes;
  if (source.slug === plainBook.slug) return plainBookRecipes;
  if (source.slug === podcastSource.slug) return podcastRecipes;
  return [];
});

/** The page of one of the file's sources. */
async function getSourcePage(source: Book | YoutubeChannel | Podcast) {
  return SourcePage({
    params: Promise.resolve({ type: source.type, name: source.slug }),
  });
}

describe('SourcePage', () => {
  it('titles the page by the source and its kind, and counts its recipes', async () => {
    localStorage.clear();
    const metadata = await generateMetadata({
      params: Promise.resolve({ type: youtubeSource.type, name: youtubeSource.slug }),
    });

    expect(metadata.title).toBe('Test Channel · YouTube channel');
    expect(metadata.description).toBe(
      'Test Channel — 2 cocktail recipes indexed from this YouTube channel. Test channel description.',
    );
  });

  it('gives the page the source name as its one <h1>', async () => {
    localStorage.clear();
    await setupApp(await getSourcePage(youtubeSource));

    // The about card's header is the page's only heading: the source pages
    // used to render no h1 at all.
    expect(
      screen.getByRole('heading', { level: 1, name: youtubeSource.name }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
  });

  describe('structured data', () => {
    it('emits the channel as an Organization and the page in a breadcrumb', async () => {
      localStorage.clear();
      await setupApp(await getSourcePage(youtubeSource));

      expect(getJsonLdDocuments().map((document_) => document_['@type'])).toEqual([
        'Organization',
        'BreadcrumbList',
      ]);
      expect(getJsonLdDocument('Organization')).toMatchInlineSnapshot(`
        {
          "@context": "https://schema.org",
          "@type": "Organization",
          "description": "Test channel description",
          "name": "Test Channel",
          "sameAs": [
            "https://example.com",
          ],
          "url": "https://indexoti.ca/source/youtube-channel/test-channel/",
        }
      `);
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
          name: youtubeSource.name,
          item: `https://indexoti.ca${getSourceUrl(youtubeSource)}/`,
        },
      ]);
    });

    it('emits a book as a Book, with the book page as its url', async () => {
      localStorage.clear();
      await setupApp(await getSourcePage(plainBook));

      expect(getJsonLdDocument('Book')).toMatchInlineSnapshot(`
        {
          "@context": "https://schema.org",
          "@type": "Book",
          "description": "Test plain book description",
          "name": "Test Plain Book",
          "sameAs": [
            "https://example.com",
          ],
          "url": "https://indexoti.ca/source/book/test-plain-book/",
        }
      `);
      expect(
        screen.getByRole('heading', { level: 1, name: plainBook.name }),
      ).toBeInTheDocument();
    });

    it('emits a podcast as a PodcastSeries', async () => {
      localStorage.clear();
      await setupApp(await getSourcePage(podcastSource));

      expect(getJsonLdDocument('PodcastSeries')).toMatchInlineSnapshot(`
        {
          "@context": "https://schema.org",
          "@type": "PodcastSeries",
          "description": "Test podcast description",
          "name": "Test Podcast",
          "sameAs": [
            "https://example.com/podcast",
          ],
          "url": "https://indexoti.ca/source/podcast/test-podcast/",
        }
      `);
    });
  });

  describe('basic rendering', () => {
    it('renders SearchHeader with searchbox', async () => {
      localStorage.clear();
      await setupApp(await getSourcePage(youtubeSource));

      expect(screen.getByRole('searchbox')).toBeInTheDocument();
    });

    it('renders recipe list with header', async () => {
      localStorage.clear();
      await setupApp(await getSourcePage(youtubeSource));

      expect(screen.getByRole('group', { name: 'All Recipes' })).toBeInTheDocument();
      expect(
        screen.getByRole('link', { name: /test mezcal margarita/i }),
      ).toHaveTextContent(youtubeSource.name);
    });
  });

  describe('search functionality', () => {
    it('search filters recipes within source', async () => {
      localStorage.clear();
      const { user } = await setupApp(await getSourcePage(youtubeSource));

      const input = screen.getByRole('searchbox');
      await user.type(input, 'margarita');

      const resultList = screen.getByRole('list');
      expect(resultList).toHaveTextContent(mezcalMargarita.name);
      expect(resultList).not.toHaveTextContent(testDaiquiri.name);
    });

    it('URL updates with search param', async () => {
      localStorage.clear();
      const onUrlUpdate = vi.fn();
      const { user } = await setupApp(await getSourcePage(youtubeSource), {
        nuqsOptions: { onUrlUpdate },
      });

      const input = screen.getByRole('searchbox');
      await user.type(input, 'margarita');

      expect(onUrlUpdate).toHaveBeenLastCalledWith(
        expect.objectContaining({ queryString: '?search=margarita' }),
      );
    });

    it('shows SearchAllLink in no results state', async () => {
      localStorage.clear();
      const { user } = await setupApp(await getSourcePage(youtubeSource));

      await searchNoMatches(user);

      expect(
        screen.getByRole('heading', { name: 'No results found' }),
      ).toBeInTheDocument();
      expect(
        screen.getByRole('link', { name: /search all recipes/i }),
      ).toBeInTheDocument();
    });

    it('loads with search term from URL', async () => {
      localStorage.clear();
      mockRouter.setCurrentUrl('?search=margarita');
      await setupApp(await getSourcePage(youtubeSource));

      const input = screen.getByRole('searchbox');
      expect(input).toHaveValue('margarita');

      const resultList = screen.getByRole('list');
      expect(resultList).toHaveTextContent(mezcalMargarita.name);
    });

    it('clearing search restores full page content', async () => {
      localStorage.clear();
      mockRouter.setCurrentUrl('?search=margarita');
      const { user } = await setupApp(await getSourcePage(youtubeSource));

      // Clear the search
      const clearButton = screen.getByRole('button', { name: /clear/i });
      await user.click(clearButton);

      expect(screen.getByRole('group', { name: 'All Recipes' })).toBeInTheDocument();
    });

    it('search works with the alternate channel recipes', async () => {
      localStorage.clear();
      const { user } = await setupApp(await getSourcePage(altYoutubeSource));

      const input = screen.getByRole('searchbox');
      await user.type(input, 'daiquiri');

      const resultList = screen.getByRole('list');
      expect(resultList).toHaveTextContent(hotDiggityDaiquiri.name);
    });
  });
});

describe('SourcePage - Book sources', () => {
  describe('book with chapters', () => {
    it('renders grouping toggle for books with chapters', async () => {
      localStorage.clear();
      await setupApp(await getSourcePage(chapterBook));

      expect(
        screen.getByRole('radiogroup', { name: /recipe grouping/i }),
      ).toBeInTheDocument();
      expect(screen.getByRole('radio', { name: /by chapter/i })).toBeInTheDocument();
      expect(screen.getByRole('radio', { name: /a-z/i })).toBeInTheDocument();
    });

    it('keeps the browse-book link off the book’s own page', async () => {
      localStorage.clear();
      await setupApp(await getSourcePage(chapterBook));

      expect(
        screen.queryByRole('link', { name: /browse book/i }),
      ).not.toBeInTheDocument();
    });

    it('defaults to chapter grouping view', async () => {
      localStorage.clear();
      await setupApp(await getSourcePage(chapterBook));

      // Check that chapter toggle shows chapter is selected
      expect(screen.getByRole('radio', { name: /by chapter/i })).toHaveAttribute(
        'aria-checked',
        'true',
      );
      // Chapter names appear as group headers
      expect(screen.getByText(firstChapter.name)).toBeInTheDocument();
      expect(screen.getByText(secondChapter.name)).toBeInTheDocument();
    });

    it('switches to alphabetical view when A-Z is clicked', async () => {
      localStorage.clear();
      const { user } = await setupApp(await getSourcePage(chapterBook));

      const azButton = screen.getByRole('radio', { name: /a-z/i });
      await user.click(azButton);

      // Should now show alphabetical groups
      expect(azButton).toHaveAttribute('aria-checked', 'true');
      // Every fixture recipe name starts with 'Test', so the group is 'T'.
      expect(screen.getByRole('group', { name: 'T' })).toBeInTheDocument();
    });

    it('persists grouping preference in localStorage', async () => {
      localStorage.clear();
      const { user } = await setupApp(await getSourcePage(chapterBook));

      // Switch to A-Z
      await user.click(screen.getByRole('radio', { name: /a-z/i }));

      expect(localStorage.getItem('book-grouping')).toBe('"alphabetical"');
    });

    it('loads grouping preference from localStorage', async () => {
      localStorage.clear();
      localStorage.setItem('book-grouping', '"alphabetical"');

      await setupApp(await getSourcePage(chapterBook));

      expect(screen.getByRole('radio', { name: /a-z/i })).toHaveAttribute(
        'aria-checked',
        'true',
      );
    });

    it('hides grouping toggle when searching', async () => {
      localStorage.clear();
      const { user } = await setupApp(await getSourcePage(chapterBook));

      // Toggle visible initially
      expect(
        screen.getByRole('radiogroup', { name: /recipe grouping/i }),
      ).toBeInTheDocument();

      const input = screen.getByRole('searchbox');
      await user.type(input, 'zombie');

      // Toggle should be hidden during search
      expect(
        screen.queryByRole('group', { name: /recipe grouping/i }),
      ).not.toBeInTheDocument();
    });

    it('shows recipes grouped by chapter with correct sorting', async () => {
      localStorage.clear();
      await setupApp(await getSourcePage(chapterBook));

      // Verify the first chapter's group is present
      const lists = screen.getAllByRole('list');
      const mainList = lists.find((list) =>
        list.textContent?.includes(firstChapter.name),
      );
      expect(mainList).toBeDefined();

      // Verify the first chapter's recipes are present
      expect(screen.getByRole('link', { name: /test three dots/i })).toBeInTheDocument();
      expect(screen.getByRole('link', { name: /test pupule/i })).toBeInTheDocument();
      // The chapter is the group header; rows must not repeat it under the name
      const row = screen.getByRole('link', { name: /test pupule/i });
      expect(row).toHaveTextContent(chapterBook.name);
      expect(row).not.toHaveTextContent(firstChapter.name);
    });

    it('keeps the chapter in the row secondary text in A-Z view', async () => {
      localStorage.clear();
      const { user } = await setupApp(await getSourcePage(chapterBook));

      await user.click(screen.getByRole('radio', { name: /a-z/i }));

      expect(screen.getByRole('link', { name: /test pupule/i })).toHaveTextContent(
        `${chapterBook.name} · ${firstChapter.name}`,
      );
    });

    it('shows one index-bar dot per chapter in chapter mode', async () => {
      localStorage.clear();
      await setupApp(await getSourcePage(chapterBook));

      // The bar draws position markers, one per group, labelled by
      // chapter for assistive tech
      const nav = screen.getByRole('navigation', { name: /group index/i });
      expect(nav.textContent).toBe('');
      expect(
        screen.getByRole('button', { name: `Jump to ${firstChapter.name}` }),
      ).toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: `Jump to ${secondChapter.name}` }),
      ).toBeInTheDocument();
    });

    it('switches the index bar domain when toggling grouping mode', async () => {
      localStorage.clear();
      const { user } = await setupApp(await getSourcePage(chapterBook));

      // Chapter mode first: chapter-labelled dots
      expect(
        screen.getByRole('button', { name: `Jump to ${firstChapter.name}` }),
      ).toBeInTheDocument();

      await user.click(screen.getByRole('radio', { name: /a-z/i }));

      // Alphabetical mode: every fixture recipe starts with 'Test', so the
      // list collapses to one group and there is nothing to jump between —
      // the bar is gone
      expect(
        screen.queryByRole('button', { name: `Jump to ${firstChapter.name}` }),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByRole('navigation', { name: /group index/i }),
      ).not.toBeInTheDocument();
    });
  });

  describe('book without chapters', () => {
    it('does not render grouping toggle for books without chapters', async () => {
      localStorage.clear();
      await setupApp(await getSourcePage(plainBook));

      expect(
        screen.queryByRole('group', { name: /recipe grouping/i }),
      ).not.toBeInTheDocument();
    });

    it('shows recipes grouped alphabetically by default', async () => {
      localStorage.clear();
      await setupApp(await getSourcePage(plainBook));

      // The fixture recipe's name decides the group, not the corpus.
      expect(screen.getByRole('group', { name: 'T' })).toBeInTheDocument();
    });
  });
});
