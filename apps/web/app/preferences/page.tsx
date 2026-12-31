import { getCoveredCategories } from '@cocktails/data/categories';
import { getTaxonomies } from '@cocktails/data/taxonomies';
import type { Metadata } from 'next';
import AppHeader from '#/components/AppHeader';
import PageColumn from '#/components/layout/PageColumn';
import PreferencesPicker, { type PreferenceRow } from './PreferencesPicker';

const DESCRIPTION =
  'Pick the taxonomy you read each spirit in — Smuggler’s Cove or Minimalist Tiki for rum — and the catalog leads with it.';

export const metadata: Metadata = {
  title: 'Preferences',
  description: DESCRIPTION,
};

/**
 * The reader's settings: which taxonomy they read a spirit in. The choice
 * lives in the browser only (a static export holds nothing server-side), so
 * the page is a plain static page around one client-side picker.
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

  // How many taxonomies each spirit has: a spirit with several (Rum: the
  // Smuggler's Cove and Minimalist Tiki guides) is where the choice bites, so
  // its taxonomies lead the rows, grouped by the spirit they sort; a spirit
  // with one guide follows by name.
  const guidesPerCover = new Map<string, number>();
  for (const taxonomy of taxonomies) {
    for (const cover of taxonomy.covers) {
      guidesPerCover.set(cover, (guidesPerCover.get(cover) ?? 0) + 1);
    }
  }
  const contestedCover = (covers: string[]) =>
    covers.find((cover) => (guidesPerCover.get(cover) ?? 0) > 1);

  const rows: PreferenceRow[] = taxonomies
    .toSorted((a, b) => {
      const coverA = contestedCover(a.covers);
      const coverB = contestedCover(b.covers);
      return (
        Number(coverA === undefined) - Number(coverB === undefined) ||
        (coverA ?? '').localeCompare(coverB ?? '') ||
        a.name.localeCompare(b.name)
      );
    })
    .map((taxonomy) => ({
      slug: taxonomy.slug,
      name: taxonomy.name,
      description: taxonomy.description,
      // A one-guide spirit names its own taxonomy (Gin, Whiskey): the suffix
      // would only repeat the row's name.
      cover: taxonomy.covers.some((cover) => cover !== taxonomy.name)
        ? taxonomy.covers.join(', ')
        : undefined,
    }));

  return (
    <PageColumn>
      <AppHeader title="Preferences" />
      <p className="mt-4 mb-2 px-(--page-inset) text-sm leading-snug text-muted-foreground">
        Pick the taxonomy you read a spirit in: its rows lead the category chips, the
        equivalents and the trees across the catalog. Your choice stays in this browser.
      </p>
      <PreferencesPicker taxonomies={rows} />
    </PageColumn>
  );
}
