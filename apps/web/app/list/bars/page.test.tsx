import type { BarCredit } from '@cocktails/data';
import { getBarCredits } from '@cocktails/data/credits';
import { screen, within } from '@testing-library/react';
import mockRouter from 'next-router-mock';
import { vi, describe, it, expect, onTestFinished } from 'vitest';
import { getBarListUrl, getBarRecipesUrl } from '#/modules/url';
import { getJsonLdDocument } from '#/testing/jsonLd';
import { searchNoMatches } from '#/testing/searchNoMatches';
import { setupApp } from '#/vitest.setup';
import BarListPage from './page';

vi.mock(import('@cocktails/data/credits'), () => ({ getBarCredits: vi.fn() }));

// The bars the catalog credits; the counting itself is the data package's
// (see its credits tests).
const TEST_BAR = {
  slug: 'sunken-harbor-club-brooklyn-ny',
  name: 'Sunken Harbor Club',
  location: 'Brooklyn, NY',
  recipeCount: 2,
} satisfies BarCredit;

vi.mocked(getBarCredits).mockResolvedValue([TEST_BAR]);

/** Store a bars grouping preference for the test at hand. */
function storeGrouping(value: 'alpha' | 'city'): void {
  localStorage.setItem('bars-grouping', JSON.stringify(value));
}

/** Render the bar list, dropping any grouping preference the test saves. */
async function renderBarsPage(options?: Parameters<typeof setupApp>[1]) {
  onTestFinished(() => {
    localStorage.removeItem('bars-grouping');
  });
  return setupApp(await BarListPage(), options);
}

describe('BarListPage', () => {
  it('shows search input, title and list', async () => {
    await renderBarsPage();

    expect(screen.getByRole('heading', { name: 'All Bars' })).toBeInTheDocument();
    expect(screen.getByRole('searchbox')).toBeInTheDocument();
    // Grouped by first letter: one <ul> of rows per letter group.
    expect(screen.getAllByRole('list')).not.toHaveLength(0);
  });

  it('emits the page as a CollectionPage listing its bars, with a breadcrumb', async () => {
    await renderBarsPage();

    const page = getJsonLdDocument('CollectionPage');
    expect(page).toMatchObject({
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: 'All Bars',
      url: `https://indexoti.ca${getBarListUrl()}/`,
    });

    // The bars the loaded recipes credit, in the list's own A→Z order.
    expect(page['mainEntity']).toEqual({
      '@type': 'ItemList',
      numberOfItems: 1,
      itemListElement: [
        {
          '@type': 'ListItem',
          position: 1,
          name: TEST_BAR.name,
          url: `https://indexoti.ca${getBarRecipesUrl(TEST_BAR)}/`,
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
        name: 'All Bars',
        item: `https://indexoti.ca${getBarListUrl()}/`,
      },
    ]);
  });

  it('typing filters bar list', async () => {
    const { user } = await renderBarsPage();

    const input = screen.getByRole('searchbox');
    await user.type(input, 'sunken');

    const resultList = screen.getByRole('list');
    expect(resultList).toHaveTextContent(TEST_BAR.name);
  });

  it('filters bars by location', async () => {
    const { user } = await renderBarsPage();

    const input = screen.getByRole('searchbox');
    await user.type(input, 'brooklyn');

    const resultList = screen.getByRole('list');
    expect(resultList).toHaveTextContent(TEST_BAR.name);
  });

  it('clearing search shows all bars grouped by letter', async () => {
    mockRouter.setCurrentUrl('?search=sunken');
    const { user } = await renderBarsPage();

    const input = screen.getByRole('searchbox');
    expect(input).toHaveValue('sunken');

    await user.clear(input);

    const groups = screen.queryAllByRole('group');
    expect(groups.length).toBeGreaterThan(0);
  });

  it('URL updates with search param when typing', async () => {
    const onUrlUpdate = vi.fn();
    const { user } = await renderBarsPage({
      nuqsOptions: { onUrlUpdate },
    });

    const input = screen.getByRole('searchbox');
    await user.type(input, 'bar');

    expect(onUrlUpdate).toHaveBeenLastCalledWith(
      expect.objectContaining({ queryString: '?search=bar' }),
    );
  });

  it('shows no results when search has no matches', async () => {
    const { user } = await renderBarsPage();

    await searchNoMatches(user);

    expect(screen.getByRole('heading', { name: 'No results found' })).toBeInTheDocument();
  });

  it('does not show SearchAllLink when no results (not searching recipes)', async () => {
    const { user } = await renderBarsPage();

    await searchNoMatches(user);

    expect(screen.getByRole('heading', { name: 'No results found' })).toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: /search all recipes/i }),
    ).not.toBeInTheDocument();
  });

  it('bar items link to correct bar recipes pages', async () => {
    await renderBarsPage();

    const link = screen.getByRole('link', { name: new RegExp(TEST_BAR.name, 'i') });
    expect(link).toHaveAttribute('href', getBarRecipesUrl(TEST_BAR));
  });

  it('loads with search term from URL', async () => {
    mockRouter.setCurrentUrl('?search=sunken');
    await renderBarsPage();

    const input = screen.getByRole('searchbox');
    expect(input).toHaveValue('sunken');

    const resultList = screen.getByRole('list');
    expect(resultList).toHaveTextContent(TEST_BAR.name);
  });

  it('groups bars by first letter when not searching', async () => {
    await renderBarsPage();

    // The toggle group has aria-label; list groups are labeled by their header
    const groups = screen
      .getAllByRole('group')
      .filter((group) => group.getAttribute('aria-labelledby') !== null);
    expect(groups.length).toBeGreaterThan(0);

    const firstGroup = groups[0]!;
    const items = within(firstGroup).getAllByRole('listitem');
    expect(items.length).toBeGreaterThan(0);
  });

  it('shows recipe count for each bar', async () => {
    await renderBarsPage();

    const link = screen.getByRole('link', { name: new RegExp(TEST_BAR.name, 'i') });
    expect(link).toHaveTextContent(/\d+/);
  });

  it('shows bar location as secondary text', async () => {
    await renderBarsPage();

    const link = screen.getByRole('link', { name: new RegExp(TEST_BAR.name, 'i') });
    expect(link).toHaveTextContent(TEST_BAR.location);
  });

  it('shows grouping toggle with A-Z selected by default', async () => {
    await renderBarsPage();

    expect(screen.getByRole('radiogroup', { name: /bar grouping/i })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /a-z/i })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    expect(screen.getByRole('radio', { name: /by city/i })).toHaveAttribute(
      'aria-checked',
      'false',
    );
  });

  it('loads city grouping mode from localStorage', async () => {
    storeGrouping('city');
    await renderBarsPage();

    expect(screen.getByRole('radio', { name: /by city/i })).toHaveAttribute(
      'aria-checked',
      'true',
    );
  });

  it('persists grouping preference in localStorage', async () => {
    const { user } = await renderBarsPage();

    await user.click(screen.getByRole('radio', { name: /by city/i }));

    expect(localStorage.getItem('bars-grouping')).toBe('"city"');
  });

  it('hides grouping toggle when searching', async () => {
    const { user } = await renderBarsPage();

    expect(screen.getByRole('radiogroup', { name: /bar grouping/i })).toBeInTheDocument();

    await user.type(screen.getByRole('searchbox'), 'sunken');

    expect(
      screen.queryByRole('radiogroup', { name: /bar grouping/i }),
    ).not.toBeInTheDocument();
  });
});

