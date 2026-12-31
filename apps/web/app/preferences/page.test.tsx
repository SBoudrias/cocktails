import type { Taxonomy } from '@cocktails/data';
import { getCoveredCategories } from '@cocktails/data/categories';
import type * as CategoriesModule from '@cocktails/data/categories';
import { getTaxonomies } from '@cocktails/data/taxonomies';
import { screen, within } from '@testing-library/react';
import { describe, expect, it, onTestFinished, vi } from 'vitest';
import { category } from '#/testing/mockIngredient';
import { setupApp } from '#/vitest.setup';
import PreferencesPage from './page';

vi.mock(import('@cocktails/data/taxonomies'), () => ({
  getTaxonomies: vi.fn(),
}));

vi.mock(import('@cocktails/data/categories'), async (importOriginal) => ({
  ...(await importOriginal<typeof CategoriesModule>()),
  getCoveredCategories: vi.fn(),
}));

// Two taxonomies for Rum, one for every other spirit: Rum is where a reader
// has a real choice (Smuggler's Cove or Minimalist Tiki), the rest name a
// single guide each.
const rumTaxonomies: Taxonomy[] = [
  {
    name: 'Minimalist Tiki',
    slug: 'test-minimalist-tiki',
    description: 'Rum by flavor profile.',
    covers: ['Rum'],
    refs: [],
    nodes: [],
  },
  {
    name: "Smuggler's Cove",
    slug: 'test-smugglers-cove',
    description: 'Rum by production.',
    covers: ['Rum'],
    refs: [],
    nodes: [],
  },
];

const singleGuideTaxonomies: Taxonomy[] = [
  {
    name: 'Gin',
    slug: 'test-gin',
    description: 'Gin by style.',
    covers: ['Gin'],
    refs: [],
    nodes: [],
  },
  {
    name: 'Agave',
    slug: 'test-agave',
    description: 'Tequila and mezcal.',
    covers: ['Tequila', 'Mezcal'],
    refs: [],
    nodes: [],
  },
  {
    name: 'Amaro',
    slug: 'test-amaro',
    description: 'The amaro families.',
    covers: ['Amaro', 'Bitter apéritif'],
    refs: [],
    nodes: [],
  },
];

const rum = category('Rum');
const tequila = category('Tequila');
const mezcal = category('Mezcal');
const gin = category('Gin');
const amaro = category('Amaro');
const bitterAperitifs = category('Bitter apéritif');

vi.mocked(getTaxonomies).mockResolvedValue([...singleGuideTaxonomies, ...rumTaxonomies]);
vi.mocked(getCoveredCategories).mockImplementation(async (taxonomy) => {
  const covers: Record<string, (typeof rum)[]> = {
    'test-gin': [gin],
    'test-minimalist-tiki': [rum],
    'test-smugglers-cove': [rum],
    'test-agave': [tequila, mezcal],
    'test-amaro': [amaro, bitterAperitifs],
  };
  return covers[taxonomy.slug] ?? [];
});

/** The unit radioset and the taxonomy radioset the page draws. */
const unitsGroup = () => screen.getByRole('radiogroup', { name: 'Units' });
const taxonomyGroup = () =>
  screen.getByRole('radiogroup', { name: 'Preferred taxonomy' });

const radioNamed = (scope: HTMLElement, name: RegExp) =>
  within(scope).getByRole('radio', { name });

/** The text each radio row of a radioset carries, in page order. */
const radioRowLabels = (scope: HTMLElement) =>
  within(scope)
    .getAllByRole('radio')
    .map((radio) => radio.closest('label')?.textContent ?? '');

