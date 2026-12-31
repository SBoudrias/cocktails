import type { Recipe } from '@cocktails/data';
import { getAllRecipes } from '@cocktails/data/recipes';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import mockRouter from 'next-router-mock';
import { renderToString } from 'react-dom/server';
import { vi, describe, it, onTestFinished } from 'vitest';
// The app's client setup: enables nuqs history sync, as in the browser.
import '#/instrumentation-client';
import { buildSearchIndex, toSearchIndexItems } from '#/modules/search/buildSearchIndex';
import { getRecipeListUrl, getRecipeUrl } from '#/modules/url';
import { withAppAdapter } from '#/testing/appAdapter';
import { getJsonLdDocument } from '#/testing/jsonLd';
import { getListOutline } from '#/testing/listOutline';
import { mockRecipe } from '#/testing/mockRecipe';
import { serveJson, sharedJsonServer } from '#/testing/sharedJsonServer';
import { setupApp } from '#/vitest.setup';
import RecipesPage, { generateMetadata } from './page';

vi.mock(import('@cocktails/data/recipes'), async () => {
  const actual = await vi.importActual('@cocktails/data/recipes');
  return {
    ...actual,
    getAllRecipes: vi.fn(),
  };
});

const mojito = mockRecipe('Mojito');
const margarita = mockRecipe('Margarita');
const maiTai = mockRecipe('Mai Tai');
const daiquiri = mockRecipe('Daiquiri');
const theLastWord = mockRecipe('The Last Word');

const testRecipes: Recipe[] = [mojito, margarita, maiTai, daiquiri, theLastWord];

vi.mocked(getAllRecipes).mockResolvedValue(testRecipes);

/** Point the recipe loader at a fixture list for the test at hand. */
function mockRecipes(recipes: Recipe[]): void {
  vi.mocked(getAllRecipes).mockResolvedValue(recipes);
  onTestFinished(() => {
    vi.mocked(getAllRecipes).mockResolvedValue(testRecipes);
  });
}

/** 300 "A" recipes (the prerendered rows) and one "Z" recipe past them. */
function mockLongList() {
  const firstApple = mockRecipe('Apple 1');
  const moreApples = Array.from({ length: 299 }, (_, index) =>
    mockRecipe(`Apple ${index + 2}`),
  );
  const zombie = mockRecipe('Zombie');
  return { firstApple, zombie, recipes: [firstApple, ...moreApples, zombie] };
}

/**
 * The flight tests' harness: the rendered page, a dot lookup by group
 * label, and a setter that moves the sticky slot's group the way virtuoso
 * does — the mutation the component's observer reads as a report. The
 * default data groups the recipes under D(0), L(1), M(2), M the last group.
 */
async function setupFlightHarness() {
  await setupApp(await RecipesPage());
  const nav = screen.getByRole('navigation', { name: 'Alphabet index' });
  const dot = (label: string) =>
    within(nav).getByRole('button', { name: `Jump to ${label}` });
  const stickySlot = document.querySelector<HTMLDivElement>(
    '[role="list"] div.sticky [data-item-index]',
  );
  const reportTopGroup = (groupIndex: number) => {
    stickySlot?.setAttribute('data-item-index', String(groupIndex));
  };
  // A rail jump whose flight opens with the list already scrolling
  const jumpTo = async (label: string) => {
    fireEvent.click(dot(label), { detail: 0 });
    await act(async () => {
      fireEvent.scroll(window);
    });
  };
  return { dot, reportTopGroup, jumpTo };
}

