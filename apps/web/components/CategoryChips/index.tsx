import type { Category, TaxonomyRef } from '@cocktails/data';
import { BookOpen, Tag } from 'lucide-react';
import Link from 'next/link';
import { getCategoryUrl, getTaxonomyUrl } from '#/modules/url';

const chipClass =
  'inline-flex items-center gap-1 rounded-full border border-primary/25 bg-primary/16 px-2.5 py-0.5 text-[0.8125rem] text-foreground transition-colors hover:bg-primary/30';

// A chip stating a fact instead of linking: a taxonomy's category count.
const quietChipClass =
  'inline-flex items-center gap-1 rounded-full border border-border bg-primary/8 px-2.5 py-0.5 text-[0.8125rem] text-(--primary-light)';

// Stable empty defaults: an array literal in the parameter list allocates a
// fresh array on every render.
const NO_CATEGORIES: Category[] = [];
const NO_TAXONOMIES: TaxonomyRef[] = [];

/**
 * The page's categories as pill chips right under the page title: ingredient
 * pages list the bottle's categories, a taxonomy page the categories its
 * system covers.
 *
 * A taxonomy page also states how many categories the taxonomy holds (a
 * quiet count chip) and the taxonomies it maps into, each a link to its
 * page.
 */
export default function CategoryChips({
  categories = NO_CATEGORIES,
  label = 'Categories',
  countLabel,
  mappedTaxonomies = NO_TAXONOMIES,
}: {
  categories?: Category[];
  /** Accessible name of the chips group. */
  label?: string;
  /** A quiet chip counting the page's categories, e.g. "21 categories". */
  countLabel?: string;
  /** Taxonomies the page's system maps into, chipped "Maps to {name}". */
  mappedTaxonomies?: TaxonomyRef[];
}) {
  const hasCategories = categories.length > 0 || countLabel !== undefined;
  if (!hasCategories && mappedTaxonomies.length === 0) return null;

  return (
    <div className="mx-4 -mt-1 mb-2 flex flex-wrap items-center gap-1.5">
      {hasCategories && (
        <div
          role="group"
          aria-label={label}
          className="flex flex-wrap items-center gap-1.5"
        >
          {categories.map((category) => (
            <Link
              key={category.slug}
              href={getCategoryUrl(category)}
              className={chipClass}
            >
              <Tag className="size-3.5 text-(--primary-light)" aria-hidden="true" />
              {category.name}
            </Link>
          ))}
          {countLabel !== undefined && (
            <span className={quietChipClass}>{countLabel}</span>
          )}
        </div>
      )}
      {mappedTaxonomies.length > 0 && (
        <div
          role="group"
          aria-label="Mapped taxonomies"
          className="flex flex-wrap items-center gap-1.5"
        >
          {mappedTaxonomies.map((mappedTaxonomy) => (
            <Link
              key={mappedTaxonomy.slug}
              href={getTaxonomyUrl(mappedTaxonomy)}
              className={chipClass}
            >
              <BookOpen className="size-3.5 text-(--primary-light)" aria-hidden="true" />
              Maps to {mappedTaxonomy.name}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
