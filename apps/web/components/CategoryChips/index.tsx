import { BookOpen, Tag } from 'lucide-react';
import Link from 'next/link';
import type { CategoryChipGroup } from '#/modules/categoryTaxonomy';
import { getCategoryUrl, getTaxonomyUrl } from '#/modules/url';

const chipClass =
  'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs transition-colors';

/** A class of a taxonomy: the tinted pill. */
const categoryChipClass = `${chipClass} bg-primary/16 text-foreground hover:bg-primary/30`;

/** The taxonomy a group's classes belong to: a quieter outline, so the
 * system a group comes from reads apart from the classes themselves. */
const taxonomyChipClass = `${chipClass} border border-border text-muted-foreground hover:bg-foreground/8`;

// A chip stating a fact instead of linking: a taxonomy's category count.
const quietChipClass =
  'inline-flex items-center gap-1 rounded-full bg-primary/8 px-2 py-0.5 text-xs text-(--primary-light)';

// Stable empty default: an array literal in the parameter list allocates a
// fresh array on every render.
const NO_GROUPS: CategoryChipGroup[] = [];

/**
 * The page's categories as pill chips, in groups: a taxonomy page chips the
 * categories its system covers with their count, and the taxonomies it maps
 * into; a bottle page chips the bottle's categories one group per taxonomy
 * that classifies any of them — the taxonomy's own chip closing the group, so
 * the reader sees whose class each one is — then the loose categories no
 * taxonomy classifies.
 */
export default function CategoryChips({
  groups = NO_GROUPS,
}: {
  /** The chip groups, in page order. */
  groups?: CategoryChipGroup[];
}) {
  const filled = groups.filter(
    ({ categories, taxonomies, countLabel }) =>
      (categories?.length ?? 0) > 0 ||
      (taxonomies?.length ?? 0) > 0 ||
      countLabel !== undefined,
  );
  if (filled.length === 0) return null;

  return (
    <div className="mx-4 -mt-1 mb-2 flex flex-wrap items-center gap-x-3 gap-y-1.5">
      {filled.map((group) => (
        <div
          key={group.label}
          role="group"
          aria-label={group.label}
          className="flex flex-wrap items-center gap-1.5"
        >
          {(group.categories ?? []).map((category) => (
            <Link
              key={category.slug}
              href={getCategoryUrl(category)}
              className={categoryChipClass}
            >
              <Tag className="size-3.5 text-(--primary-light)" aria-hidden="true" />
              {category.name}
            </Link>
          ))}
          {group.countLabel !== undefined && (
            <span className={quietChipClass}>{group.countLabel}</span>
          )}
          {group.caption !== undefined && (group.taxonomies?.length ?? 0) > 0 && (
            <span className="text-xs text-muted-foreground">{group.caption}</span>
          )}
          {(group.taxonomies ?? []).map((taxonomy) => (
            <Link
              key={taxonomy.slug}
              href={getTaxonomyUrl(taxonomy)}
              className={taxonomyChipClass}
            >
              <BookOpen className="size-3.5" aria-hidden="true" />
              {taxonomy.name}
            </Link>
          ))}
        </div>
      ))}
    </div>
  );
}