describe('RecipesPage', () => {
  it('titles the list page and counts every recipe in its description', async () => {
    const metadata = await generateMetadata();

    expect(metadata.title).toBe('All Recipes');
    expect(metadata.description).toBe(
      `Every cocktail recipe on Indexotica: ${testRecipes.length} drinks from books, bars, YouTube channels and podcasts.`,
    );
  });

  it('renders search input and recipe list', async () => {
    await setupApp(await RecipesPage());

    expect(screen.getByRole('searchbox')).toBeInTheDocument();
    expect(screen.getByRole('list')).toHaveTextContent('Mojito');
    expect(screen.getByRole('list')).toHaveTextContent('Daiquiri');
    expect(screen.getAllByText('Test Source')).toHaveLength(testRecipes.length);
  });

  it('always identifies recipes by source and book chapter', async () => {
    mockRecipes([
      mockRecipe('Book Chapter Recipe', {
        chapter: { order: 1, name: 'Classic Cocktails' },
        attributions: [
          { relation: 'recipe author', source: 'Recipe Author' },
          { relation: 'bar', source: 'Some Bar' },
        ],
      }),
      mockRecipe('Book Recipe'),
      mockRecipe('YouTube Recipe', {
        source: {
          type: 'youtube-channel',
          name: 'Test Channel',
          slug: 'test-channel',
          links: ['https://example.com'],
          description: 'Test description',
          recipeAmount: 1,
        },
      }),
      mockRecipe('Podcast Recipe', {
        source: {
          type: 'podcast',
          name: 'Test Podcast',
          slug: 'test-podcast',
          link: 'https://example.com',
          description: 'Test description',
          recipeAmount: 1,
        },
      }),
    ]);

    await setupApp(await RecipesPage());

    expect(
      within(screen.getByRole('link', { name: /book chapter recipe/i })).getByText(
        'Test Source · Classic Cocktails',
      ),
    ).toBeInTheDocument();
    expect(
      within(screen.getByRole('link', { name: /book recipe/i })).getByText('Test Source'),
    ).toBeInTheDocument();
    expect(
      within(screen.getByRole('link', { name: /youtube recipe/i })).getByText(
        'Test Channel',
      ),
    ).toBeInTheDocument();
    expect(
      within(screen.getByRole('link', { name: /podcast recipe/i })).getByText(
        'Test Podcast',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText('Recipe Author')).not.toBeInTheDocument();
    expect(screen.queryByText('Some Bar')).not.toBeInTheDocument();
  });

  it('typing in search filters the recipe list', async () => {
    const { user } = await setupApp(await RecipesPage());

    const input = screen.getByRole('searchbox');
    await user.type(input, 'moj');

    const resultList = screen.getByRole('list');
    expect(resultList).toHaveTextContent('Mojito');
    expect(resultList).not.toHaveTextContent('Daiquiri');
    expect(resultList).not.toHaveTextContent('Margarita');
  });

  it('clearing search shows all recipes grouped by letter', async () => {
    mockRouter.setCurrentUrl('?search=moj');
    const { user } = await setupApp(await RecipesPage());

    // Initially filtered
    const resultList = screen.getByRole('list');
    expect(resultList).toHaveTextContent('Mojito');
    expect(resultList).not.toHaveTextContent('Daiquiri');

    // Clear the search
    const clearButton = screen.getByRole('button', { name: /clear/i });
    await user.click(clearButton);

    // All recipes should be visible, grouped by letter
    expect(getListOutline()).toMatchInlineSnapshot(`
      [
        "D",
        "  Daiquiri",
        "L",
        "  The Last Word",
        "M",
        "  Mai Tai",
        "  Margarita",
        "  Mojito",
      ]
    `);
  });

  it('URL updates with search param when typing', async () => {
    const onUrlUpdate = vi.fn();
    const { user } = await setupApp(await RecipesPage(), {
      nuqsOptions: { onUrlUpdate },
    });

    const input = screen.getByRole('searchbox');
    await user.type(input, 'dai');

    // Check that URL was updated with search param
    expect(onUrlUpdate).toHaveBeenLastCalledWith(
      expect.objectContaining({ queryString: '?search=dai' }),
    );
  });

  it('matches beyond the name through the shared search index', async () => {
    const bartenderRecipe = mockRecipe('Bartender Special', {
      attributions: [{ relation: 'recipe author', source: 'Jane Doe' }],
    });
    const recipes = [...testRecipes, bartenderRecipe];
    mockRecipes(recipes);
    sharedJsonServer.use(
      serveJson('/data/search-index.json', buildSearchIndex(toSearchIndexItems(recipes))),
    );

    mockRouter.setCurrentUrl('?search=jane%20doe');
    await setupApp(await RecipesPage());

    // setupApp flushes the index load: the beyond-name match is already there.
    expect(screen.getByRole('list')).toHaveTextContent('Bartender Special');
  });

  it('shows no results when search has no matches', async () => {
    const { user } = await setupApp(await RecipesPage());

    const input = screen.getByRole('searchbox');
    await user.type(input, 'xyznonexistent');

    expect(screen.getByRole('heading', { name: 'No results found' })).toBeInTheDocument();
    expect(screen.getByText(/No recipes or ingredients matched/)).toBeInTheDocument();
  });

  it('suggests strongly matching entities above the recipe results', async () => {
    const ginRecipes = [...testRecipes, mockRecipe('Gin Rickey')];
    mockRecipes(ginRecipes);
    sharedJsonServer.use(
      serveJson('/data/search-index.json', {
        ...buildSearchIndex(toSearchIndexItems(ginRecipes)),
        '/category/gin': {
          name: 'Gin',
          kind: 'category',
          searchText: 'gin',
        },
        '/list/bars/smugglers-cove': {
          name: "Smuggler's Cove",
          kind: 'bar',
          searchText: 'smugglers cove',
        },
      }),
    );

    mockRouter.setCurrentUrl('?search=gin');
    await setupApp(await RecipesPage());

    const entitySection = screen.getByRole('list', { name: 'Matching entities' });
    expect(entitySection).toHaveTextContent('Gin');
    // Only the strong match surfaces: "cove" is not part of the query.
    expect(entitySection).not.toHaveTextContent("Smuggler's Cove");

    const entityLink = within(entitySection).getByRole('link', { name: /gin/i });
    expect(entityLink).toHaveAttribute('href', '/category/gin');

    // The recipe results keep rendering below the entity section.
    const recipeLink = screen.getByRole('link', { name: /gin rickey/i });
    expect(
      entityLink.compareDocumentPosition(recipeLink) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it('suggests at most two entities, prefix matches first', async () => {
    sharedJsonServer.use(
      serveJson('/data/search-index.json', {
        ...buildSearchIndex(toSearchIndexItems(testRecipes)),
        '/category/gin': { name: 'Gin', kind: 'category', searchText: 'gin' },
        '/ingredient/other/gin-blossom': {
          name: 'Gin Blossom Syrup',
          kind: 'ingredient',
          searchText: 'gin blossom syrup',
        },
        '/ingredient/liqueur/sloe-gin': {
          name: 'Sloe Gin',
          kind: 'ingredient',
          searchText: 'sloe gin',
        },
      }),
    );

    mockRouter.setCurrentUrl('?search=gin');
    await setupApp(await RecipesPage());

    const entitySection = screen.getByRole('list', { name: 'Matching entities' });
    // The three matches cap at two: the prefix matches Gin and Gin Blossom
    // Syrup, shorter (more specific) first — the whole-word-only Sloe Gin
    // ranks below a prefix match even though its name is shorter.
    const entityLinks = within(entitySection).getAllByRole('link');
    expect(entityLinks).toHaveLength(2);
    expect(entitySection).toHaveTextContent('Gin');
    expect(entitySection).toHaveTextContent('Gin Blossom Syrup');
    expect(entitySection).not.toHaveTextContent('Sloe Gin');
  });

  it('shows no entity section below the character threshold', async () => {
    sharedJsonServer.use(
      serveJson('/data/search-index.json', {
        ...buildSearchIndex(toSearchIndexItems(testRecipes)),
        '/category/gin': { name: 'Gin', kind: 'category', searchText: 'gin' },
      }),
    );

    mockRouter.setCurrentUrl('?search=gi');
    await setupApp(await RecipesPage());

    // "gi" is a prefix of Gin, but two characters are not enough signal.
    expect(screen.queryByRole('list', { name: 'Matching entities' })).toBeNull();
  });

  it('shows no entity section for a weak substring match', async () => {
    sharedJsonServer.use(
      serveJson('/data/search-index.json', {
        ...buildSearchIndex(toSearchIndexItems(testRecipes)),
        '/list/bars/smugglers-cove': {
          name: "Smuggler's Cove",
          kind: 'bar',
          searchText: 'smugglers cove',
        },
      }),
    );

    mockRouter.setCurrentUrl('?search=uggl');
    await setupApp(await RecipesPage());

    // "uggl" sits inside "Smuggler's" — neither prefix nor whole word.
    expect(screen.queryByRole('list', { name: 'Matching entities' })).toBeNull();
  });

  it('recipe items link to correct recipe detail pages', async () => {
    const mojito = mockRecipe('Test Recipe');
    mockRecipes([mojito]);
    await setupApp(await RecipesPage());

    const link = screen.getByRole('link', { name: /test recipe/i });
    expect(link).toHaveAttribute('href', getRecipeUrl(mojito));
  });

  it('loads with search term from URL', async () => {
    mockRouter.setCurrentUrl('?search=margarita');
    await setupApp(await RecipesPage());

    const input = screen.getByRole('searchbox');
    expect(input).toHaveValue('margarita');

    // Select the result list and check its text content
    const resultList = screen.getByRole('list');
    expect(resultList).toHaveTextContent('Margarita');
    expect(resultList).not.toHaveTextContent('Mojito');
  });

  it('emits the page as a CollectionPage listing its recipes in list order, with a breadcrumb', async () => {
    await setupApp(await RecipesPage());

    const page = getJsonLdDocument('CollectionPage');
    expect(page).toMatchObject({
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: 'All Recipes',
      description: `Every cocktail recipe on Indexotica: ${testRecipes.length} drinks from books, bars, YouTube channels and podcasts.`,
      url: `https://indexoti.ca${getRecipeListUrl()}/`,
    });

    // The list's own order: letter groups A→Z, articles skipped, the same
    // rows the static HTML carries.
    const order = [daiquiri, theLastWord, maiTai, margarita, mojito];
    expect(page['mainEntity']).toEqual({
      '@type': 'ItemList',
      numberOfItems: order.length,
      itemListElement: order.map((recipe, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        name: recipe.name,
        url: `https://indexoti.ca${getRecipeUrl(recipe)}/`,
      })),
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
        name: 'All Recipes',
        item: `https://indexoti.ca${getRecipeListUrl()}/`,
      },
    ]);
  });

  it('makes every letter heading and recipe row a list item of the list', async () => {
    await setupApp(await RecipesPage());

    // The virtualized list flattens its groups into positioning wrappers
    // rather than <li> rows of a <ul>, so the items say so themselves: the
    // letter headings are items too, and no row or heading sits loose
    // between them (Lighthouse's list / listitem / aria-required-children
    // audits).
    const list = screen.getByRole('list');
    const headings = within(list).getAllByRole('heading');
    const links = within(list).getAllByRole('link');

    expect(within(list).getAllByRole('listitem')).toHaveLength(
      headings.length + links.length,
    );
    for (const element of [...headings, ...links]) {
      expect(element.closest('[role="listitem"]')).not.toBeNull();
    }
  });

  it('groups recipes by first letter when not searching', async () => {
    await setupApp(await RecipesPage());

    // Leading articles are skipped: "The Last Word" files under L.
    expect(getListOutline()).toMatchInlineSnapshot(`
      [
        "D",
        "  Daiquiri",
        "L",
        "  The Last Word",
        "M",
        "  Mai Tai",
        "  Margarita",
        "  Mojito",
      ]
    `);
  });

  it('lists recipes beyond the prerendered letters from the search index', async () => {
    const { zombie, recipes } = mockLongList();
    mockRecipes(recipes);
    sharedJsonServer.use(
      serveJson('/data/search-index.json', buildSearchIndex(toSearchIndexItems(recipes))),
    );

    await setupApp(await RecipesPage());

    expect(screen.getByRole('link', { name: /zombie/i })).toHaveAttribute(
      'href',
      getRecipeUrl(zombie),
    );
  });

  it('renders an alphabet index bar and moves focus on keyboard jump', async () => {
    await setupApp(await RecipesPage());

    const nav = screen.getByRole('navigation', { name: 'Alphabet index' });
    expect(nav.textContent).toBe('DLM');
    expect(within(nav).getAllByRole('button')).toHaveLength(['D', 'L', 'M'].length);

    fireEvent.click(within(nav).getByRole('button', { name: 'Jump to M' }), {
      detail: 0,
    });

    expect(within(nav).getByRole('button', { name: 'Jump to M' })).toHaveAttribute(
      'aria-current',
      'true',
    );
    expect(screen.getByRole('link', { name: /mai tai/i })).toHaveFocus();
  });

  it('holds the marker through a slow virtualized jump while the list travels, until the scroller stills', async () => {
    const { dot, reportTopGroup } = await setupFlightHarness();

    vi.useFakeTimers();
    try {
      fireEvent.click(dot('L'), { detail: 0 });
      await act(async () => {});
      expect(dot('L')).toHaveAttribute('aria-current', 'true');

      // The travel: scroll events keep arriving while virtuoso scrolls on
      // size estimates (react-virtuoso corrects through debounced retries)
      await act(async () => {
        fireEvent.scroll(window);
      });

      // Past the old half-second expiry the list is still traveling: an
      // estimate overshoot pins the very last group for a moment — the
      // sticky slot faithfully reports it, and the marker must not flicker
      await act(async () => {
        vi.advanceTimersByTime(400);
        fireEvent.scroll(window);
      });
      await act(async () => {
        vi.advanceTimersByTime(200);
      });
      await act(async () => {
        reportTopGroup(2);
      });
      expect(dot('L')).toHaveAttribute('aria-current', 'true');

      // The correction keeps the scroller busy, then the target's own
      // report lands mid-correction — it may paint, the flight stays armed
      await act(async () => {
        vi.advanceTimersByTime(50);
        fireEvent.scroll(window);
      });
      await act(async () => {
        vi.advanceTimersByTime(100);
        reportTopGroup(1);
      });
      expect(dot('L')).toHaveAttribute('aria-current', 'true');

      // Once the scroller has been quiet, the flight settles and the
      // observer's truth paints again: a genuine later change wins
      await act(async () => {
        vi.advanceTimersByTime(600);
      });
      await act(async () => {
        reportTopGroup(2);
      });
      expect(dot('M')).toHaveAttribute('aria-current', 'true');
    } finally {
      vi.useRealTimers();
    }
  });

  it('keeps the flight armed after the target reports while the list still corrects', async () => {
    const { dot, reportTopGroup, jumpTo } = await setupFlightHarness();

    vi.useFakeTimers();
    try {
      await jumpTo('L');
      expect(dot('L')).toHaveAttribute('aria-current', 'true');

      // The target reports early — while the list is still correcting.
      // The report may paint, but only the scroller's stillness ends the
      // flight, so a report that follows it mid-correction (a retry hop
      // landing on an estimate overshoot) still flickers nothing
      await act(async () => {
        vi.advanceTimersByTime(50);
        reportTopGroup(1);
      });
      expect(dot('L')).toHaveAttribute('aria-current', 'true');

      await act(async () => {
        vi.advanceTimersByTime(150);
        reportTopGroup(2);
      });
      expect(dot('L')).toHaveAttribute('aria-current', 'true');

      // The scroller stills off-target (a landing that clamped short): the
      // flight waits out its decision deadline, then the marker takes the
      // sticky slot's truth — where the list really stopped
      await act(async () => {
        vi.advanceTimersByTime(1900);
      });
      expect(dot('M')).toHaveAttribute('aria-current', 'true');
    } finally {
      vi.useRealTimers();
    }
  });

  it('ends the flight at the user’s first touch, so the observer answers their scroll', async () => {
    const { dot, reportTopGroup, jumpTo } = await setupFlightHarness();

    vi.useFakeTimers();
    try {
      await jumpTo('L');
      expect(dot('L')).toHaveAttribute('aria-current', 'true');

      // The user grabs the still-traveling list: their scroll owns the
      // marker from here, the jump's hold is over
      await act(async () => {
        fireEvent.touchStart(window);
      });
      // A report of a different group (the user's scroll position) paints
      await act(async () => {
        reportTopGroup(2);
      });
      expect(dot('M')).toHaveAttribute('aria-current', 'true');
    } finally {
      vi.useRealTimers();
    }
  });

  it('ends a flight that never stills at the cap, without painting a mid-travel group', async () => {
    const { dot, reportTopGroup } = await setupFlightHarness();

    vi.useFakeTimers();
    try {
      fireEvent.click(dot('L'), { detail: 0 });
      await act(async () => {});
      expect(dot('L')).toHaveAttribute('aria-current', 'true');

      // The scroller never stills: something keeps scrolling the window
      // past every stillness check. The transient groups it reports never
      // paint while the flight is live
      for (let elapsed = 0; elapsed < 1800; elapsed += 200) {
        await act(async () => {
          vi.advanceTimersByTime(200);
          fireEvent.scroll(window);
        });
        await act(async () => {
          reportTopGroup(2);
        });
        // Mid-travel: the transient group never paints
        expect(dot('L')).toHaveAttribute('aria-current', 'true');
      }

      // At the deadline the still-off-target flight ends and paints where
      // the list really stopped (the slot's group), and the observer's
      // truth resumes. A report two groups away (a leap) is the signature
      // of a mis-mapped render: it is held until it persists
      await act(async () => {
        vi.advanceTimersByTime(400);
      });
      await act(async () => {
        reportTopGroup(0);
      });
      // Held: the leap has not persisted yet
      expect(dot('M')).toHaveAttribute('aria-current', 'true');

      // The slot still holds D after the persistence window: it was a
      // genuine arrival, and it paints
      await act(async () => {
        vi.advanceTimersByTime(250);
      });
      expect(dot('D')).toHaveAttribute('aria-current', 'true');
    } finally {
      vi.useRealTimers();
    }
  });

  it('paints a mis-mapped extreme report during free scroll only if it persists', async () => {
    // The user's flicker: mid-list scrolling, momentum renders on stale
    // size estimates and the sticky slot transiently pins the FIRST or
    // LAST group. Groups in the default data: D(0), L(1), M(2)
    const { dot, reportTopGroup } = await setupFlightHarness();

    vi.useFakeTimers();
    try {
      // An ordinary scroll report near the top paints at once
      await act(async () => {
        reportTopGroup(0);
      });
      expect(dot('D')).toHaveAttribute('aria-current', 'true');

      // The mis-map: a leap straight to the LAST group while the
      // viewport is mid-list. It is held, never painted
      await act(async () => {
        reportTopGroup(2);
      });
      expect(dot('D')).toHaveAttribute('aria-current', 'true');

      // The measured correction reverts the slot inside the window; the
      // mis-mapped extreme never painted
      await act(async () => {
        vi.advanceTimersByTime(120);
        reportTopGroup(0);
      });
      expect(dot('D')).toHaveAttribute('aria-current', 'true');

      // A genuine leap that PERSISTS (a fling that truly crossed many
      // groups) is held mid-flight, then paints after the window
      await act(async () => {
        reportTopGroup(2);
      });
      expect(dot('D')).toHaveAttribute('aria-current', 'true');
      await act(async () => {
        vi.advanceTimersByTime(250);
      });
      expect(dot('M')).toHaveAttribute('aria-current', 'true');

      // Ordinary boundary crossings (adjacent) stay instant
      await act(async () => {
        reportTopGroup(1);
      });
      expect(dot('L')).toHaveAttribute('aria-current', 'true');
    } finally {
      vi.useRealTimers();
    }
  });

  it('hides the alphabet index bar when all recipes fall under one letter', async () => {
    mockRecipes([mockRecipe('Mojito')]);
    await setupApp(await RecipesPage());

    expect(screen.queryByRole('navigation', { name: 'Alphabet index' })).toBeNull();
  });
});

// The app's own URL adapter (not nuqs's testing adapter): it reads
// `location.search`, renders "no search" on the server, and follows Next
// router navigations through the patched History API. setupApp mounts nuqs's
// testing adapter, which fakes exactly that, so these tests mount the real one.
describe('RecipesPage with the app URL adapter', () => {
  it('prerenders the first letters only; the rest waits for the index', async () => {
    const { firstApple, zombie, recipes } = mockLongList();
    mockRecipes(recipes);

    // The static HTML stops after the letters filling the first 300 rows.
    // react-dom/server's renderToString, not a Testing Library render.
    // oxlint-disable-next-line testing-library/render-result-naming-convention
    const html = renderToString(withAppAdapter(await RecipesPage()));
    expect(html).toContain(`href="${getRecipeUrl(firstApple)}"`);
    expect(html).not.toContain(`href="${getRecipeUrl(zombie)}"`);
  });

  it('prerenders the list even when the URL has a search', async () => {
    window.history.replaceState(null, '', '/list/recipes?search=margarita');

    // react-dom/server's renderToString, not a Testing Library render.
    // oxlint-disable-next-line testing-library/render-result-naming-convention
    const html = renderToString(withAppAdapter(await RecipesPage()));

    for (const recipe of testRecipes) {
      expect(html).toContain(`href="${getRecipeUrl(recipe)}"`);
    }
  });

  it('applies ?search= when landing on the page', async () => {
    window.history.replaceState(null, '', '/list/recipes?search=margarita');

    render(withAppAdapter(await RecipesPage()));

    expect(screen.getByRole('searchbox')).toHaveValue('margarita');
    const resultList = screen.getByRole('list');
    expect(resultList).toHaveTextContent('Margarita');
    expect(resultList).not.toHaveTextContent('Mojito');
  });

  it('follows router navigations and back/forward', async () => {
    window.history.replaceState(null, '', '/list/recipes');
    render(withAppAdapter(await RecipesPage()));
    expect(screen.getByRole('list')).toHaveTextContent('Mojito');

    // Next's router changes the URL through history.pushState.
    act(() => {
      window.history.pushState(null, '', '/list/recipes?search=daiquiri');
    });
    expect(screen.getByRole('searchbox')).toHaveValue('daiquiri');
    expect(screen.getByRole('list')).not.toHaveTextContent('Mojito');

    act(() => {
      window.history.replaceState(null, '', '/list/recipes');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    expect(screen.getByRole('searchbox')).toHaveValue('');
    expect(screen.getByRole('list')).toHaveTextContent('Mojito');
  });
});