describe('PreferencesPage', () => {
  it('offers the unit and the one spirit two taxonomies classify', async () => {
    localStorage.clear();
    await setupApp(await PreferencesPage());

    expect(
      screen.getByRole('heading', { level: 1, name: 'Preferences' }),
    ).toBeInTheDocument();

    expect(
      within(unitsGroup())
        .getAllByRole('listitem')
        .map((row) => row.textContent),
    ).toEqual(['Ounces (oz)', 'Millilitres (ml)']);

    const taxonomies = taxonomyGroup();
    // Rum's two taxonomies and the off row: the spirits with a single guide
    // (Gin, Agave, Amaro) offer nothing to choose between, so they are left
    // out of the page.
    expect(within(taxonomies).getByText('Rum')).toBeInTheDocument();
    expect(radioRowLabels(taxonomies)).toEqual([
      "No preferenceUse the catalog's default ordering.",
      'Minimalist TikiRum by flavor profile.',
      "Smuggler's CoveRum by production.",
    ]);
    for (const taxonomy of singleGuideTaxonomies) {
      expect(screen.queryByText(taxonomy.name)).not.toBeInTheDocument();
    }
  });

  it('says what the unit and the taxonomy preference change', async () => {
    localStorage.clear();
    await setupApp(await PreferencesPage());

    expect(
      screen.getByText('Recipe ingredient lists measure in this unit.'),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/category chips, the equivalents card .*in the tree/),
    ).toBeInTheDocument();
  });

  it('starts on the defaults when the reader picked nothing', async () => {
    localStorage.clear();
    await setupApp(await PreferencesPage());

    expect(radioNamed(unitsGroup(), /ounces/i)).toBeChecked();
    expect(radioNamed(unitsGroup(), /millilitres/i)).not.toBeChecked();
    expect(radioNamed(taxonomyGroup(), /no preference/i)).toBeChecked();
    for (const taxonomy of rumTaxonomies) {
      expect(radioNamed(taxonomyGroup(), new RegExp(taxonomy.name))).not.toBeChecked();
    }
  });

  it('stores the unit the recipe toolbar reads, as JSON', async () => {
    localStorage.clear();
    onTestFinished(() => {
      localStorage.clear();
    });
    const { user } = await setupApp(await PreferencesPage());

    await user.click(radioNamed(unitsGroup(), /millilitres/i));

    // The recipe toolbar's own key, JSON-encoded the way `useLocalStorage`
    // writes it, so the two pages read the same preference.
    expect(JSON.parse(localStorage.getItem('preferred_unit') ?? 'null')).toBe('ml');
    expect(radioNamed(unitsGroup(), /millilitres/i)).toBeChecked();
    expect(radioNamed(unitsGroup(), /ounces/i)).not.toBeChecked();
  });

  it('opens on the unit stored by the recipe toolbar', async () => {
    localStorage.clear();
    localStorage.setItem('preferred_unit', JSON.stringify('ml'));
    onTestFinished(() => {
      localStorage.clear();
    });
    await setupApp(await PreferencesPage());

    expect(radioNamed(unitsGroup(), /millilitres/i)).toBeChecked();
  });

  it('remembers the taxonomy picked in the browser', async () => {
    localStorage.clear();
    onTestFinished(() => {
      localStorage.clear();
    });
    const { user } = await setupApp(await PreferencesPage());

    await user.click(radioNamed(taxonomyGroup(), /smuggler's cove/i));

    expect(localStorage.getItem('preferred-taxonomy')).toBe('test-smugglers-cove');
    expect(radioNamed(taxonomyGroup(), /smuggler's cove/i)).toBeChecked();
    expect(radioNamed(taxonomyGroup(), /minimalist tiki/i)).not.toBeChecked();
  });

  it('goes back to the default ordering when No preference is picked', async () => {
    localStorage.clear();
    localStorage.setItem('preferred-taxonomy', 'test-smugglers-cove');
    onTestFinished(() => {
      localStorage.clear();
    });
    const { user } = await setupApp(await PreferencesPage());

    expect(radioNamed(taxonomyGroup(), /smuggler's cove/i)).toBeChecked();

    await user.click(radioNamed(taxonomyGroup(), /no preference/i));

    expect(localStorage.getItem('preferred-taxonomy')).toBeNull();
    expect(radioNamed(taxonomyGroup(), /no preference/i)).toBeChecked();
  });

  it('opens on the taxonomy stored in the browser', async () => {
    localStorage.clear();
    localStorage.setItem('preferred-taxonomy', 'test-minimalist-tiki');
    onTestFinished(() => {
      localStorage.clear();
    });
    await setupApp(await PreferencesPage());

    expect(radioNamed(taxonomyGroup(), /minimalist tiki/i)).toBeChecked();
    expect(radioNamed(taxonomyGroup(), /no preference/i)).not.toBeChecked();
  });

  it('falls back to the default row for a slug the catalog no longer lists', async () => {
    localStorage.clear();
    localStorage.setItem('preferred-taxonomy', 'test-renamed-taxonomy');
    onTestFinished(() => {
      localStorage.clear();
    });
    await setupApp(await PreferencesPage());

    expect(radioNamed(taxonomyGroup(), /no preference/i)).toBeChecked();
  });

  it('says no spirit has two taxonomies when none does', async () => {
    localStorage.clear();
    vi.mocked(getTaxonomies).mockResolvedValueOnce(singleGuideTaxonomies);
    await setupApp(await PreferencesPage());

    expect(
      screen.getByText('No spirit is classified by more than one taxonomy yet.'),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('radiogroup', { name: 'Preferred taxonomy' }),
    ).not.toBeInTheDocument();
  });
});
