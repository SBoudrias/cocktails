import type { Category } from '@cocktails/data';
import { Tag } from 'lucide-react';
import Link from 'next/link';
import { getCategoryUrl } from '#/modules/url';

/** A class of a taxonomy or loose category: the tinted pill. */
const categoryChipClass =
  'inline-flex items-center gap-1 rounded-full bg-primary/16 px-2 py-0.5 text-xs text-foreground transition-colors hover:bg-primary/30';

// Stable empty default: an array literal in the parameter list allocates a
// fresh array on every render.
const NO_CATEGORIES: Category[] = [];

/** A bottle's categories as one flat run of pill chips, in page order. */
export default function CategoryChips({
  categories = NO_CATEGORIES,
}: {
  /** The categories chipped, in page order. */
  categories?: Category[];
}) {
  if (categories.length === 0) return null;

  return (
    <div
      role="group"
      aria-label="Categories"
      className="mx-4 -mt-1 mb-2 flex flex-wrap items-center gap-1.5"
    >
      {categories.map((category) => (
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
  );
}
