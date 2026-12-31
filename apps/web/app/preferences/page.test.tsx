import type { Taxonomy } from '@cocktails/data';
import { getCoveredCategories } from '@cocktails/data/categories';
import type * as CategoriesModule from '@cocktails/data/categories';
import { getTaxonomies } from '@cocktails/data/taxonomies';
import { screen } from '@testing-library/react';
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

// Two guides for Rum, one for the other spirits: Rum is the reader's real
// choice (Smuggler's Cove or Minimalist Tiki), the rest name one guide each.
const testTaxonomies: Taxonomy[] = [
  {
    name: 'Gin',
    slug: 'test-gin',
    description: 'Gin by style.',
    covers: ['Gin'],
    refs: [],
    nodes: [],
  },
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

vi.mocked(getTaxonomies).mockResolvedValue(testTaxonomies);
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

/** The rows the picker draws, read off the list items in their page order. */
const pickerRows = () =>
  screen.getAllByRole('listitem').map((row) => row.textContent ?? '');

const radioNamed = (name: RegExp) => screen.getByRole('radio', { name });

describe('PreferencesPage', () => {
  it('leads with the spirits that have more than one guide, then names each guide once', async () => {
    localStorage.clear();
    await setupApp(await PreferencesPage());

    // Rum's two guides lead, sorted by name; every single-guide taxonomy
    // follows alphabetically. The cover trails a row only where it says more
    // than the taxonomy's own name.
    expect(pickerRows()).toMatchInlineSnapshot(`
      [
        "No preferenceUse the catalog's default ordering.",
        "Minimalist Tiki· RumRum by flavor profile.",
        "Smuggler's Cove· RumRum by production.",
        "Agave· Tequila, MezcalTequila and mezcal.",
        "Amaro· Amaro, Bitter apéritifThe amaro families.",
        "GinGin by style.",
      ]
    `);
    expect(
      screen.getByRole('heading', { level: 1, name: 'Preferences' }),
    ).toBeInTheDocument();
  });

  it('starts on the default ordering when the reader picked nothing', async () => {
    localStorage.clear();
    await setupApp(await PreferencesPage());

    expect(radioNamed(/no preference/i)).toBeChecked();
    for (const taxonomy of testTaxonomies) {
      expect(radioNamed(new RegExp(taxonomy.name))).not.toBeChecked();
    }
  });

  it('remembers the taxonomy picked in the browser', async () => {
    onTestFinished(() => {
      localStorage.clear();
    });
    const { user } = await setupApp(await PreferencesPage());

    await user.click(radioNamed(/smuggler's cove/i));

    expect(localStorage.getItem('preferred-taxonomy')).toBe('test-smugglers-cove');
    expect(radioNamed(/smuggler's cove/i)).toBeChecked();
    expect(radioNamed(/minimalist tiki/i)).not.toBeChecked();
  });

  it('goes back to the default ordering when No preference is picked', async () => {
    localStorage.setItem('preferred-taxonomy', 'test-smugglers-cove');
    onTestFinished(() => {
      localStorage.clear();
    });
    const { user } = await setupApp(await PreferencesPage());

    expect(radioNamed(/smuggler's cove/i)).toBeChecked();

    await user.click(radioNamed(/no preference/i));

    expect(localStorage.getItem('preferred-taxonomy')).toBeNull();
    expect(radioNamed(/no preference/i)).toBeChecked();
  });

  it('opens on the taxonomy stored in the browser', async () => {
    localStorage.setItem('preferred-taxonomy', 'test-agave');
    onTestFinished(() => {
      localStorage.clear();
    });
    await setupApp(await PreferencesPage());

    expect(radioNamed(/agave/i)).toBeChecked();
    expect(radioNamed(/no preference/i)).not.toBeChecked();
  });

  it('falls back to the default row for a slug the catalog no longer lists', async () => {
    localStorage.setItem('preferred-taxonomy', 'test-renamed-taxonomy');
    onTestFinished(() => {
      localStorage.clear();
    });
    await setupApp(await PreferencesPage());

    expect(radioNamed(/no preference/i)).toBeChecked();
    for (const taxonomy of testTaxonomies) {
      expect(radioNamed(new RegExp(taxonomy.name))).not.toBeChecked();
    }
  });
});
