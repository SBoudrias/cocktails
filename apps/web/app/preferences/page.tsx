import { getCoveredCategories } from '@cocktails/data/categories';
import { getTaxonomies } from '@cocktails/data/taxonomies';
import type { Metadata } from 'next';
import AppHeader from '#/components/AppHeader';
import PageColumn from '#/components/layout/PageColumn';
import TaxonomyPreference, { type TaxonomyFamily } from './TaxonomyPreference';
import UnitPreference from './UnitPreference';

const DESCRIPTION =
  'Pick the unit your recipes measure in and, where two taxonomies classify one spirit, the one you read it in. Both stay in this browser.';

export const metadata: Metadata = {
  title: 'Preferences',
  description: DESCRIPTION,
};

/**
 * The reader's settings for reading the catalog: the unit recipe lists
 * measure in, and the taxonomy they read a spirit in. Both live in the
 * browser only (a static export holds nothing server-side), so the page is a
 * plain static page around two client-side pickers.
 */
export default async function PreferencesPage() {
  const taxonomies = await Promise.all(
    (await getTaxonomies()).map(async (taxonomy) => ({
      slug: taxonomy.slug,
      name: taxonomy.name,
      description: taxonomy.description,
      covers: (await getCoveredCategories(taxonomy)).map(({ name }) => name),
    })),
  );

  // A taxonomy choice only means something where several taxonomies classify
  // the same spirit (rum: Smuggler's Cove or Minimalist Tiki): the taxonomies
  // are grouped by the spirit they cover, and the families holding a single
  // taxonomy — Gin, Whiskey, Amaro… — are left out, as there is nothing to
  // pick between there. A taxonomy covering several contested spirits is
  // listed once, under the first of them.
  const taxonomiesByCover = new Map<string, typeof taxonomies>();
  for (const taxonomy of taxonomies) {
    for (const cover of taxonomy.covers) {
      taxonomiesByCover.set(cover, [...(taxonomiesByCover.get(cover) ?? []), taxonomy]);
    }
  }
  const listed = new Set<string>();
  const families: TaxonomyFamily[] = [...taxonomiesByCover.entries()]
    .filter(([, covering]) => covering.length > 1)
    .toSorted(([a], [b]) => a.localeCompare(b))
    .map(([name, covering]) => ({
      name,
      taxonomies: covering
        .toSorted((a, b) => a.name.localeCompare(b.name))
        .filter(({ slug }) => !listed.has(slug) && Boolean(listed.add(slug))),
    }))
    .filter(({ taxonomies: covering }) => covering.length > 0);

  return (
    <PageColumn>
      <AppHeader title="Preferences" />
      <p className="mt-4 mb-2 px-(--page-inset) text-sm leading-snug text-muted-foreground">
        Your reading settings for the catalog. Both stay in this browser.
      </p>
      <UnitPreference />
      <TaxonomyPreference families={families} />
    </PageColumn>
  );
}