const multiCityCredits: BarCredit[] = [
  TEST_BAR,
  {
    slug: 'latitude-29-new-orleans-la',
    name: 'Latitude 29',
    location: 'New Orleans, LA',
    recipeCount: 1,
  },
  { slug: 'mystery-bar', name: 'Mystery Bar', recipeCount: 1 },
];

describe('BarListPage city grouping', () => {
  /** Hand the page the multi-city bar credits the grouping tests read. */
  function mockMultiCityCredits(): void {
    vi.mocked(getBarCredits).mockResolvedValue(multiCityCredits);
    onTestFinished(() => {
      vi.mocked(getBarCredits).mockResolvedValue([TEST_BAR]);
    });
  }

  it('switches to city grouping when By City is clicked', async () => {
    mockMultiCityCredits();
    const { user } = await renderBarsPage();

    await user.click(screen.getByRole('radio', { name: /by city/i }));

    const brooklynGroup = screen.getByRole('group', { name: 'Brooklyn, NY' });
    expect(brooklynGroup).toHaveTextContent(TEST_BAR.name);
    expect(screen.getByRole('group', { name: 'New Orleans, LA' })).toHaveTextContent(
      'Latitude 29',
    );
  });

  it('hides the location sub-label in city mode: the header already carries it', async () => {
    mockMultiCityCredits();
    const { user } = await renderBarsPage();

    await user.click(screen.getByRole('radio', { name: /by city/i }));

    const link = screen.getByRole('link', { name: new RegExp(TEST_BAR.name, 'i') });
    expect(link).not.toHaveTextContent(TEST_BAR.location);
  });

  it('keeps the location sub-label in A-Z mode', async () => {
    mockMultiCityCredits();
    await renderBarsPage();

    const link = screen.getByRole('link', { name: new RegExp(TEST_BAR.name, 'i') });
    expect(link).toHaveTextContent(TEST_BAR.location);
  });

  it('switches back to A-Z grouping when the toggle is clicked back', async () => {
    mockMultiCityCredits();
    storeGrouping('city');
    const { user } = await renderBarsPage();

    await user.click(screen.getByRole('radio', { name: /a-z/i }));

    expect(localStorage.getItem('bars-grouping')).toBe('"alpha"');
  });

  it('orders locations alphabetically, Unknown last', async () => {
    mockMultiCityCredits();
    storeGrouping('city');
    await renderBarsPage();

    const groups = screen.getAllByRole('group');
    const headerNames = groups.map((group) => group.getAttribute('aria-labelledby'));
    const cityNames = headerNames
      .map((id) => document.getElementById(id ?? ''))
      .filter((node): node is HTMLElement => node !== null)
      .map((node) => node.textContent);

    expect(cityNames).toEqual(['Brooklyn, NY', 'New Orleans, LA', 'Unknown']);
  });

  it('groups bars without a location under Unknown', async () => {
    mockMultiCityCredits();
    storeGrouping('city');
    await renderBarsPage();

    const unknownGroup = screen.getByRole('group', { name: 'Unknown' });
    expect(unknownGroup).toHaveTextContent('Mystery Bar');
  });
});
