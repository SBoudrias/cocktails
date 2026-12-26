import { Tag } from 'lucide-react';
import Link from 'next/link';
import type { CategoryChipGroup } from '#/modules/categoryTaxonomy';
import { getCategoryUrl, getTaxonomyUrl } from '#/modules/url';

/** A class of a taxonomy or loose category: the tinted pill. */
const categoryChipClass =
  'inline-flex items-center gap-1 rounded-full bg-primary/16 px-2 py-0.5 text-xs text-foreground transition-colors hover:bg-primary/30';

// Stable empty default: an array literal in the parameter list allocates a
// fresh array on every render.
const NO_GROUPS: CategoryChipGroup[] = [];

/**
 * A bottle's categories as pill chips, grouped by the taxonomy that classifies
 * them (with the taxonomy referenced in a small muted label line rather than a
 * chip) followed by any loose categories no taxonomy classifies.
 */
export default function CategoryChips({
  groups = NO_GROUPS,
}: {
  /** The chip groups, in page order. */
  groups?: CategoryChipGroup[];
}) {
  const filled = groups.filter(({ categories }) => categories.length > 0);
  if (filled.length === 0) return null;

  return (
    <div className="mx-4 -mt-1 mb-2 flex flex-col gap-1.5">
      {filled.map((group) => (
        <div
          key={group.label}
          role="group"
          aria-label={group.label}
          className="flex flex-wrap items-center gap-1.5"
        >
          {group.taxonomy !== undefined && (
            <span className="text-xs text-muted-foreground">
              Categories from{' '}
              <Link
                href={getTaxonomyUrl(group.taxonomy)}
                className="rounded-sm text-foreground/85 underline decoration-border underline-offset-2 transition-colors outline-none hover:text-foreground hover:decoration-foreground/50 focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                {group.taxonomy.name}
              </Link>
            </span>
          )}
          {group.categories.map((category) => (
            <Link
              key={category.slug}
              href={getCategoryUrl(category)}
              className={categoryChipClass}
            >
              <Tag className="size-3.5 text-(--primary-light)" aria-hidden="true" />
              {category.name}
            </Link>
          ))}
        </div>
      ))}
    </div>
  );
}
